// The optional real browser. Each run gets a clean, separate session, and every connection it makes passes the same address check as everything else.
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { BROWSER_PATH, BROWSER_URL, LIMITS, OUTBOUND_PROXY, USER_AGENT } from '../config.ts';
import { checkUrl, guardedLookup } from './net.ts';
import { isSample, readSample } from './sites.ts';
import { asStop, Stop } from './stop.ts';
import type { NetItem } from './types.ts';

export type Step =
  | { do: 'click'; target: string }
  | { do: 'type'; target: string; text: string }
  | { do: 'choose'; target: string; value: string }
  | { do: 'scroll'; times?: number }
  | { do: 'wait'; target?: string; seconds?: number }
  | { do: 'press'; key: string }
  | { do: 'more'; target: string; times?: number }
  | { do: 'picture' };
export type BrowserOptions = {
  steps?: Step[];
  pictures?: ('desktop' | 'phone')[];
  network?: boolean;
  width?: number;
  height?: number;
  language?: string;
  timeout?: number;
  signal?: AbortSignal;
  waitFor?: string;
  cookies?: boolean;
};
export type BrowserResult = {
  url: string;
  status: number;
  headers: Record<string, string>;
  html: string;
  ms: number;
  pictures: { desktop?: Buffer; phone?: Buffer; steps: Buffer[] };
  network: NetItem[];
  log: { what: string; ms?: number }[];
};
/** What the rest of the app needs from a browser. The tests put a stand-in here. */
export type Driver = {
  close?: () => Promise<void>;
  ready: () => Promise<boolean>;
  /** Why it couldn't start last time: 'sandbox', 'start' or nothing. */
  trouble?: string;
  run: (url: string, o: BrowserOptions) => Promise<BrowserResult>;
  name: string;
};

// ---- the gate every browser connection passes
let gate: Promise<number> | null = null;
const startGate = () =>
  (gate ??= new Promise((ok, no) => {
    const tunnel = (host: string, port: number, done: (s: net.Socket) => void, fail: () => void) => {
      try {
        checkUrl(`http${port === 443 ? 's' : ''}://${host.includes(':') ? `[${host}]` : host}:${port}/`);
      } catch {
        return fail();
      }
      const s = net.connect({ host, port, lookup: guardedLookup as any, timeout: LIMITS.requestMs });
      s.once('connect', () => {
        s.setTimeout(120_000);
        done(s);
      });
      s.once('error', fail);
      s.once('timeout', () => s.destroy());
    };
    const srv = http.createServer((q, r) => {
      let u: URL;
      try {
        u = checkUrl(q.url!);
      } catch {
        r.writeHead(403).end();
        return;
      }
      const p = http.request(u, { method: q.method, headers: { ...q.headers, connection: 'close' }, lookup: guardedLookup as any }, (a) => {
        r.writeHead(a.statusCode ?? 502, a.headers);
        a.pipe(r);
      });
      p.on('error', () => {
        if (!r.headersSent) r.writeHead(502);
        r.end();
      });
      q.pipe(p);
    });
    srv.on('connect', (q, sock, head) => {
      const m = /^\[?([^\]]+?)\]?:(\d+)$/.exec(q.url ?? '');
      const bad = () => {
        sock.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      };
      if (!m) return bad();
      sock.on('error', () => {});
      tunnel(
        m[1],
        Number(m[2]),
        (s) => {
          sock.write('HTTP/1.1 200 OK\r\n\r\n');
          if (head.length) s.write(head);
          s.pipe(sock);
          sock.pipe(s);
          s.on('error', () => sock.destroy());
          sock.on('close', () => s.destroy());
        },
        bad,
      );
    });
    srv.on('error', no);
    srv.listen(0, '127.0.0.1', () => {
      srv.unref();
      ok((srv.address() as net.AddressInfo).port);
    });
  }));

// ---- hiding sensitive values
const SECRET_KEY =
  /(pass(word|wd)?|secret|token|auth|session|cookie|credential|api[-_]?key|apikey|access[-_]?key|private|signature|csrf|xsrf|jwt|bearer|otp|pin|ssn|card|cvv|iban|account[-_]?number|email|phone|address|dob|birth)/i;
const SECRET_VALUE: [RegExp, string][] = [
  [/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g, 'hidden'],
  [/\b(sk|pk|rk|ghp|gho|xox[abp]|AKIA|AIza)[-_]?[\w-]{12,}/g, 'hidden'],
  [/[\w.+-]+@[\w-]+\.[\w.-]{2,}/g, 'hidden@email'],
  [/\b(?:\d[ -]?){13,19}\b/g, 'hidden number'],
  [/\b[a-f0-9]{40,}\b/gi, 'hidden'],
];
export const hideSecrets = (body: string): { text: string; hidden: number } => {
  let hidden = 0;
  const scrub = (s: string) => {
    for (const [re, w] of SECRET_VALUE)
      s = s.replace(re, () => {
        hidden++;
        return w;
      });
    return s;
  };
  try {
    const walk = (v: any, k = '', deep = 0): any => {
      if (deep > 40) return null;
      if (SECRET_KEY.test(k) && v !== null && typeof v !== 'object' && typeof v !== 'boolean') {
        hidden++;
        return '••••';
      }
      if (typeof v === 'string') return scrub(v);
      if (Array.isArray(v)) return v.map((x) => walk(x, k, deep + 1));
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([a, b]) => [a, walk(b, a, deep + 1)]));
      return v;
    };
    return { text: JSON.stringify(walk(JSON.parse(body)), null, 2), hidden };
  } catch {
    return { text: scrub(body), hidden };
  }
};
const cleanUrl = (u: string) => {
  try {
    const x = new URL(u);
    for (const k of [...x.searchParams.keys()]) if (SECRET_KEY.test(k) || /^(key|sig|k)$/i.test(k)) x.searchParams.set(k, 'hidden');
    return x.href;
  } catch {
    return u;
  }
};

const find = (page: Page, t: string) => {
  // People describe what they see; developers can still give a CSS selector.
  if (/^(css=|#|\.|\[|\/\/|xpath=)/.test(t) || /^[a-z]+[.#[]/.test(t)) return page.locator(t.replace(/^css=/, '')).first();
  return page
    .getByRole('button', { name: t })
    .or(page.getByRole('link', { name: t }))
    .or(page.getByLabel(t))
    .or(page.getByPlaceholder(t))
    .or(page.getByText(t, { exact: false }))
    .first();
};
const stepName = (s: Step) =>
  ({
    click: () => `Clicked “${(s as any).target}”`,
    type: () => `Typed into “${(s as any).target}”`,
    choose: () => `Chose “${(s as any).value}”`,
    scroll: () => 'Scrolled down',
    wait: () => ((s as any).target ? `Waited for “${(s as any).target}”` : 'Waited'),
    press: () => `Pressed ${(s as any).key}`,
    more: () => `Kept pressing “${(s as any).target}”`,
    picture: () => 'Took a picture',
  })[s.do]();

/** Google Chrome, where people usually have it. It works as well as the one we add. */
const CHROME = {
  linux: ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'],
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
  win32: [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .map((d) => `${d}\\Google\\Chrome\\Application\\chrome.exe`),
}[process.platform as string];
/** Every browser we could open, best first. */
const found = (added: string) => {
  if (BROWSER_PATH) return fs.existsSync(BROWSER_PATH) ? [BROWSER_PATH] : [];
  const own = CHROME?.find((p) => fs.existsSync(p));
  return [...(fs.existsSync(added) ? [''] : []), ...(own ? [own] : [])];
};

class Playwright implements Driver {
  name = 'browser';
  trouble = '';
  private busy = 0;
  private line: (() => void)[] = [];
  private browser: Promise<Browser> | null = null;
  private idle: NodeJS.Timeout | null = null;
  async ready() {
    if (BROWSER_URL) return true;
    try {
      const { chromium } = await import('playwright-core');
      return found(chromium.executablePath()).length > 0;
    } catch {
      return false;
    }
  }
  private async open(): Promise<Browser> {
    if (this.idle) clearTimeout(this.idle);
    if (!(await this.ready())) throw new Stop('needs_browser');
    if (!this.browser) {
      const { chromium } = await import('playwright-core');
      const port = await startGate();
      this.browser = BROWSER_URL
        ? chromium.connectOverCDP(BROWSER_URL)
        : (async () => {
            let last: unknown;
            for (const p of found(chromium.executablePath()))
              try {
                return await chromium.launch({
                  headless: true,
                  chromiumSandbox: process.env.BROWSER_SANDBOX !== 'off',
                  executablePath: p || undefined,
                  proxy: { server: OUTBOUND_PROXY || `http://127.0.0.1:${port}`, bypass: '<-loopback>' },
                  args: [
                    '--disable-dev-shm-usage',
                    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
                    '--disable-features=ServiceWorker',
                  ],
                });
              } catch (e) {
                last = e;
              }
            throw last;
          })();
      this.browser.then(
        (b) => {
          this.trouble = '';
          b.on('disconnected', () => {
            this.browser = null;
          });
        },
        (e) => {
          this.browser = null;
          this.trouble = /sandbox/i.test(e.message) ? 'sandbox' : 'start';
          console.error('[browser]', String(e.message).split('\n').slice(0, 6).join('\n'));
        },
      );
    }
    return this.browser.catch(() => {
      throw new Stop('browser_broken');
    });
  }
  async run(url: string, o: BrowserOptions): Promise<BrowserResult> {
    const t0 = performance.now();
    const u = checkUrl(url);
    // Each open page costs memory, so only a couple are open at once and the rest wait their turn.
    while (this.busy >= LIMITS.browserAtOnce) await new Promise<void>((r) => this.line.push(r));
    if (o.signal?.aborted) {
      this.line.shift()?.();
      throw new Stop('cancelled');
    }
    this.busy++;
    const b = await this.open().catch((e) => {
      this.busy--;
      this.line.shift()?.();
      throw e;
    });
    const log: BrowserResult['log'] = [];
    const network: NetItem[] = [];
    const jobs: Promise<unknown>[] = [];
    const max = o.timeout ?? LIMITS.browserMs;
    let ctx: BrowserContext | null = null;
    let timer: NodeJS.Timeout | undefined;
    const tick = (what: string, from: number) => log.push({ what, ms: Math.round(performance.now() - from) });
    const work = async (): Promise<BrowserResult> => {
      ctx = await b.newContext({
        viewport: { width: o.width ?? 1280, height: o.height ?? 900 },
        locale: (o.language || 'en-US').split(',')[0],
        userAgent: USER_AGENT,
        serviceWorkers: 'block',
        acceptDownloads: false,
        permissions: [],
        javaScriptEnabled: true,
      });
      ctx.setDefaultTimeout(9000);
      await ctx.route('**/*', async (r) => {
        const q = r.request();
        const x = q.url();
        if (/^(data|blob):/.test(x)) return r.continue();
        try {
          const n = checkUrl(x);
          if (isSample(n.hostname)) {
            const a = readSample(n);
            return await r.fulfill({ status: a.status, contentType: a.type, body: a.body, headers: a.headers });
          }
          if (q.resourceType() === 'media') return await r.abort();
          return await r.continue();
        } catch {
          return r.abort('blockedbyclient').catch(() => {});
        }
      });
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const page = await ctx.newPage();
      page.on('dialog', (d) => d.dismiss().catch(() => {}));
      ctx.on('page', (p) => {
        if (p !== page) p.close().catch(() => {});
      });
      const started = new Map<any, number>();
      let open = 0,
        last = performance.now();
      page.on('request', (q) => {
        started.set(q, performance.now());
        open++;
        last = performance.now();
      });
      for (const e of ['requestfinished', 'requestfailed'] as const)
        page.on(e as 'requestfinished', () => {
          open--;
          last = performance.now();
        });
      // Playwright's own "network idle" only counts the first load, so after a click we wait for the page to go quiet ourselves.
      const settle = async (max: number) => {
        const end = performance.now() + max;
        await page.waitForTimeout(120);
        while (performance.now() < end && (open > 0 || performance.now() - last < 350)) await page.waitForTimeout(60);
      };
      if (o.network)
        page.on('response', (r) => {
          jobs.push(
            (async () => {
              const q = r.request();
              if (!/^(xhr|fetch|eventsource)$/.test(q.resourceType()) || network.length >= 80) return;
              const type = (r.headers()['content-type'] ?? '').split(';')[0];
              const i: NetItem = {
                url: cleanUrl(r.url()),
                host: new URL(r.url()).hostname,
                method: q.method(),
                status: r.status(),
                type,
                ms: Math.round(performance.now() - (started.get(q) ?? performance.now())),
                size: 0,
              };
              network.push(i);
              try {
                const body = await r.body();
                i.size = body.length;
                if (/json|text|xml|graphql/.test(type) && body.length < 1_500_000) {
                  const h = hideSecrets(body.toString('utf8'));
                  i.body = h.text.slice(0, 200_000);
                  i.cut = h.text.length > 200_000;
                  i.hidden = h.hidden;
                }
              } catch {
                /* the page moved on */
              }
            })(),
          );
        });
      let t = performance.now();
      const res = await page.goto(u.href, { waitUntil: 'domcontentloaded', timeout: Math.min(max, 25_000) });
      if (!res) throw new Stop('site_down');
      await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
      if (o.waitFor)
        await find(page, o.waitFor)
          .waitFor({ timeout: 8000 })
          .catch(() => {});
      tick('Opened the page in a browser', t);
      if (o.cookies !== false) {
        // Always the most private choice, and only when the banner offers one.
        const no = page
          .getByRole('button', {
            name: /^(reject|decline|refuse|deny)( all| cookies| optional)*$|^(only )?(strictly )?necessary( cookies)?( only)?$|^continue without/i,
          })
          .first();
        if (await no.isVisible().catch(() => false)) {
          await no.click({ timeout: 2000 }).catch(() => {});
          log.push({ what: 'Said no to cookies' });
        }
      }
      const shots: Buffer[] = [];
      for (const s of (o.steps ?? []).slice(0, 40)) {
        t = performance.now();
        try {
          if (s.do === 'click') await find(page, s.target).click();
          else if (s.do === 'type') await find(page, s.target).fill(s.text);
          else if (s.do === 'choose')
            await find(page, s.target)
              .selectOption({ label: s.value })
              .catch(() => find(page, s.target).selectOption(s.value));
          else if (s.do === 'press') await page.keyboard.press(s.key);
          else if (s.do === 'scroll')
            for (let i = 0; i < Math.min(s.times ?? 3, 30); i++) {
              const h = await page.evaluate('document.body.scrollHeight');
              await page.mouse.wheel(0, 2400);
              await page.waitForTimeout(500);
              if (
                i > 1 &&
                h === (await page.evaluate('document.body.scrollHeight')) &&
                (await page.evaluate('innerHeight + scrollY >= document.body.scrollHeight - 4'))
              )
                break;
            }
          else if (s.do === 'wait') {
            if (s.target) await find(page, s.target).waitFor();
            else await page.waitForTimeout(Math.min(s.seconds ?? 1, 15) * 1000);
          } else if (s.do === 'more')
            for (let i = 0; i < Math.min(s.times ?? 5, 50); i++) {
              const e = find(page, s.target);
              if (!i) await e.waitFor();
              else if (!(await e.isVisible().catch(() => false)) || !(await e.isEnabled().catch(() => false))) break;
              if (!i) await e.click();
              else if (
                !(await e.click({ timeout: 2000 }).then(
                  () => true,
                  () => false,
                ))
              )
                break;
              await settle(4000);
            }
          else if (s.do === 'picture') shots.push(await page.screenshot({ type: 'jpeg', quality: 80 }));
          await settle(3000);
        } catch {
          throw new Stop('unknown', { detail: `We couldn’t find “${(s as any).target ?? (s as any).key ?? s.do}” on the page` });
        }
        tick(stepName(s), t);
      }
      const html = await page.content();
      const pictures: BrowserResult['pictures'] = { steps: shots };
      for (const k of o.pictures ?? []) {
        t = performance.now();
        if (k === 'phone') {
          await page.setViewportSize({ width: 390, height: 844 });
          await page.waitForTimeout(500);
        } else await page.setViewportSize({ width: o.width ?? 1280, height: o.height ?? 900 });
        await page
          .evaluate(
            '(async()=>{for(let y=0;y<Math.min(document.body.scrollHeight,12000);y+=700){scrollTo(0,y);await new Promise(r=>setTimeout(r,60))}scrollTo(0,0)})()',
          )
          .catch(() => {});
        await page.waitForTimeout(150);
        const tall = Number(await page.evaluate('Math.max(document.body.scrollHeight,document.documentElement.scrollHeight)'));
        const width = k === 'phone' ? 390 : (o.width ?? 1280);
        pictures[k] = await page.screenshot(
          tall > 14_000
            ? { type: 'jpeg', quality: 78, fullPage: true, clip: { x: 0, y: 0, width, height: 14_000 } }
            : { type: 'jpeg', quality: 82, fullPage: true },
        );
        tick(k === 'phone' ? 'Took a phone picture' : 'Took a full picture', t);
      }
      await Promise.allSettled(jobs);
      checkUrl(page.url());
      return {
        url: page.url(),
        status: res.status(),
        headers: res.headers(),
        html,
        ms: Math.round(performance.now() - t0),
        pictures,
        network,
        log,
      };
    };
    try {
      return await Promise.race([
        work(),
        new Promise<never>((_, no) => {
          timer = setTimeout(() => no(new Stop('too_slow')), max);
          o.signal?.addEventListener('abort', () => no(new Stop('cancelled')));
        }),
      ]);
    } catch (e) {
      if (/ERR_NAME_NOT_RESOLVED/.test(e.message)) throw new Stop('no_site');
      if (/ERR_TUNNEL|ERR_CONNECTION|ERR_BLOCKED|ERR_CERT|ERR_SSL|ERR_EMPTY/.test(e.message))
        throw new Stop('site_down', { detail: /ERR_\w+/.exec(e.message)?.[0] });
      throw asStop(e);
    } finally {
      clearTimeout(timer);
      await (ctx as BrowserContext | null)?.close().catch(() => {});
      this.busy--;
      this.line.shift()?.();
      this.idle = setTimeout(() => {
        this.close();
      }, 120_000);
      this.idle.unref();
    }
  }
  async close() {
    const b = this.browser;
    this.browser = null;
    await (await b?.catch(() => null))?.close().catch(() => {});
  }
}
export let driver: Driver = new Playwright();
export const useDriver = (d: Driver) => {
  driver = d;
};

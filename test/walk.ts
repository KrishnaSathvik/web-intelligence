// Presses every button and link on every screen in a real browser, and writes down what each one did.
// Used on GitHub, when a commit message says "press every button". Start test/demo.ts first, and once more with --empty.
import fs from 'node:fs';
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { routes, type Shot } from './routes.ts';

const FULL = process.env.FULL ?? 'http://localhost:4310',
  EMPTY = process.env.EMPTY ?? 'http://localhost:4311';
const phone = process.env.ONLY === 'phone';
const id = JSON.parse(fs.readFileSync(process.env.IDS!, 'utf8'));
const b = await chromium.launch({ executablePath: process.env.BROWSER_PATH, headless: true });
const bad: string[] = [];
const PRESS = 'button, a[href], summary, [role=menuitem], [role=tab], [role=radio], [role=option], input[type=checkbox]';
type Thing = { n: number; name: string; key: string; nth: number; on: boolean };

/** Everything that can be pressed and is really in sight, with rows of the same kind counted once or twice. */
const things = (p: Page, inside = '') =>
  p.evaluate(
    ([sel, inside]) => {
      const seen = new Map<string, number>();
      // With something open on top, only that can be pressed.
      const top = [...document.querySelectorAll('[role=dialog]')].at(-1);
      const root = inside ? [...document.querySelectorAll(inside)].at(-1) : (top ?? document);
      return [...document.querySelectorAll(sel)]
        .map((e, n) => ({ e: e as HTMLElement, n }))
        .filter(
          ({ e }) =>
            root && root.contains(e) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !(e as any).disabled,
        )
        .filter(({ e }) => inside || !e.closest('.navpill, .topbar') || location.pathname === '/')
        .map(({ e, n }) => {
          const name = (e.getAttribute('aria-label') || e.textContent || e.title || (e as HTMLInputElement).labels?.[0]?.textContent || '')
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 60);
          const row = e.closest('.tr, li, .card, .sample, .chan, tr, .fact, .kv');
          const key = row
            ? `${row.className}|${row.parentElement?.className}|${e === row ? '' : e.className + (e.getAttribute('aria-label') ?? '')}`
            : `${name}|${e.className}`;
          const on = ['aria-selected', 'aria-checked', 'aria-pressed', 'aria-current'].some(
            (a) => e.hasAttribute(a) && e.getAttribute(a) !== 'false',
          );
          return { n, name, key, on, nth: 0 };
        })
        .filter((t) => {
          const k = (seen.get(t.key) ?? 0) + 1;
          seen.set(t.key, k);
          t.nth = k;
          return k <= 2;
        });
    },
    [PRESS, inside] as const,
  ) as Promise<Thing[]>;
const state = (p: Page) =>
  p.evaluate(() => {
    const t = (document.body.innerText ?? '').replace(/\s+/g, ' ');
    const marks = [
      ...document.querySelectorAll('[aria-expanded],[aria-selected],[aria-checked],[aria-pressed],[aria-current],input,select'),
    ]
      .map(
        (e: any) =>
          `${e.getAttribute('aria-expanded')}${e.getAttribute('aria-selected')}${e.getAttribute('aria-checked')}${e.getAttribute('aria-pressed')}${e.getAttribute('aria-current')}${e.checked ?? ''}${e.value ?? ''}`,
      )
      .join();
    const over = [...document.querySelectorAll('[role=dialog], [role=menu], .morepanel')].at(-1) as HTMLElement | undefined;
    const note = [...document.querySelectorAll('.note')].at(-1)?.textContent ?? '';
    return {
      url: location.pathname + location.search,
      t,
      marks,
      look: document.documentElement.dataset.theme ?? '',
      over: over ? (over.getAttribute('aria-label') || over.innerText).replace(/\s+/g, ' ').slice(0, 140) : '',
      menu: over
        ? over.getAttribute('role') === 'menu'
          ? '[role=menu]'
          : over.classList.contains('morepanel')
            ? '.morepanel'
            : '[role=dialog]'
        : '',
      note,
      at: `${Math.round(scrollY)}`,
      frame: [...document.querySelectorAll('iframe')].map((f) => f.src).join(),
      focus: document.activeElement?.outerHTML.slice(0, 120) ?? '',
    };
  });
const ready = async (p: Page) => {
  await p.waitForSelector('.main, .gate, .gatepage', { timeout: 8000 });
  await p.waitForFunction(() => !document.querySelector('.wait'), undefined, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(220);
};
const walk = async (c: BrowserContext, base: string, [name, at]: Shot, log: string[]) => {
  const p = await c.newPage();
  let calls: string[] = [],
    got = '';
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (/^\/(api|v1)/.test(u.pathname) && !/^\/api\/(side|me|home)$/.test(u.pathname)) calls.push(`${r.method()} ${u.pathname}`);
  });
  p.on('response', (r) => {
    if (r.status() >= 500) bad.push(`${name}: ${r.request().method()} ${new URL(r.url()).pathname} answered ${r.status()}`);
  });
  p.on('pageerror', (e) => bad.push(`${name}: ${got}: ${e.message}`));
  p.on('filechooser', () => (got += ' [asks for a file]'));
  p.on('download', (d) => (got += ` [saves ${d.suggestedFilename()}]`));
  p.on('popup', (x) => {
    got += ` [opens ${x.url()}]`;
    void x.close();
  });
  // Nothing real is thrown away, so the next screen still has something on it.
  await p.route(/\/(api|v1)\//, (r) =>
    r.request().method() === 'DELETE' || /\/(sign-out|stop)$/.test(r.request().url()) ? r.fulfill({ json: { ok: true } }) : r.continue(),
  );
  const open = async () => {
    if (base === EMPTY)
      await fetch(`${EMPTY}/api/everything`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sure: 'delete' }),
      });
    await p.goto(base + at);
    await ready(p);
  };
  const press = async (t: Thing, where: string, deep: string) => {
    got = '';
    calls = [];
    const was = await state(p);
    try {
      // The ring never stands still, so it's pressed where it is.
      const force = await p
        .locator(PRESS)
        .nth(t.n)
        .evaluate((e) => !!e.closest('.ringbox, .fan, .orbit, .pins, .orb'));
      await p.locator(PRESS).nth(t.n).click({ timeout: 2500, force });
    } catch (e: any) {
      const m = String(e.message);
      const who = /<([^>]+)>[^<]*(?:from <[^>]+>[^<]*)? ?(?:subtree )?intercepts pointer events/.exec(m)?.[1];
      bad.push(`${where} “${t.name}” can’t be pressed: ${who ? `covered by <${who.slice(0, 90)}>` : m.split('\n')[0].slice(0, 120)}`);
      return null;
    }
    await p.waitForTimeout(320);
    await p.waitForFunction(() => !document.querySelector('.wait'), undefined, { timeout: 6000 }).catch(() => {});
    const is = await state(p);
    const did = [
      is.url !== was.url && `goes to ${is.url}`,
      is.over && is.over !== was.over && `opens: ${is.over}`,
      was.over && !is.over && 'closes it',
      is.note && is.note !== was.note && `says: ${is.note}`,
      got.trim(),
      is.look !== was.look && 'changes light or dark',
      is.marks !== was.marks && 'changes a choice',
      is.t !== was.t && is.url === was.url && !is.over && !is.note && 'changes the words',
      is.at !== was.at && 'scrolls',
      is.frame !== was.frame && 'changes the page picture',
      calls.length && `asks ${[...new Set(calls)].slice(0, 3).join(', ')}`,
    ].filter(Boolean);
    const words = is.t;
    if (/There’s nothing at this address|Something went wrong|isn’t here any more/.test(words) && name !== 'Not found')
      bad.push(`${where} “${t.name}” ends on an error: ${is.url}`);
    if (!did.length && !t.on) bad.push(`${where} “${t.name}” does nothing${is.focus !== was.focus ? ' (only moves the cursor)' : ''}`);
    log.push(`${deep}${t.name || '(no name)'} → ${did.join('; ') || (t.on ? 'already chosen' : 'NOTHING')}`);
    if (!t.name) bad.push(`${where}: a button with no name`);
    return is;
  };
  try {
    await open();
    log.push(`\n## ${name}  ${at}`);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 1) bad.push(`${name}: ${wide} px wider than the screen`);
    const all = await things(p);
    for (const old of all) {
      let t = old;
      if (t !== all[0]) {
        await open();
        // Rows can move between two visits, so look for the same one again.
        const same = (await things(p)).find((x) => x.key === t.key && x.nth === t.nth);
        if (!same) {
          log.push(`  ${t.name} (not there on a second visit)`);
          continue;
        }
        t = same;
      }
      const r = await press(t, `${name}:`, '  ');
      if (!r?.menu || r.url.split('?')[0] !== at.split('?')[0]) continue;
      const more = (await things(p, r.menu)).slice(0, 14);
      for (const m of more) {
        await open();
        await p
          .locator(PRESS)
          .nth(t.n)
          .click({ timeout: 2500 })
          .catch(() => {});
        await p.waitForTimeout(260);
        const now = (await things(p, r.menu)).find((x) => x.key === m.key && x.name === m.name);
        if (now) await press(now, `${name}: ${t.name} >`, '      ');
      }
    }
  } catch (e: any) {
    bad.push(`${name}: ${e.message.split('\n')[0]}`);
  }
  await p.close();
};
const make = () =>
  b.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    isMobile: phone,
    hasTouch: phone,
    locale: 'en-US',
    timezoneId: 'America/Denver',
    acceptDownloads: true,
  });
const first: Shot[] = [
  ['First visit', '/', ''],
  ['No pages yet', '/pages', ''],
  ['No brands yet', '/pages?type=brands', ''],
  ['No collections yet', '/pages?type=collections', ''],
  ['No sites yet', '/pages?type=sites', ''],
  ['Nothing watched yet', '/watching', ''],
  ['No automations yet', '/watching?tab=automations', ''],
  ['No questions yet', '/search', ''],
  ['No limit yet', '/spending', ''],
  ['No keys yet', '/connect/keys', ''],
  ['No model yet', '/settings/services', ''],
];
const more: Shot[] = [
  ['Brands', '/pages?type=brands', ''],
  ['Collections', '/pages?type=collections', ''],
  ['Sites and lists', '/pages?type=sites', ''],
  ['The site as one table', `/jobs/${id.site}?tab=table`, ''],
  ['Home, whole site', '/?do=site', ''],
  ['Home, ask', '/?do=ask', ''],
];
const list = [...routes(id), ...more].map((r) => [FULL, r] as const);
const empty: string[] = [];
const logs: string[][] = list.map(() => []);
let next = 0;
await Promise.all(
  Array.from({ length: 5 }, async () => {
    const c = await make();
    for (let i = next++; i < list.length; i = next++) await walk(c, list[i][0], list[i][1], logs[i]);
    await c.close();
  }).concat(
    // One at a time, and emptied again before each press, because the first press fills it.
    (async () => {
      const c = await make();
      for (const r of first) await walk(c, EMPTY, r, empty);
      await c.close();
    })(),
  ),
);
await b.close();
console.log(logs.concat(empty).flat().join('\n'));
console.log(`\n######## ${[...new Set(bad)].length} to look at\n${[...new Set(bad)].join('\n')}`);

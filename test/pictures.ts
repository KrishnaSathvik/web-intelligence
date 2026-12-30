// Takes a picture of every screen, light and dark, from the running app. Used on GitHub, where there's a browser.
// Start test/demo.ts first (with a month of use), and once more with --empty and --server.
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { chromium, type Page } from 'playwright-core';
import { routes } from './routes.ts';

const FULL = process.env.FULL ?? 'http://localhost:4310',
  EMPTY = process.env.EMPTY ?? 'http://localhost:4311',
  SERVER = process.env.SERVER ?? 'http://localhost:4312',
  OUT = process.env.OUT ?? 'pictures';
const id = JSON.parse(fs.readFileSync(process.env.IDS!, 'utf8'));
const b = await chromium.launch({ executablePath: process.env.BROWSER_PATH, headless: true });
const problems: string[] = [];
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const list: { file: string; name: string; group: string }[] = [];
const quiet = async (p: Page) => {
  await p.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  await p
    .locator('.wait')
    .first()
    .waitFor({ state: 'detached', timeout: 6000 })
    .catch(() => problems.push(`still loading: ${p.url()}`));
  await p.evaluate('document.fonts.ready');
  await p.waitForTimeout(250);
};
const api = (base: string, m: string, p: string, body?: unknown) =>
  fetch(`${base}/api${p}`, {
    method: m,
    headers: { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  }).then((r) => r.json());
let key = '';
/** The first-visit app goes back to how it was, so the next round is a first visit too. */
const reset = async () => {
  await api(EMPTY, 'DELETE', '/everything', { sure: 'delete' });
  for (const k of (await api(EMPTY, 'GET', '/keys')).keys) await api(EMPTY, 'DELETE', `/keys/${k.id}`);
};
const hide = (p: Page) =>
  p.evaluate(`(() => {
    const w = document.createTreeWalker(document.body, 4);
    while (w.nextNode()) if (/wk_[\\w-]{20,}/.test(w.currentNode.data)) w.currentNode.data = w.currentNode.data.replace(/wk_[\\w-]{20,}/g, 'wk_demo_your_key_is_here');
  })()`);
// GitHub runs the four sets at the same time: ONLY=light-computer, dark-phone and so on. Without it, all four run one after another.
const ONLY = process.env.ONLY ?? '';
const wanted = (theme: string, phone: boolean) => !ONLY || ONLY === `${theme}-${phone ? 'phone' : 'computer'}`;
for (const theme of ['light', 'dark'] as const)
  for (const phone of [false, true]) {
    if (!wanted(theme, phone)) continue;
    const c = await b.newContext({
      viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      deviceScaleFactor: phone ? 2 : 1.5,
      colorScheme: theme,
      isMobile: phone,
      hasTouch: phone,
      locale: 'en-US',
      timezoneId: 'America/Denver',
    });
    const p = await c.newPage();
    let now = '';
    p.on('pageerror', (e) => problems.push(`${now}: ${e.message}`));
    p.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`${now}: ${m.text().slice(0, 300)}`);
    });
    const shoot = async (name: string, group: string) => {
      const file = `${phone ? 'phone-' : ''}${slug(name)}-${theme}.webp`;
      const img = await loadImage(await p.screenshot({ animations: 'disabled' }));
      const k = createCanvas(img.width, img.height);
      k.getContext('2d').drawImage(img, 0, 0);
      fs.writeFileSync(path.join(OUT, file), await k.encode('webp', 86));
      list.push({ file, name, group });
      const wide = (await p.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')) as number;
      if (wide > 1) problems.push(`${file}: ${wide}px wider than the screen`);
      const cut = await p.evaluate(
        `[...document.querySelectorAll('button,.btn,h1,h2')].filter(e=>e.offsetParent&&!e.classList.contains('cut')&&e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).overflow!=='visible').map(e=>e.textContent.slice(0,40)).slice(0,3).join(' | ')`,
      );
      if (cut) problems.push(`${file}: cut off: ${cut}`);
      const odd = await p.evaluate(`(() => {
        const out = [];
        for (const e of document.querySelectorAll('.btn')) if (e.offsetParent && e.getBoundingClientRect().height > 64) out.push('swollen button ' + e.textContent.slice(0, 30));
        for (const e of document.querySelectorAll('.table .tr, .kv, .panel p, .panel h1, .panel h2, .card')) {
          const r = e.getBoundingClientRect();
          if (e.offsetParent && r.width && (r.left < -2 || (e.matches('.tr') && r.width < 200))) out.push('out of place ' + e.textContent.slice(0, 30));
        }
        const own = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
        for (const row of document.querySelectorAll('.tr, .kv, .row, .between')) {
          if (!row.offsetParent) continue;
          const t = [...row.querySelectorAll('*')].filter((e) => own(e) && e.offsetParent && !e.closest('.sr, .over, .code')).map((e) => { const r = e.getBoundingClientRect(), c = e.closest('.cut')?.getBoundingClientRect(); return [e, c ? { left: r.left, top: r.top, bottom: r.bottom, right: Math.min(r.right, c.right), width: Math.min(r.right, c.right) - r.left } : r]; }).filter((x) => x[1].width > 4);
          for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) {
            const [a, x] = t[i], [b, y] = t[j];
            if (a.contains(b) || b.contains(a)) continue;
            if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 6 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 6) { out.push('on top of each other: ' + a.textContent.slice(0, 24) + ' / ' + b.textContent.slice(0, 24)); i = t.length; break; }
          }
        }
        return out.slice(0, 4).join(' | ');
      })()`);
      if (odd) problems.push(`${file}: ${odd}`);
      // The whole screen from top to bottom, for checking what's below the fold.
      const tall = (await p.evaluate('document.documentElement.scrollHeight')) as number;
      if (theme === 'light' && tall > (phone ? 900 : 960) && tall < 9000) {
        const l = await loadImage(await p.screenshot({ animations: 'disabled', fullPage: true, scale: 'css' }));
        const q = createCanvas(l.width, l.height);
        q.getContext('2d').drawImage(l, 0, 0);
        fs.writeFileSync(path.join(OUT, `long-${file}`), await q.encode('webp', 80));
      }
    };
    const visit = async (name: string, at: string, group: string, base = FULL, then?: (p: Page) => Promise<unknown>) => {
      now = name;
      try {
        await p.goto(base + at);
        await quiet(p);
        if (then) {
          await then(p);
          await p.waitForTimeout(350);
        }
        await shoot(name, group);
      } catch (e: any) {
        problems.push(`${name}: ${e.message.split('\n')[0]}`);
      }
    };
    await visit('First visit', '/', 'Start', EMPTY);
    await visit('Paste a link', '/', 'Start', EMPTY, (x) => x.getByLabel('Paste any web address').fill('ostrahome.example/lamps/pebble'));
    await visit('First result', '/', 'Start', EMPTY, async (x) => {
      await x.getByLabel('Paste any web address').fill('ostrahome.example/lamps/pebble');
      await x.keyboard.press('Enter');
      await x.waitForURL('**/pages/p_*');
      await quiet(x);
    });
    if (!phone) {
      now = 'Where a detail came from';
      await p.getByText('Painted steel').last().click();
      await p.waitForTimeout(400);
      await shoot(now, 'Start');
      // The same page, kept, exported and watched
      now = 'Export a page';
      await p.getByRole('button', { name: 'Export' }).click();
      await shoot(now, 'One page');
      await p.keyboard.press('Escape');
      now = 'Put it in a collection';
      await api(EMPTY, 'POST', '/collections', { name: 'Living room' });
      await api(EMPTY, 'POST', '/collections', { name: 'Gifts' });
      await p.reload();
      await quiet(p);
      await p.getByRole('button', { name: 'More' }).last().click();
      await p.getByText('Add to a collection').click();
      await p.waitForTimeout(400);
      await shoot(now, 'One page');
      await p.keyboard.press('Escape');
      now = 'Choose what to watch';
      await p.getByRole('link', { name: 'Watch', exact: true }).click();
      await quiet(p);
      await p.getByText('The price drops').click();
      await shoot(now, 'Watching');
      now = 'Now it’s watched';
      await p.getByRole('button', { name: 'Start watching' }).click();
      await p.waitForSelector('text=Watching for');
      await quiet(p);
      await shoot(now, 'Watching');
    }
    await visit('Try one link, read', '/try', 'Start', FULL, async (x) => {
      await x.getByRole('button', { name: 'A lamp' }).click();
      await x.getByText('Painted steel').last().waitFor();
      await x.waitForTimeout(900);
    });
    for (const [name, at, group] of routes(id)) await visit(name, at, group);
    if (!phone) {
      await visit('Pages that fill in later', `/pages/${id.plants}`, 'One page');
      await visit('Start with a site', '/?do=site&text=ostrahome.example', 'Whole sites');
      await visit('The site as one table', `/jobs/${id.site}?tab=table`, 'Whole sites');
      await visit('Ask a question', '/?do=ask', 'Search and answers', FULL, (x) =>
        x.getByLabel('Ask anything').fill('Which help desk tool is cheapest for a team of ten?'),
      );
      await visit('Start with a brand', '/?do=brand&text=ostrahome.example', 'Brand and design');
      now = 'The guide you download';
      await p.goto('about:blank');
      await p.setContent(await (await fetch(`${FULL}/api/brands/${id.brand}/export?as=guide`)).text());
      await quiet(p);
      await shoot(now, 'Brand and design');
      await visit('Compare with another file', `/pages/${id.pdf26}`, 'Products and files', FULL, async (x) => {
        await x.getByRole('button', { name: 'More' }).last().click();
        await x.getByText('Compare with another file').click();
      });
      await visit('A site that says no, before', '/?do=page&text=closed.example/forbidden', 'When things go wrong');
      await visit('Pages that couldn’t be read', '/pages?type=trouble', 'When things go wrong');
      await visit('Behind a page', `/pages/${id.plants}/behind`, 'One page');
      await visit('Find anything', '/', 'Start', FULL, async (x) => {
        await x.keyboard.press('Control+k');
        await x.getByLabel('Find anything').last().fill('lamp');
        await x.waitForTimeout(500);
      });
      const { id: job } = await api(FULL, 'POST', '/sites', { url: 'norrvik.example', max: 25 });
      await new Promise((r) => setTimeout(r, 4500));
      await visit('A site being read', `/jobs/${job}`, 'Whole sites');
      await api(FULL, 'POST', `/jobs/${job}/stop`);
      await api(FULL, 'DELETE', `/jobs/${job}`);
      const { id: ask } = await api(FULL, 'POST', '/answers', {
        question: 'Which plan suits a team of five?',
        source: 'web',
        mode: 'deep',
      });
      await new Promise((r) => setTimeout(r, 9000));
      await visit('Answer on its way', `/answers/${ask}`, 'Search and answers');
      await api(FULL, 'DELETE', `/answers/${ask}`);
      // At the limit: what's used so far becomes the limit.
      const s = await api(FULL, 'GET', '/settings');
      const { used } = await api(FULL, 'GET', '/spending');
      await api(FULL, 'PATCH', '/settings', { limitOn: true, limit: used });
      await visit('Credit limit reached', '/', 'When things go wrong', FULL, async (x) => {
        await x.getByLabel('Paste any web address').fill('https://ostrahome.example/stories');
        await x.keyboard.press('Enter');
        await x.waitForTimeout(500);
      });
      await visit('Spending at the limit', '/spending', 'When things go wrong');
      await api(FULL, 'PATCH', '/settings', { limitOn: s.limitOn, limit: s.limit });
      await visit('No model yet', '/?do=ask', 'Search and answers', EMPTY);
      await visit('Connect a model', '/settings/services', 'Running it', EMPTY, (x) => x.getByRole('button', { name: /^Claude/ }).click());
      // Connecting an assistant, with a real call from it. The key is thrown away below, and never shown in a picture.
      await visit('What to paste', '/connect', 'Connect apps', EMPTY, async (x) => {
        await x.getByRole('button', { name: 'Make a key' }).click();
        await x.waitForSelector('text=This page tells you when it works');
        key = /wk_[\w-]{20,}/.exec((await x.textContent('body')) ?? '')?.[0] ?? '';
        await hide(x);
        await x.waitForTimeout(2500);
      });
      await fetch(`${EMPTY}/mcp`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${key}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'read_page', arguments: { url: 'https://quillkit.example/docs/start' } },
        }),
      });
      now = 'It’s connected';
      await p.waitForSelector('text=It’s connected', { timeout: 8000 }).catch(() => problems.push('never said it’s connected'));
      await hide(p);
      await shoot(now, 'Connect apps');
      await reset();
      for (const [name, at, group] of [
        ['No pages yet', '/pages', 'Start'],
        ['Nothing watched yet', '/watching', 'Watching'],
        ['No questions yet', '/search', 'Search and answers'],
        ['No limit yet', '/spending', 'Running it'],
      ])
        await visit(name, at, group, EMPTY);
      await visit('New key', '/connect/keys?new=1', 'Connect apps', EMPTY);
      await visit('Make it yours', '/', 'Start', SERVER);
    } else await visit('Menu', '/', 'Start', FULL, (x) => x.getByRole('button', { name: 'More', exact: true }).click());
    await reset();
    await c.close();
  }
// Sharing, once someone has set it up on a server
const set = await fetch(`${SERVER}/api/setup`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: SERVER },
  body: JSON.stringify({ code: 'letmein', name: 'Nora Field', email: 'nora@example.com', pass: 'correct horse battery' }),
});
const cookie = set.headers.getSetCookie()[0]?.split(';')[0] ?? '';
if (!cookie) problems.push(`People: ${set.status} ${await set.text()}`);
else
  for (const theme of ['light', 'dark'] as const) {
    if (!wanted(theme, false)) continue;
    const c = await b.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1.5,
      colorScheme: theme,
      locale: 'en-US',
      timezoneId: 'America/Denver',
    });
    const [name, value] = [cookie.slice(0, cookie.indexOf('=')), cookie.slice(cookie.indexOf('=') + 1)];
    await c.addCookies([{ name, value, url: SERVER }]);
    const p = await c.newPage();
    await p.goto(`${SERVER}/settings/people`);
    await quiet(p);
    await p.getByRole('button', { name: 'Invite someone' }).click();
    await p.getByLabel('Who is it for?').fill('Sam');
    await p.waitForTimeout(300);
    const file = `inviting-someone-${theme}.webp`;
    const img = await loadImage(await p.screenshot({ animations: 'disabled' }));
    const k = createCanvas(img.width, img.height);
    k.getContext('2d').drawImage(img, 0, 0);
    fs.writeFileSync(path.join(OUT, file), await k.encode('webp', 86));
    list.push({ file, name: 'Inviting someone', group: 'Running it' });
    await c.close();
  }
await b.close();
const steps = JSON.parse(fs.readFileSync(new URL('./journeys.json', import.meta.url), 'utf8')) as { name: string; steps: string[] }[];
if (!ONLY.endsWith('phone'))
  for (const j of steps)
    for (const s of j.steps) if (!list.some((x) => x.name === s)) problems.push(`no picture for “${s}” in “${j.name}”`);
fs.writeFileSync(path.join(OUT, `list${ONLY && `-${ONLY}`}.json`), JSON.stringify(list, null, 1));
fs.writeFileSync(path.join(OUT, `problems${ONLY && `-${ONLY}`}.txt`), problems.join('\n'));
console.log(`${list.length} pictures\n${problems.join('\n')}`);

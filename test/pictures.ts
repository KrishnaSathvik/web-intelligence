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
const PHONE = new Set([
  'Home',
  'Page, data',
  'Page with many rows',
  'Pages',
  'Finished site',
  'Results',
  'Answer',
  'Brand',
  'Watching, changes',
  'What changed',
  'Price drop',
  'Price history',
  'Watch a page',
  'Collection',
  'Spending',
  'Settings',
  'Keys',
  'Site said no',
]);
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
    .waitForFunction('!document.querySelector(".wait")', null, { timeout: 6000 })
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
let n = 0;
const order = new Map<string, string>();
for (const theme of ['light', 'dark'] as const)
  for (const phone of [false, true]) {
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
      if (!order.has(name)) order.set(name, String(++n).padStart(2, '0'));
      const file = `${phone ? 'phone-' : ''}${order.get(name)}-${slug(name)}-${theme}.webp`;
      const img = await loadImage(await p.screenshot({ animations: 'disabled' }));
      const k = createCanvas(img.width, img.height);
      k.getContext('2d').drawImage(img, 0, 0);
      fs.writeFileSync(path.join(OUT, file), await k.encode('webp', 86));
      list.push({ file, name, group });
      const wide = (await p.evaluate('document.documentElement.scrollWidth - innerWidth')) as number;
      if (wide > 1) problems.push(`${file}: ${wide}px wider than the screen`);
      const cut = await p.evaluate(
        `[...document.querySelectorAll('button,.btn,h1,h2')].filter(e=>e.offsetParent&&!e.classList.contains('cut')&&e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).overflow!=='visible').map(e=>e.textContent.slice(0,40)).slice(0,3).join(' | ')`,
      );
      if (cut) problems.push(`${file}: cut off: ${cut}`);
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
    for (const [name, at, group] of routes(id)) if (!phone || PHONE.has(name)) await visit(name, at, group);
    if (!phone) {
      await visit('Pages that fill in later', `/pages/${id.plants}`, 'One page');
      await visit('A detail, marked on the page', `/pages/${id.lamp}`, 'One page', FULL, (x) =>
        x.getByText('Painted steel').last().click(),
      );
      await visit('Behind a page', `/pages/${id.plants}/behind`, 'One page');
      await visit('Steps, saved', `/pages/${id.plants}/steps`, 'One page');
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
      const s = await api(FULL, 'GET', '/settings');
      await api(FULL, 'PATCH', '/settings', { limit: 100 });
      await visit('Credit limit reached', '/', 'When things go wrong', FULL, async (x) => {
        await x.getByLabel('Paste any web address').fill('https://ostrahome.example/stories');
        await x.keyboard.press('Enter');
        await x.waitForTimeout(500);
      });
      await visit('Spending at the limit', '/spending', 'When things go wrong');
      await api(FULL, 'PATCH', '/settings', { limit: s.limit });
      for (const [name, at, group] of [
        ['No pages yet', '/pages', 'Start'],
        ['Nothing watched yet', '/watching', 'Watching'],
        ['No answers yet', '/answers', 'Search and answers'],
        ['No search service', '/answers/new', 'Search and answers'],
      ])
        await visit(name, at, group, EMPTY);
      await visit('Make it yours', '/', 'Start', SERVER);
      await visit('New key', '/connect/keys?new=1', 'Connect apps', EMPTY);
      await visit('Connect a model', '/connect/services', 'Connect apps', EMPTY, (x) => x.getByRole('button', { name: /^Claude/ }).click());
    } else await visit('Menu', '/', 'Start', FULL, (x) => x.getByRole('button', { name: 'More' }).click());
    await c.close();
  }
await b.close();
fs.writeFileSync(path.join(OUT, 'list.json'), JSON.stringify(list, null, 1));
fs.writeFileSync(path.join(OUT, 'problems.txt'), problems.join('\n'));
console.log(`${list.length} pictures\n${problems.join('\n')}`);

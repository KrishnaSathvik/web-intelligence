// Takes pictures of the demo. Used on GitHub, where there's a browser. tools/jobs.json says which ones.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2' };
http
  .createServer((q, r) => {
    const f = path.join('demo', decodeURIComponent(q.url.split(/[?#]/)[0]));
    fs.readFile(f, (e, d) => {
      r.writeHead(e ? 404 : 200, { 'content-type': T[f.split('.').pop()] || 'text/plain' });
      r.end(e ? '' : d);
    });
  })
  .listen(8080);
const jobs = JSON.parse(fs.readFileSync('tools/jobs.json')),
  b = await chromium.launch({ executablePath: process.env.BROWSER_PATH }),
  log = [],
  Q = jobs.quality || 82,
  U = 'http://localhost:8080/';
fs.mkdirSync('shots', { recursive: true });
if (jobs.sites) {
  const p = await b.newPage({ viewport: { width: 1800, height: 1200 }, deviceScaleFactor: 1.6 });
  await p.goto(U + 'sites.html', { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  for (const e of await p.$$('.s')) await e.screenshot({ path: `shots/s-${await e.getAttribute('id')}.jpg`, type: 'jpeg', quality: 92 });
  await p.close();
}
const one = async (j) => {
  const ph = j.phone,
    c = await b.newContext({
      viewport: ph ? { width: 390, height: j.h || 760 } : { width: j.w || 1440, height: j.h || 900 },
      deviceScaleFactor: j.dpr || (ph ? 2 : 1.5),
      isMobile: !!ph,
      hasTouch: !!ph,
      reducedMotion: j.calm ? 'reduce' : 'no-preference',
    }),
    p = await c.newPage();
  p.on('pageerror', (e) => log.push(`${j.name}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && log.push(`${j.name}: ${m.text()} ${m.location().url}`));
  if (j.dark) await p.addInitScript(() => (localStorage.look4 = 'dark'));
  await p.goto(U + 'index.html#' + (j.at || 'start'), { waitUntil: 'load' });
  await p.waitForTimeout(j.wait || 2200);
  for (const s of j.do || []) {
    if (s.click) await p.locator(s.click).first().click({ timeout: 4000 }).catch((e) => log.push(`${j.name}: ${e.message.split('\n')[0]}`));
    if (s.hover) await p.locator(s.hover).first().hover();
    if (s.to) await p.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'start', behavior: 'instant' }), s.to);
    if (s.by) await p.evaluate((y) => scrollBy({ top: y, behavior: 'instant' }), s.by);
    if (s.wait) await p.waitForTimeout(s.wait);
    if (s.snap) await p.screenshot({ path: `shots/${s.snap}.jpg`, type: 'jpeg', quality: Q });
    if (s.url && !p.url().endsWith(s.url)) log.push(`${j.name}: expected ${s.url}, got ${p.url()}`);
  }
  if (j.tall) {
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    await p.setViewportSize({ width: ph ? 390 : j.w || 1440, height: h });
    await p.waitForTimeout(900);
  }
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) log.push(`${j.name}: ${wide}px too wide`);
  if (!j.nosnap) await p.screenshot({ path: `shots/${j.name}.jpg`, type: 'jpeg', quality: Q, fullPage: !!j.full });
  await c.close();
};
const q = [...jobs.list];
await Promise.all(
  [0, 1, 2].map(async () => {
    while (q.length) {
      const j = q.shift();
      await one(j).catch((e) => log.push(`${j.name}: ${e.message.split('\n')[0]}`));
    }
  }),
);
fs.writeFileSync('shots/log.txt', log.join('\n') || 'no problems');
await b.close();
process.exit(0);

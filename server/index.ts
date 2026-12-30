// Starts everything: the screens, the web API, the connection for AI tools, and the work that runs by itself.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { app as screens } from './app.ts';
import { fromHere } from './auth.ts';
import { backup, backups, tidy } from './care.ts';
import { APP_NAME, DATA_DIR, HOST, LIMITS, PORT, PUBLIC_URL } from './config.ts';
import { assetOk, hash } from './engine/copy.ts';
import { fetchUrl } from './engine/net.ts';
import { recover, kick } from './jobs.ts';
import { deliverDue } from './notify.ts';
import { mcp, v1 } from './v1.ts';
import { lookDue } from './watch.ts';
import { flowsDue } from './workflows.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const dist = path.join(root, 'dist');
export const server = new Hono();
server.use('*', async (c, next) => { await next(); if (!c.res.headers.get('content-security-policy')) c.header('content-security-policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"); c.header('x-content-type-options', 'nosniff'); c.header('referrer-policy', 'no-referrer'); c.header('cross-origin-opener-policy', 'same-origin'); });
server.use('/api/*', compress()); server.use('/v1/*', compress());
server.get('/healthz', (c) => c.text('ok'));
server.route('/api', screens); server.route('/v1', v1); server.all('/mcp', mcp);

// Pictures and fonts for saved copies. Signed, so only pages we saved can use it.
const TYPES = /^(image\/(png|jpe?g|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon|bmp)|font\/|application\/(font|x-font|vnd\.ms-fontobject)|application\/octet-stream)/;
server.get('/asset', async (c) => {
  const u = c.req.query('u') ?? '', k = c.req.query('k') ?? ''; if (!fromHere(c) || !assetOk(u, k)) return c.text('', 403); const f = path.join(DATA_DIR, 'assets', hash(u)); let type = '', body: Buffer;
  if (fs.existsSync(f)) { const b = fs.readFileSync(f); const n = b.indexOf(10); type = b.subarray(0, n).toString(); body = b.subarray(n + 1); } else { try { const r = await fetchUrl(u, { maxBytes: LIMITS.assetBytes, timeout: 12_000, accept: 'image/*,font/*,*/*' }); if (r.status >= 400) return c.text('', 404); type = r.type || 'application/octet-stream'; if (!TYPES.test(type)) return c.text('', 415); body = r.body; fs.writeFileSync(f, Buffer.concat([Buffer.from(`${type}\n`), body])); } catch { return c.text('', 404); } }
  if (type === 'application/octet-stream' && !/\.(woff2?|ttf|otf|png|jpe?g|webp|gif)(\?|$)/i.test(u)) return c.text('', 415); return new Response(body as any, { headers: { 'content-type': type, 'cache-control': 'private, max-age=604800', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } });
});

const MIME: Record<string, string> = { js: 'text/javascript', css: 'text/css', html: 'text/html; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', ico: 'image/x-icon', txt: 'text/plain' };
server.get('*', (c) => {
  const p = path.normalize(decodeURIComponent(new URL(c.req.url).pathname)).replace(/^(\.\.[/\\])+/, ''); let f = path.join(dist, p); if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { if (path.extname(p) && p.startsWith('/assets/')) return c.text('', 404); f = path.join(dist, 'index.html'); } if (!fs.existsSync(f)) return c.text('The screens haven’t been built yet. Run “npm run build”, then start again.', 503);
  const ext = path.extname(f).slice(1); return new Response(fs.readFileSync(f) as any, { headers: { 'content-type': MIME[ext] ?? 'application/octet-stream', 'cache-control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' } });
});

export const start = (port = PORT) => {
  recover(); const every = (ms: number, f: () => unknown) => { const t = setInterval(() => { try { Promise.resolve(f()).catch((e) => console.error('[background]', e)); } catch (e) { console.error('[background]', e); } }, ms); t.unref(); return t; };
  const timers = [every(15_000, lookDue), every(15_000, flowsDue), every(2_000, deliverDue), every(5_000, kick), every(3_600_000, tidy), every(3_600_000, () => (Date.now() - (backups()[0]?.at ?? 0) > 86_400_000 ? backup() : undefined))];
  const s = serve({ fetch: server.fetch, port, hostname: HOST }); return { server: s, stop: () => { timers.forEach(clearInterval); s.close(); } };
};
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = start(); s.server.on('error', (e: any) => { console.error(e.code === 'EADDRINUSE' ? `Something else is already using port ${PORT}. Start with another one: PORT=4311 npm start` : e.message); process.exit(1); });
  s.server.on('listening', () => console.log(`\n  ${APP_NAME === 'Untitled' ? 'The app' : APP_NAME} is running. Open ${PUBLIC_URL}\n`)); for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { s.stop(); setTimeout(() => process.exit(0), 300); });
}

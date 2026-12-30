// Starts everything: the screens, the web API, the connection for AI tools, and the work that runs by itself.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { app as screens } from './app.ts';
import { asset } from './asset.ts';
import { fromHere, needsSetup, setupCode } from './auth.ts';
import { backup, backups, tidy } from './care.ts';
import { APP_NAME, HOST, PORT, PUBLIC_URL } from './config.ts';
import { driver } from './engine/browser.ts';
import { assetOk } from './engine/copy.ts';
import { recover, kick } from './jobs.ts';
import { deliverDue } from './notify.ts';
import { mcp, v1 } from './v1.ts';
import { lookDue } from './watch.ts';
import { flowsDue } from './workflows.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
export const server = new Hono();
server.use('*', async (c, next) => {
  await next();
  if (!c.res.headers.get('content-security-policy'))
    c.header(
      'content-security-policy',
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
    );
  c.header('x-content-type-options', 'nosniff');
  c.header('referrer-policy', 'no-referrer');
  c.header('cross-origin-opener-policy', 'same-origin');
});
server.use('/api/*', compress());
server.use('/v1/*', compress());
server.get('/healthz', (c) => c.text('ok'));
server.route('/api', screens);
server.route('/v1', v1);
server.all('/mcp', mcp);

// Pictures and fonts for saved copies. Signed, so only pages we saved can use it.
server.get('/asset', async (c) => {
  const u = c.req.query('u') ?? '',
    k = c.req.query('k') ?? '';
  return fromHere(c) && assetOk(u, k) ? asset(u) : c.text('', 403);
});

const MIME: Record<string, string> = {
  js: 'text/javascript',
  css: 'text/css',
  html: 'text/html; charset=utf-8',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  png: 'image/png',
  webp: 'image/webp',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  ico: 'image/x-icon',
  txt: 'text/plain',
};
server.get('*', (c) => {
  const p = path.normalize(decodeURIComponent(new URL(c.req.url).pathname)).replace(/^(\.\.[/\\])+/, '');
  let f = path.join(dist, p);
  if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    if (path.extname(p) && p.startsWith('/assets/')) return c.text('', 404);
    f = path.join(dist, 'index.html');
  }
  if (!fs.existsSync(f)) return c.text('The screens haven’t been built yet. Run “npm run build”, then start again.', 503);
  const ext = path.extname(f).slice(1);
  return new Response(fs.readFileSync(f) as any, {
    headers: {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'cache-control': p.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : /^\/(front|fonts)\//.test(p)
          ? 'public, max-age=86400'
          : 'no-cache',
    },
  });
});

export const start = (port = PORT) => {
  recover();
  const every = (ms: number, f: () => unknown) => {
    const t = setInterval(() => {
      try {
        Promise.resolve(f()).catch((e) => console.error('[background]', e));
      } catch (e) {
        console.error('[background]', e);
      }
    }, ms);
    t.unref();
    return t;
  };
  const timers = [
    every(15_000, lookDue),
    every(15_000, flowsDue),
    every(2_000, deliverDue),
    every(5_000, kick),
    every(3_600_000, tidy),
    every(3_600_000, () => (Date.now() - (backups()[0]?.at ?? 0) > 86_400_000 ? backup() : undefined)),
  ];
  const s = serve({ fetch: server.fetch, port, hostname: HOST });
  return {
    server: s,
    stop: () => {
      timers.forEach(clearInterval);
      s.close();
      void driver.close?.();
    },
  };
};
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = start();
  s.server.on('error', (e: any) => {
    console.error(
      e.code === 'EADDRINUSE' ? `Something else is already using port ${PORT}. Start with another one: PORT=4311 npm start` : e.message,
    );
    process.exit(1);
  });
  s.server.on('listening', () =>
    console.log(
      `\n  ${APP_NAME === 'Untitled' ? 'The app' : APP_NAME} is running. Open ${PUBLIC_URL}\n${needsSetup() && !process.env.SETUP_CODE ? `  To make it yours, enter this setup code: ${setupCode}\n` : ''}`,
    ),
  );
  for (const sig of ['SIGINT', 'SIGTERM'] as const)
    process.on(sig, () => {
      s.stop();
      setTimeout(() => process.exit(0), 300);
    });
}

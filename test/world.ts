// A whole app of its own for each test file: an empty folder, stand-in services, and the real server.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import { standins } from './standins.ts';

export const world = async (env: Record<string, string> = {}, o: { slow?: () => number; port?: number } = {}) => {
  const out = await standins(o);
  const dir = env.DATA_DIR ?? fs.mkdtempSync(path.join(os.tmpdir(), 'app-test-'));
  Object.assign(process.env, {
    DATA_DIR: dir,
    EXTRA_SITES: fileURLToPath(new URL('./sites', import.meta.url)),
    ALLOW_LOCAL_HOOKS: '1',
    COUNT_SAMPLES: '1',
    TELEGRAM_API: `${out.url}/telegram`,
    PUBLIC_URL: `http://127.0.0.1:${o.port ?? 4999}`,
    ...env,
  });
  const { start } = await import('../server/index.ts');
  const s = start(o.port ?? 0);
  await new Promise<void>((d) => (s.server.listening ? d() : s.server.once('listening', () => d())));
  const port = (s.server.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}`;
  let cookie = '';
  const call = async (method: string, p: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await fetch(url + p, {
      method,
      redirect: 'manual',
      headers: {
        ...(body !== undefined && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
    const c = r.headers.get('set-cookie');
    if (c && !headers.cookie) cookie = c.split(';')[0];
    const t = await r.text();
    let j: any = t;
    try {
      j = JSON.parse(t);
    } catch {
      /* text */
    }
    return { status: r.status, body: j, headers: r.headers };
  };
  const api = async (method: string, p: string, body?: unknown) => (await call(method, `/api${p}`, body)).body;
  const until = async <T>(f: () => Promise<T | false | null | undefined> | T | false | null | undefined, ms = 45_000): Promise<T> => {
    const end = Date.now() + ms;
    for (;;) {
      const v = await f();
      if (v) return v;
      if (Date.now() > end) throw new Error('Waited too long');
      await new Promise((d) => setTimeout(d, 40));
    }
  };
  return {
    url,
    dir,
    out,
    call,
    api,
    until,
    forget: () => {
      cookie = '';
    },
    cookie: () => cookie,
    close: async () => {
      s.stop();
      await (await import('../server/engine/browser.ts')).driver.close?.();
      out.close();
      if (!env.DATA_DIR) fs.rmSync(dir, { recursive: true, force: true });
    },
  };
};
export type World = Awaited<ReturnType<typeof world>>;

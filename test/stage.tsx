// Runs the real server next to the screens, so tests can use the app the way a person would.
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { act, cleanup, configure, render, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { App } from '../web/src/main.tsx';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screens-'));
const started: ChildProcess[] = [];
export const real = globalThis.fetch;
let base = '';
const P = 4400 + (process.pid % 500) * 2;
export const FULL = `http://localhost:${P}`,
  EMPTY = `http://localhost:${P + 1}`;
export const ids: Record<string, string> = {};
configure({
  asyncUtilTimeout: 8000, // GitHub's machines are slow at times
  getElementError: (m) =>
    new Error(`${String(m).split('\n')[0]}\nat ${location.pathname}${location.search}\n${document.body.textContent!.slice(0, 1500)}`),
});
export const errors: string[] = [];
const start = (port: number, more: string[]) => {
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--import', 'tsx', 'test/demo.ts', ...more], {
    env: { ...process.env, PORT: String(port), DATA_DIR: path.join(dir, String(port)), IDS: path.join(dir, `${port}.json`) },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  started.push(p);
  return new Promise<void>((ok, no) => {
    p.stdout!.on('data', (d) => String(d).includes('Ready') && ok());
    p.on('exit', (c) => no(new Error(`stopped with ${c}`)));
  });
};
export const servers = (which: ('full' | 'empty')[]) => {
  beforeAll(async () => {
    await Promise.all([which.includes('full') && start(P, []), which.includes('empty') && start(P + 1, ['--empty'])]);
    if (which.includes('full')) Object.assign(ids, JSON.parse(fs.readFileSync(path.join(dir, `${P}.json`), 'utf8')));
    globalThis.fetch = ((u: any, o: any) =>
      real(typeof u === 'string' && u.startsWith('/') ? base + u : u, o?.signal ? { ...o, signal: undefined } : o)) as any;
  }, 60_000);
  afterAll(() => {
    for (const p of started) p.kill();
    globalThis.fetch = real;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  beforeEach(() => {
    errors.length = 0;
    vi.spyOn(console, 'error').mockImplementation((...a) => {
      errors.push(a.map(String).join(' ').slice(0, 400));
    });
    Element.prototype.scrollIntoView = () => {};
    (Element.prototype as any).scrollTo = () => {};
    HTMLCanvasElement.prototype.getContext = (() => null) as any;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });
};
export const show = async (at: string, where = FULL) => {
  base = where;
  history.replaceState(null, '', at);
  const r = render(<App />);
  await waitFor(
    () => {
      if (!r.container.querySelector('.main, .gate, .gatepage')) throw new Error('not yet');
      if (r.container.querySelector('.wait')) throw new Error('still loading');
    },
    { timeout: 8000 },
  );
  await act(async () => {
    await new Promise((d) => setTimeout(d, 60));
  });
  return r;
};
export const words = (e: Element) => {
  const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
  const o: string[] = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.textContent!.trim();
    if (t && !['SCRIPT', 'STYLE'].includes(n.parentElement!.tagName)) o.push(t);
  }
  return o.join(' ');
};

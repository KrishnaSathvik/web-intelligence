// The sample websites that ship with the app. They answer like real sites, but never leave this computer.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTRA_SITES } from '../config.ts';

const roots = [fileURLToPath(new URL('../samples', import.meta.url)), ...(EXTRA_SITES ? [path.resolve(EXTRA_SITES)] : [])];
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.csv': 'text/csv',
  '.woff2': 'font/woff2',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
export type SiteAnswer = { status: number; type: string; body: Buffer; headers: Record<string, string> };
/** Tests and the demo can change what a stand-in page says. */
const changed = new Map<string, SiteAnswer | null>();
export const changeSite = (url: string, body: string | Buffer | null, o: Partial<SiteAnswer> = {}) =>
  changed.set(
    url.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    body === null ? null : { status: 200, type: TYPES['.html'], headers: {}, ...o, body: Buffer.from(body as any) },
  );
export const resetSites = () => changed.clear();

export const isSample = (host: string) => host.endsWith('.example') && roots.some((r) => fs.existsSync(path.join(r, host)));
export const readSample = (u: URL): SiteAnswer => {
  const key = (u.host + u.pathname + u.search).replace(/\/$/, '');
  const c = changed.get(key);
  if (c) return c;
  const none = {
    status: 404,
    type: TYPES['.html'],
    headers: {},
    body: Buffer.from('<!doctype html><title>Not found</title><h1>Not found</h1><p>This page doesn’t exist.</p>'),
  };
  if (c === null) return none;
  for (const r of roots) {
    const base = path.join(r, u.host);
    if (!fs.existsSync(base)) continue;
    const rules = path.join(base, '_answers.json');
    if (fs.existsSync(rules)) {
      const a = JSON.parse(fs.readFileSync(rules, 'utf8'))[u.pathname];
      if (a) return { status: a.status ?? 200, type: a.type ?? TYPES['.html'], headers: a.headers ?? {}, body: Buffer.from(a.body ?? '') };
    }
    const p = path.normalize(path.join(base, decodeURIComponent(u.pathname)));
    if (!p.startsWith(base)) return none;
    for (const f of [p, `${p}.html`, path.join(p, 'index.html')])
      if (fs.existsSync(f) && fs.statSync(f).isFile())
        return { status: 200, type: TYPES[path.extname(f)] ?? 'application/octet-stream', headers: {}, body: fs.readFileSync(f) };
  }
  return none;
};

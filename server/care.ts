// Looking after the app itself: backups, tidying up, and how it's doing.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { backup as copyDb } from 'node:sqlite';
import { DATA_DIR, HOST, LIMITS, now, PORT } from './config.ts';
import { all, db, json, one, run, settings } from './db.ts';
import { driver } from './engine/browser.ts';
import { zip } from './engine/exports.ts';
import type { PageData } from './engine/types.ts';
import * as pages from './pages.ts';
import * as providers from './providers.ts';

const DIR = path.join(DATA_DIR, 'backups');
export const backups = () =>
  fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith('.db'))
    .map((name) => {
      const p = path.join(DIR, name);
      const s = fs.statSync(p);
      return { name, path: p, size: s.size, at: s.mtimeMs };
    })
    .sort((a, b) => b.at - a.at);
export const backup = async () => {
  const name = `backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.db`;
  await copyDb(db, path.join(DIR, name));
  for (const b of backups().slice(7)) fs.rmSync(b.path, { force: true });
  return backups().find((b) => b.name === name)!;
};
const sizeOf = (d: string): number => {
  let n = 0;
  try {
    for (const e of fs.readdirSync(d, { withFileTypes: true }))
      n += e.isDirectory() ? sizeOf(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size;
  } catch {
    /* being written to */
  }
  return n;
};
const started = Date.now();
export const health = async () => {
  const ready = await driver.ready();
  const day = now() - 86_400_000;
  const u = one("SELECT COUNT(*) n, SUM(ok=0) bad FROM usage WHERE at>=? AND kind IN ('page','site','watch','file')", day)!;
  const disk = (() => {
    try {
      const s = fs.statfsSync(DATA_DIR);
      return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
    } catch {
      return null;
    }
  })();
  return {
    up: Date.now() - started,
    address: `${HOST}:${PORT}`,
    browser: ready,
    trouble: driver.trouble || undefined,
    memory: process.memoryUsage().rss,
    disk,
    space: {
      total: sizeOf(DATA_DIR),
      copies: sizeOf(path.join(DATA_DIR, 'copies')),
      pictures: sizeOf(path.join(DATA_DIR, 'pictures')),
      files: sizeOf(path.join(DATA_DIR, 'files')),
    },
    counts: { pages: one('SELECT COUNT(*) n FROM pages')!.n, versions: one('SELECT COUNT(*) n FROM versions')!.n },
    today: { read: u.n, failed: u.bad ?? 0 },
    line: pages.lanesNow(),
    waiting: one(
      "SELECT COUNT(*) n FROM job_items i JOIN jobs j ON j.id=i.job_id WHERE i.state='waiting' AND j.state IN ('running','waiting')",
    )!.n,
    services: providers.list().map((p: any) => ({ name: p.name, kind: p.kind, state: p.state, why: p.last_error })),
    slow: all(
      "SELECT host, ROUND(AVG(ms)) ms, COUNT(*) n, SUM(ok=0) bad FROM usage WHERE at>=? AND host IS NOT NULL AND how!='saved' GROUP BY host ORDER BY bad DESC, ms DESC LIMIT 6",
      now() - 7 * 86_400_000,
    ),
    node: process.version,
    system: `${os.type()} ${os.arch()}`,
    limits: LIMITS,
    backup: backups()[0] ? { at: backups()[0].at, size: backups()[0].size } : null,
  };
};
/** Removes what's older than the person wants to keep. Anything watched or in a collection stays. */
export const tidy = () => {
  const s = settings();
  if (s.keepDays)
    for (const p of all(
      'SELECT id FROM pages WHERE read_at<? AND id NOT IN (SELECT page_id FROM collection_items) AND id NOT IN (SELECT page_id FROM watches WHERE page_id IS NOT NULL)',
      now() - s.keepDays * 86_400_000,
    ))
      pages.removePage(p.id);
  run('DELETE FROM idempotency WHERE at<?', now() - 86_400_000);
  run('DELETE FROM sessions WHERE expires<?', Date.now());
  run('DELETE FROM requests WHERE at<?', now() - 60 * 86_400_000);
  const dir = path.join(DATA_DIR, 'assets');
  let total = 0;
  for (const f of fs
    .readdirSync(dir)
    .map((n) => ({ n, s: fs.statSync(path.join(dir, n)) }))
    .sort((a, b) => b.s.atimeMs - a.s.atimeMs)) {
    total += f.s.size;
    if (total > 500_000_000) fs.rmSync(path.join(dir, f.n), { force: true });
  }
};
export const exportAll = () => {
  const f: Record<string, string | Buffer> = {};
  for (const p of all("SELECT id,url,version_id,read_at FROM pages WHERE state='ok'")) {
    const d = pages.dataOf(p.version_id) as PageData;
    if (!d) continue;
    f[`pages/${p.id}.md`] = `# ${d.title}\n\n${p.url}\n\n${d.text}\n`;
    f[`pages/${p.id}.json`] = JSON.stringify({ ...d, url: p.url, read: new Date(p.read_at).toISOString(), how: undefined }, null, 1);
  }
  f['collections.json'] = JSON.stringify(
    all('SELECT * FROM collections').map((c) => ({
      ...c,
      pages: all('SELECT p.id, p.url, p.title FROM collection_items i JOIN pages p ON p.id=i.page_id WHERE i.collection_id=?', c.id),
    })),
    null,
    1,
  );
  f['answers.json'] = JSON.stringify(
    all('SELECT question,body,sources,at FROM answers').map((a) => ({ ...a, body: json(a.body, null), sources: json(a.sources, []) })),
    null,
    1,
  );
  f['watching.json'] = JSON.stringify(
    { watches: all('SELECT w.*, p.url FROM watches w JOIN pages p ON p.id=w.page_id'), changes: all('SELECT * FROM changes') },
    null,
    1,
  );
  f['automations.json'] = JSON.stringify(
    all('SELECT id,name,body,state,created FROM workflows').map((w) => ({ ...w, body: json(w.body, null) })),
    null,
    1,
  );
  f['searches.json'] = JSON.stringify(
    all('SELECT * FROM searches').map((s) => ({ ...s, results: json(s.results, []) })),
    null,
    1,
  );
  return zip(f);
};
export const dropAll = () => {
  for (const p of all('SELECT id FROM pages')) pages.removePage(p.id);
  for (const t of [
    'jobs',
    'usage',
    'requests',
    'watches',
    'changes',
    'notices',
    'deliveries',
    'collections',
    'templates',
    'recipes',
    'workflows',
    'kits',
    'searches',
    'answers',
    'site_habits',
    'idempotency',
  ])
    if (t !== 'usage') run(`DELETE FROM ${t}`);
  run("UPDATE usage SET name='', page_id=NULL, host=NULL");
  for (const d of ['assets', 'copies', 'pictures', 'files', 'backups'])
    for (const f of fs.readdirSync(path.join(DATA_DIR, d))) fs.rmSync(path.join(DATA_DIR, d, f), { force: true });
};

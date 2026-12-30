import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { DATA_DIR } from './config.ts';

export const db = new DatabaseSync(path.join(DATA_DIR, 'app.db'));
db.exec(`
PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000; PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT, pass TEXT, role TEXT NOT NULL, created INTEGER NOT NULL, last_seen INTEGER);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY, id TEXT UNIQUE, role TEXT NOT NULL, note TEXT, created INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pages(
  id TEXT PRIMARY KEY, url TEXT NOT NULL UNIQUE, host TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'page', kind TEXT, title TEXT, inside TEXT,
  state TEXT NOT NULL, reason TEXT, icon TEXT, version_id TEXT, read_at INTEGER, created INTEGER NOT NULL, note TEXT, note_level TEXT, job_id TEXT, sample INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS pages_host ON pages(host); CREATE INDEX IF NOT EXISTS pages_read ON pages(read_at DESC);
CREATE TABLE IF NOT EXISTS versions(
  id TEXT PRIMARY KEY, page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE, at INTEGER NOT NULL, hash TEXT, data TEXT NOT NULL, copy INTEGER DEFAULT 0, etag TEXT, modified TEXT);
CREATE INDEX IF NOT EXISTS versions_page ON versions(page_id, at DESC);
CREATE TABLE IF NOT EXISTS jobs(
  id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT, input TEXT NOT NULL, state TEXT NOT NULL, why TEXT, done INTEGER DEFAULT 0, total INTEGER DEFAULT 0, failed INTEGER DEFAULT 0,
  credits INTEGER DEFAULT 0, result TEXT, created INTEGER NOT NULL, started INTEGER, finished INTEGER, parent TEXT, key_id TEXT, priority INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS jobs_state ON jobs(state, priority DESC, created);
CREATE TABLE IF NOT EXISTS job_items(
  id INTEGER PRIMARY KEY, job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE, url TEXT NOT NULL, depth INTEGER DEFAULT 0, state TEXT NOT NULL, reason TEXT, page_id TEXT, tries INTEGER DEFAULT 0, after INTEGER DEFAULT 0, meta TEXT, UNIQUE(job_id, url));
CREATE INDEX IF NOT EXISTS items_state ON job_items(job_id, state);
CREATE TABLE IF NOT EXISTS usage(
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, name TEXT, what TEXT, credits INTEGER NOT NULL, page_id TEXT, job_id TEXT, key_id TEXT, host TEXT, ms INTEGER, how TEXT, ok INTEGER DEFAULT 1, saved INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS usage_at ON usage(at DESC);
CREATE TABLE IF NOT EXISTS requests(
  id TEXT PRIMARY KEY, at INTEGER NOT NULL, via TEXT NOT NULL, method TEXT, path TEXT NOT NULL, body TEXT, status INTEGER, ms INTEGER, credits INTEGER DEFAULT 0, key_id TEXT, answer TEXT);
CREATE INDEX IF NOT EXISTS requests_at ON requests(at DESC);
CREATE TABLE IF NOT EXISTS watches(
  id TEXT PRIMARY KEY, page_id TEXT REFERENCES pages(id) ON DELETE CASCADE, search_id TEXT, name TEXT, what TEXT NOT NULL, rule TEXT NOT NULL, every INTEGER NOT NULL, state TEXT NOT NULL, why TEXT, next_at INTEGER, last_at INTEGER, ends_at INTEGER, created INTEGER NOT NULL, base_version TEXT, pages TEXT);
CREATE TABLE IF NOT EXISTS changes(
  id TEXT PRIMARY KEY, watch_id TEXT, page_id TEXT, at INTEGER NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL, before_id TEXT, after_id TEXT, seen INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS changes_at ON changes(at DESC);
CREATE TABLE IF NOT EXISTS notices(id TEXT PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, link TEXT, seen INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS notices_at ON notices(at DESC);
CREATE TABLE IF NOT EXISTS hooks(id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT, url TEXT NOT NULL, secret TEXT NOT NULL, events TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS deliveries(id TEXT PRIMARY KEY, hook_id TEXT NOT NULL REFERENCES hooks(id) ON DELETE CASCADE, event TEXT NOT NULL, body TEXT NOT NULL, state TEXT NOT NULL, status INTEGER, tries INTEGER DEFAULT 0, next_at INTEGER, at INTEGER NOT NULL, error TEXT);
CREATE TABLE IF NOT EXISTS collections(id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, created INTEGER NOT NULL, refresh INTEGER DEFAULT 0, refreshed INTEGER);
CREATE TABLE IF NOT EXISTS collection_items(collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE, page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE, added INTEGER NOT NULL, PRIMARY KEY(collection_id, page_id));
CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts5(text, heading, page_id UNINDEXED, place UNINDEXED, tokenize='porter unicode61');
CREATE TABLE IF NOT EXISTS templates(id TEXT PRIMARY KEY, name TEXT NOT NULL, host TEXT, fields TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS recipes(id TEXT PRIMARY KEY, name TEXT NOT NULL, host TEXT, steps TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS workflows(id TEXT PRIMARY KEY, name TEXT NOT NULL, body TEXT NOT NULL, state TEXT NOT NULL, version INTEGER NOT NULL, created INTEGER NOT NULL, next_at INTEGER, last_at INTEGER);
CREATE TABLE IF NOT EXISTS workflow_versions(workflow_id TEXT NOT NULL REFERENCES workflows(id) ON DELETE CASCADE, version INTEGER NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(workflow_id, version));
CREATE TABLE IF NOT EXISTS keys(id TEXT PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, start TEXT NOT NULL, can TEXT NOT NULL, sites TEXT, month_limit INTEGER, state TEXT NOT NULL, created INTEGER NOT NULL, last_used INTEGER);
CREATE TABLE IF NOT EXISTS providers(id TEXT PRIMARY KEY, kind TEXT NOT NULL, brand TEXT NOT NULL, name TEXT NOT NULL, url TEXT, model TEXT, secret TEXT, state TEXT NOT NULL, month_limit INTEGER, rank INTEGER DEFAULT 0, created INTEGER NOT NULL, last_ok INTEGER, last_error TEXT, calls INTEGER DEFAULT 0, tokens INTEGER DEFAULT 0, ms INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS kits(id TEXT PRIMARY KEY, host TEXT NOT NULL UNIQUE, url TEXT NOT NULL, name TEXT, brand TEXT NOT NULL, design TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS searches(id TEXT PRIMARY KEY, query TEXT NOT NULL, filters TEXT NOT NULL, results TEXT NOT NULL, provider TEXT, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS answers(id TEXT PRIMARY KEY, question TEXT NOT NULL, mode TEXT NOT NULL, collection_id TEXT, state TEXT NOT NULL, why TEXT, steps TEXT NOT NULL, body TEXT, sources TEXT NOT NULL, credits INTEGER DEFAULT 0, at INTEGER NOT NULL, parent TEXT, max_pages INTEGER);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, who TEXT, what TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS site_habits(host TEXT PRIMARY KEY, browser INTEGER DEFAULT 0, plain_ok INTEGER DEFAULT 0, plain_thin INTEGER DEFAULT 0, ms INTEGER DEFAULT 0, at INTEGER);
CREATE TABLE IF NOT EXISTS idempotency(key TEXT PRIMARY KEY, at INTEGER NOT NULL, answer TEXT NOT NULL);
`);

const cache = new Map<string, StatementSync>();
const stmt = (sql: string) => {
  let s = cache.get(sql);
  if (!s) {
    s = db.prepare(sql);
    cache.set(sql, s);
  }
  return s;
};
const clean = (a: unknown[]) => a.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v)) as SQLInputValue[];

export type Row = Record<string, any>;
export const all = <T = Row>(sql: string, ...a: unknown[]) => stmt(sql).all(...clean(a)) as T[];
export const one = <T = Row>(sql: string, ...a: unknown[]) => stmt(sql).get(...clean(a)) as T | undefined;
export const run = (sql: string, ...a: unknown[]) => stmt(sql).run(...clean(a));
export const insert = (table: string, row: Row) => {
  const k = Object.keys(row);
  return run(`INSERT INTO ${table}(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`, ...k.map((x) => row[x]));
};
export const patch = (table: string, id: string, row: Row) => {
  const k = Object.keys(row);
  return run(`UPDATE ${table} SET ${k.map((x) => `${x}=?`).join(',')} WHERE id=?`, ...k.map((x) => row[x]), id);
};
export const tx = <T>(fn: () => T): T => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
};
export const newId = (p: string) => `${p}_${randomBytes(9).toString('base64url').replace(/[-_]/g, 'x')}`;
export const json = <T = any>(s: unknown, or: T): T => {
  try {
    return s ? JSON.parse(String(s)) : or;
  } catch {
    return or;
  }
};

export const DEFAULTS = {
  limitOn: false,
  limit: 1000,
  monthly: 0 /* 0 = the number in config */,
  savedCopyMinutes: 60,
  keepDays: 0,
  keepNothing: false,
  followRobots: true,
  language: '',
  theme: 'system',
  paused: false,
  visitors: false,
  welcomed: false,
};
export type Settings = typeof DEFAULTS;
export const settings = (): Settings => {
  const o: any = { ...DEFAULTS };
  for (const r of all('SELECT key,value FROM settings')) if (r.key in o) o[r.key] = json(r.value, o[r.key]);
  return o;
};
export const setSetting = (key: string, value: unknown) =>
  run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, JSON.stringify(value));
export const audit = (who: string, what: string, at: number) => run('INSERT INTO audit(at,who,what) VALUES(?,?,?)', at, who, what);

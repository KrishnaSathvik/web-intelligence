// Who is asking. On your own computer nobody has to sign in, until you set a password or let others in.
import { randomBytes } from 'node:crypto';
import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { HOST, now, PUBLIC_URL } from './config.ts';
import { all, audit, insert, json, newId, one, patch, run, type Row } from './db.ts';
import { checkPassword, hashPassword, sha, token } from './secrets.ts';

export type Role = 'owner' | 'editor' | 'viewer';
export const ROLES: Record<Role, { name: string; about: string }> = {
  owner: { name: 'Owner', about: 'Everything, including limits, people and keys' },
  editor: { name: 'Can edit', about: 'Read, watch, collect and automate' },
  viewer: { name: 'Can view', about: 'Look at what’s already here' },
};
const COOKIE = 'session';
const LONG = 30 * 86_400_000;
const secure = PUBLIC_URL.startsWith('https:');
export const owner = () => {
  let o = one("SELECT * FROM users WHERE role='owner' ORDER BY created LIMIT 1");
  if (!o) {
    insert('users', { id: newId('u'), name: 'You', role: 'owner', created: now() });
    o = one("SELECT * FROM users WHERE role='owner'")!;
  }
  return o;
};
export const locked = () => !!owner().pass;
const loopback = ['127.0.0.1', '::1', 'localhost'].includes(HOST);
/** Someone listening beyond this computer has to set a password first. */
/** The first person to open the app on a server types this. It’s in .env, or in the log when .env has none. */
export const setupCode = process.env.SETUP_CODE || randomBytes(5).toString('hex');
export const needsSetup = () => !locked() && !loopback;
export const who = (c: Context): Row | null => {
  const t = getCookie(c, COOKIE);
  if (t) {
    const s = one('SELECT u.*, s.expires FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=?', sha(t));
    if (s && s.expires > Date.now()) {
      if (Date.now() - (s.last_seen ?? 0) > 60_000) patch('users', s.id, { last_seen: Date.now() });
      return s;
    }
  }
  return !locked() && loopback ? owner() : null;
};
export const startSession = (c: Context, user: string) => {
  const t = token(32);
  insert('sessions', { hash: sha(t), user_id: user, expires: Date.now() + LONG });
  setCookie(c, COOKIE, t, { httpOnly: true, sameSite: 'Strict', secure, path: '/', maxAge: LONG / 1000 });
};
export const endSession = (c: Context) => {
  const t = getCookie(c, COOKIE);
  if (t) run('DELETE FROM sessions WHERE hash=?', sha(t));
  deleteCookie(c, COOKIE, { path: '/' });
};
const tries = new Map<string, { n: number; until: number }>();
export const signIn = (c: Context, email: string, pass: string): Row | string => {
  const k = email.trim().toLowerCase();
  const t = tries.get(k);
  if (t && t.n >= 5 && t.until > Date.now()) return 'Too many tries. Wait a minute and try again.';
  const u = one('SELECT * FROM users WHERE lower(email)=? AND pass IS NOT NULL', k);
  if (!u || !checkPassword(pass, u.pass)) {
    tries.set(k, { n: (t && t.until > Date.now() ? t.n : 0) + 1, until: Date.now() + 60_000 });
    if (tries.size > 5000) tries.clear();
    return 'That email and password don’t match.';
  }
  tries.delete(k);
  startSession(c, u.id);
  return u;
};
export const setPassword = (c: Context, user: Row, o: { name?: string; email: string; pass: string; old?: string }): string | null => {
  if (user.pass && (!o.old || !checkPassword(o.old, user.pass))) return 'Your current password isn’t right.';
  if (o.pass.length < 10) return 'Use at least 10 characters.';
  if (!/^\S+@\S+\.\S+$/.test(o.email)) return 'That doesn’t look like an email address.';
  if (one('SELECT 1 x FROM users WHERE lower(email)=lower(?) AND id!=?', o.email, user.id)) return 'Someone else here uses that email.';
  patch('users', user.id, { name: o.name?.trim() || user.name, email: o.email.trim(), pass: hashPassword(o.pass) });
  run('DELETE FROM sessions WHERE user_id=?', user.id);
  startSession(c, user.id);
  audit(o.name || user.name, 'Set a password', now());
  return null;
};
export const invite = (role: Role, note: string) => {
  const t = token(24);
  const id = newId('i');
  insert('invites', { hash: sha(t), id, role, note, created: now(), expires: Date.now() + 7 * 86_400_000 });
  return { id, link: `${PUBLIC_URL}/join/${t}` };
};
export const inviteFor = (t: string) => {
  const i = one('SELECT * FROM invites WHERE hash=?', sha(t));
  return i && i.expires > Date.now() ? i : null;
};
export const join = (c: Context, t: string, o: { name: string; email: string; pass: string }): string | null => {
  const i = inviteFor(t);
  if (!i) return 'This invite has already been used or has run out.';
  if (!o.name.trim()) return 'Add your name.';
  if (o.pass.length < 10) return 'Use at least 10 characters.';
  if (!/^\S+@\S+\.\S+$/.test(o.email)) return 'That doesn’t look like an email address.';
  if (one('SELECT 1 x FROM users WHERE lower(email)=lower(?)', o.email)) return 'Someone here already uses that email.';
  const id = newId('u');
  insert('users', {
    id,
    name: o.name.trim(),
    email: o.email.trim(),
    pass: hashPassword(o.pass),
    role: i.role,
    created: now(),
    last_seen: Date.now(),
  });
  run('DELETE FROM invites WHERE id=?', i.id);
  startSession(c, id);
  audit(o.name, 'Joined', now());
  return null;
};
export const people = () => ({
  people: all('SELECT id,name,email,role,created,last_seen FROM users ORDER BY created'),
  invites: all('SELECT id,role,note,created,expires FROM invites WHERE expires>? ORDER BY created DESC', Date.now()),
});

export const CAN: Record<string, { name: string; about: string }> = {
  read: { name: 'Read pages', about: 'Single pages, many links, whole sites, files and brands' },
  search: { name: 'Search', about: 'The web and what you’ve saved' },
  answer: { name: 'Answer questions', about: 'Uses your AI model' },
  watch: { name: 'Watch pages', about: 'Start and stop watching' },
  save: { name: 'Change collections', about: 'Make them and add pages' },
};
export const makeKey = (o: { name: string; can: string[]; sites: string[]; limit?: number | null }) => {
  const raw = `wk_${token(30)}`;
  const id = newId('k');
  insert('keys', {
    id,
    name: o.name.trim() || 'My key',
    hash: sha(raw),
    start: raw.slice(0, 8),
    can: JSON.stringify(o.can.filter((x) => CAN[x])),
    sites: JSON.stringify(o.sites),
    month_limit: o.limit || null,
    state: 'on',
    created: now(),
  });
  return { id, key: raw };
};
export const keyFrom = (h?: string | null) => {
  const m = /^Bearer\s+(\S+)$/i.exec(h ?? '');
  if (!m) return null;
  const k = one("SELECT * FROM keys WHERE hash=? AND state='on'", sha(m[1]));
  if (!k) return null;
  if (now() - (k.last_used ?? 0) > 30_000) patch('keys', k.id, { last_used: now() });
  return {
    id: k.id as string,
    name: k.name as string,
    month_limit: k.month_limit as number | null,
    can: json<string[]>(k.can, []),
    sites: json<string[]>(k.sites, []),
  };
};
/** Stops other websites from talking to this app through your browser. */
export const fromHere = (c: Context) => {
  const host = (c.req.header('host') ?? '').toLowerCase();
  const name = host.replace(/:\d+$/, '');
  const mine = new URL(PUBLIC_URL).host;
  if (host !== mine && !['localhost', '127.0.0.1', '[::1]'].includes(name)) return false;
  const o = c.req.header('origin');
  if (c.req.method === 'GET' || !o) return c.req.header('sec-fetch-site') !== 'cross-site' || c.req.method === 'GET';
  try {
    return new URL(o).host === host;
  } catch {
    return false;
  }
};

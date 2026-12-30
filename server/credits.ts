// Counts credits and holds the line: nothing runs past a limit someone set.
import { CREDITS, now } from './config.ts';
import { all, insert, one, settings } from './db.ts';
import { Stop } from './engine/stop.ts';
import { notify } from './notify.ts';

export const monthStart = (t = now()) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
};
export const monthEnd = (t = now()) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
};
export const dayStart = (t = now()) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
let held = 0;
export const usedThisMonth = (key?: string) =>
  Number(
    one(
      `SELECT COALESCE(SUM(credits),0) n FROM usage WHERE at>=?${key ? ' AND key_id=?' : ''}`,
      ...(key ? [monthStart(), key] : [monthStart()]),
    )!.n,
  );
export const budget = () => {
  const s = settings();
  const used = usedThisMonth();
  const monthly = s.monthly || CREDITS.monthly;
  const cap = s.limitOn ? Math.min(s.limit, monthly) : monthly;
  return { used, monthly, limitOn: s.limitOn, limit: s.limit, cap, left: Math.max(0, cap - used), resets: monthEnd() };
};
/** Asks for credits before work starts, so ten things at once can't slip past the limit together. */
export const hold = (n: number, key?: { id: string; month_limit?: number | null } | null): (() => void) => {
  if (n <= 0) return () => {};
  const b = budget();
  if (b.used + held + n > b.cap) throw new Stop('over_limit');
  if (key?.month_limit && usedThisMonth(key.id) + n > key.month_limit)
    throw new Stop('over_limit', { detail: 'This key has used its own monthly limit' });
  held += n;
  let open = true;
  return () => {
    if (open) {
      held -= n;
      open = false;
    }
  };
};
export type Use = {
  kind: 'page' | 'site' | 'watch' | 'search' | 'answer' | 'file';
  name: string;
  what: string;
  credits: number;
  page_id?: string;
  job_id?: string;
  key_id?: string;
  host?: string;
  ms?: number;
  how?: string;
  ok?: boolean;
  saved?: number;
};
export const spend = (u: Use) => {
  const before = budget();
  insert('usage', { ...u, at: now(), ok: u.ok ?? true, saved: u.saved ?? 0 });
  if (!u.credits) return;
  const after = before.used + u.credits;
  const warn = Math.floor(before.cap * 0.8);
  if (before.used < warn && after >= warn && after < before.cap)
    notify({
      kind: 'limit',
      title: `You’ve used ${after.toLocaleString('en-US')} of ${before.cap.toLocaleString('en-US')} credits this month`,
      body: 'Everything pauses when you reach the limit.',
      link: '/spending',
    });
  if (before.used < before.cap && after >= before.cap)
    notify({
      kind: 'limit',
      title: 'You’ve reached your credit limit',
      body: 'Everything that uses credits is paused until you raise it or the month starts over.',
      link: '/spending',
    });
};
export const spending = (t = now()) => {
  const from = monthStart(t),
    b = budget();
  const days = all('SELECT at, credits FROM usage WHERE at>=? AND credits>0', from);
  const n = new Date(monthEnd(t) - 1).getDate();
  const per = Array.from({ length: n }, () => 0);
  for (const d of days) per[new Date(d.at).getDate() - 1] += d.credits;
  const kinds = all(
    'SELECT kind, SUM(credits) credits, COUNT(*) n, COUNT(DISTINCT page_id) pages FROM usage WHERE at>=? AND ok=1 AND saved=0 GROUP BY kind ORDER BY credits DESC',
    from,
  );
  const s = one('SELECT COUNT(*) n, SUM(saved) saved, SUM(ok=0) failed FROM usage WHERE at>=?', from)!;
  const saved = one('SELECT COUNT(*) n FROM usage WHERE at>=? AND saved>0', from)!.n;
  const today = new Date(t).getDate();
  const pace = today > 2 ? Math.round((b.used / today) * n) : null;
  return {
    ...b,
    month: from,
    days: per,
    today,
    kinds,
    requests: s.n,
    savedCredits: s.saved ?? 0,
    savedCount: saved,
    failed: s.failed ?? 0,
    pace,
  };
};

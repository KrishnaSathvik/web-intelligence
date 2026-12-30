// Small helpers every screen uses: asking the server, moving between screens, and writing times and numbers the way people do.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

export type Problem = { reason: string; title: string; body: string; detail?: string; page?: string };
export class Trouble extends Error {
  problem: Problem;
  status: number;
  constructor(p: Problem, status: number) {
    super(p.title);
    this.problem = p;
    this.status = status;
  }
}
export const api = async <T = any>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> => {
  let r: Response;
  try {
    r = await fetch(`/api${path}`, {
      method,
      signal,
      headers: body !== undefined && !(body instanceof FormData) ? { 'content-type': 'application/json' } : undefined,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    throw new Trouble(
      { reason: 'offline', title: 'We lost the connection', body: 'Check that the app is still running, then try again.' },
      0,
    );
  }
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && !['/sign-in', '/me', '/try'].includes(path)) window.dispatchEvent(new Event('signed-out'));
    throw new Trouble(j?.error ?? { reason: 'unknown', title: 'Something went wrong', body: 'Try again in a moment.' }, r.status);
  }
  return j;
};
export const get = <T = any>(p: string) => api<T>('GET', p);
export const post = <T = any>(p: string, b: unknown = {}, signal?: AbortSignal) => api<T>('POST', p, b, signal);
export const troubleOf = (e: any): Problem =>
  e instanceof Trouble ? e.problem : { reason: 'unknown', title: 'Something went wrong', body: 'Try again in a moment.' };

/** Loads something, keeps showing the old answer while it asks again, and can keep asking while work is under way. */
export const useData = <T = any>(path: string | null, poll?: (d: T) => number | false) => {
  const [data, set] = useState<T | null>(null);
  const [problem, fail] = useState<Problem | null>(null);
  const [loading, busy] = useState(!!path);
  const now = useRef(path);
  const pollRef = useRef(poll);
  pollRef.current = poll;
  const load = useCallback(async () => {
    if (!path) return null;
    try {
      const d = await get<T>(path);
      if (now.current !== path) return null;
      set(d);
      fail(null);
      return d;
    } catch (e) {
      if (now.current === path) fail(troubleOf(e));
      return null;
    } finally {
      if (now.current === path) busy(false);
    }
  }, [path]);
  useEffect(() => {
    now.current = path;
    set(null);
    fail(null);
    busy(!!path);
    let t = 0,
      stop = false;
    const go = async () => {
      const d = await load();
      const ms = d && !stop && pollRef.current ? pollRef.current(d) : false;
      if (ms && !stop) t = window.setTimeout(go, ms);
    };
    void go();
    const again = () => {
      clearTimeout(t);
      void go();
    };
    window.addEventListener('changed', again);
    return () => {
      stop = true;
      now.current = null;
      clearTimeout(t);
      window.removeEventListener('changed', again);
    };
  }, [path, load]);
  return { data, problem, loading, reload: load, set };
};
/** Tells every open part of the screen that something changed. */
export const changed = () => window.dispatchEvent(new Event('changed'));

// ---- moving between screens
const listen = (f: () => void) => {
  window.addEventListener('popstate', f);
  return () => window.removeEventListener('popstate', f);
};
export const usePath = () => useSyncExternalStore(listen, () => location.pathname + location.search);
export const go = (to: string, o: { replace?: boolean } = {}) => {
  if (to === location.pathname + location.search) return;
  history[o.replace ? 'replaceState' : 'pushState'](null, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
  if (!o.replace) document.documentElement.scrollTo?.({ top: 0, behavior: 'instant' });
};
/** What someone read or asked a moment ago, so its screen can show it arriving. Once. */
export const fresh = { id: '' };
export const calm = () => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const phone = () => typeof window !== 'undefined' && window.innerWidth <= 760;
export const useQuery = () => {
  usePath();
  return new URLSearchParams(location.search);
};
export const setQuery = (o: Record<string, string | null>) => {
  const q = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(o))
    if (v) q.set(k, v);
    else q.delete(k);
  const s = q.toString();
  go(location.pathname + (s ? `?${s}` : ''), { replace: true });
};

// ---- words
export const num = (n: number) => (n ?? 0).toLocaleString('en-US');
export const many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`;
const day = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
export const clock = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const date = (t: number, year = new Date(t).getFullYear() !== new Date().getFullYear()) =>
  new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
/** The same time, but inside a sentence: “read on Monday”, “read yesterday”. */
export const mid = (t: string) =>
  /^(Today|Yesterday|Tomorrow|Just|Never)/.test(t) ? t[0].toLowerCase() + t.slice(1) : /^[A-Z]/.test(t) ? `on ${t}` : t;
export const ago = (t: number | null | undefined): string => {
  if (!t) return 'Never';
  const s = (Date.now() - t) / 1000;
  if (s < 0) return soon(t);
  if (s < 50) return 'Just now';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  const d = Math.round((day(Date.now()) - day(t)) / 86_400_000);
  if (d === 0) return many(Math.round(s / 3600), 'hour') + ' ago';
  if (d === 1) return 'Yesterday';
  if (d < 7) return new Date(t).toLocaleDateString('en-US', { weekday: 'long' });
  return date(t);
};
export const when = (t: number): string => {
  const d = Math.round((day(Date.now()) - day(t)) / 86_400_000);
  return `${d === 0 ? 'Today' : d === 1 ? 'Yesterday' : date(t)}, ${clock(t)}`;
};
export const soon = (t: number | null | undefined): string => {
  if (!t) return '';
  const s = (t - Date.now()) / 1000;
  if (s <= 30) return 'Any moment now';
  if (s < 3600) return `In ${Math.round(s / 60)} min`;
  const d = Math.round((day(t) - day(Date.now())) / 86_400_000);
  return d === 0 ? `Today at ${clock(t)}` : d === 1 ? `Tomorrow at ${clock(t)}` : `${date(t)}, ${clock(t)}`;
};
export const size = (b: number) =>
  b < 1000
    ? `${b} B`
    : b < 1e6
      ? `${Math.round(b / 1000)} KB`
      : b < 1e9
        ? `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`
        : `${(b / 1e9).toFixed(1)} GB`;
export const took = (ms: number) =>
  ms < 1000 ? 'under a second' : ms < 60_000 ? `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} seconds` : `${Math.round(ms / 60_000)} min`;
export const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
};
export const pathOf = (u: string) => {
  try {
    const x = new URL(u);
    const p = decodeURI(x.pathname) + x.search;
    return p === '/' ? '' : p;
  } catch {
    return '';
  }
};
export const picture = (u?: string | null) =>
  !u ? '' : u.startsWith('data:') || u.startsWith('/') ? u : `/api/img?u=${encodeURIComponent(u)}`;
export const copyText = async (t: string) => {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const a = document.createElement('textarea');
    a.value = t;
    a.style.position = 'fixed';
    document.body.append(a);
    a.select();
    const ok = document.execCommand?.('copy');
    a.remove();
    return !!ok;
  }
};
/** True for text someone probably meant as a web address. */
export const looksLikeLink = (s: string) => /^(https?:\/\/)?[\w-]+(\.[\w-]+)+([/:?#]\S*)?$/i.test(s.trim());
export const money = (n: number, currency = 'USD') => {
  try {
    return n.toLocaleString('en-US', { style: 'currency', currency, minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  } catch {
    return `${n} ${currency}`;
  }
};
/** The one figure an answer hangs on, when it plainly has one. Two prices in the same sentence is a comparison, not a headline. */
export const bigOf = (t: string): { n: string; unit: string } | null => {
  const s = /^.*?[.!?](?=\s|$)/s.exec(t.trim())?.[0] ?? t.trim();
  const yes = /^(Yes|No)\b/.exec(s);
  if (yes) return { n: yes[1], unit: '' };
  const l = [...s.matchAll(/(?:[$€£¥]\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?(?:%|kr|EUR|USD|GBP)(?!\w))/g)];
  if (new Set(l.map((x) => x[0])).size !== 1) return null;
  const unit = /^\s?(?:(a|per|an|each)\s(month|year|person|week|day|night|hour|seat|user)|\/(month|mo|year|yr))/.exec(
    s.slice(l[0].index! + l[0][0].length),
  );
  return {
    n: l[0][0].replace(/\s/g, ''),
    unit: unit
      ? unit[2]
        ? `${unit[1]} ${unit[2]}`
        : `a ${unit[3].replace('mo', 'month').replace('monthnth', 'month').replace('yr', 'year')}`
      : '',
  };
};
/** Reads “$1,950 a month” as 1950. Anything that isn’t mostly a number is null. */
export const amountOf = (t: string) => {
  const m = /^[^\d-]{0,4}(\d[\d,]*(?:\.\d+)?)/.exec(String(t ?? '').trim());
  return m && /[$€£¥]|^\d/.test(t.trim()) ? Number(m[1].replace(/,/g, '')) : null;
};

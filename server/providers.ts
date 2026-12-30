// The services people connect with their own keys: AI models and web search.
import { now } from './config.ts';
import { all, insert, newId, one, patch, run } from './db.ts';
import { AI_BRANDS, listModels, testModel, type AiProvider, type Used } from './engine/ai.ts';
import { runSearch, SEARCH_BRANDS, type Filters, type Hit, type SearchProvider } from './engine/search.ts';
import { asStop, Stop } from './engine/stop.ts';
import { notify } from './notify.ts';
import { seal, unseal } from './secrets.ts';

const open = (r: any) => ({
  id: r.id,
  brand: r.brand,
  name: r.name,
  url: r.url || undefined,
  model: r.model ?? '',
  secret: r.secret ? unseal(r.secret) : undefined,
});
export const list = () =>
  all(
    'SELECT id,kind,brand,name,url,model,state,month_limit,rank,created,last_ok,last_error,calls,tokens,ms FROM providers ORDER BY kind, rank, created',
  ).map((r) => ({
    ...r,
    brandName: (r.kind === 'ai' ? AI_BRANDS : SEARCH_BRANDS)[r.brand]?.name ?? r.brand,
    speed: r.calls ? Math.round(r.ms / r.calls) : null,
  }));
export const add = (o: { kind: 'ai' | 'search'; brand: string; secret?: string; url?: string; model?: string }) => {
  const b = (o.kind === 'ai' ? AI_BRANDS : SEARCH_BRANDS)[o.brand];
  const id = newId('s');
  insert('providers', {
    id,
    kind: o.kind,
    brand: o.brand,
    name: b.name,
    url: o.url || null,
    model: o.model || null,
    secret: o.secret ? seal(o.secret) : null,
    state: 'on',
    rank: (one('SELECT MAX(rank) m FROM providers WHERE kind=?', o.kind)?.m ?? -1) + 1,
    created: now(),
  });
  return id;
};
export const models = (o: { brand: string; secret?: string; url?: string; id?: string }) => {
  const saved = o.id ? one('SELECT * FROM providers WHERE id=?', o.id) : undefined;
  return listModels(saved ? (open(saved) as AiProvider) : { id: '', brand: o.brand, name: '', url: o.url, model: '', secret: o.secret });
};
const ok = (id: string, used: { tokens?: number; ms: number }) =>
  run(
    'UPDATE providers SET last_ok=?, last_error=NULL, state=?, calls=calls+1, tokens=tokens+?, ms=ms+? WHERE id=?',
    now(),
    'on',
    used.tokens ?? 0,
    used.ms,
    id,
  );
const bad = (r: any, why: string) => {
  if (r.state === 'on') notify({ kind: 'service', title: `${r.name} stopped working`, body: why, link: '/settings/services' });
  patch('providers', r.id, { last_error: why, state: 'trouble' });
};
/** Tries each connected service in the order the person set, and moves to the next when one fails. */
const through = async <T>(
  kind: 'ai' | 'search',
  none: 'needs_ai' | 'needs_search',
  use: (r: any) => Promise<{ value: T; tokens?: number }>,
): Promise<{ value: T; by: string }> => {
  const l = all("SELECT * FROM providers WHERE kind=? AND state!='off' ORDER BY rank, created", kind);
  if (!l.length) throw new Stop(none);
  let last: Stop | null = null;
  for (const r of l) {
    const t = performance.now();
    try {
      const x = await use(open(r));
      ok(r.id, { tokens: x.tokens, ms: Math.round(performance.now() - t) });
      return { value: x.value, by: r.name };
    } catch (e) {
      last = asStop(e);
      bad(r, last.detail ?? last.message);
    }
  }
  throw last!;
};
export const hasAi = () => !!one("SELECT 1 x FROM providers WHERE kind='ai' AND state!='off'");
export const hasSearch = () => !!one("SELECT 1 x FROM providers WHERE kind='search' AND state!='off'");
/** Which search service is asked first. Not all of them can look in one country. */
export const searchBrand = () =>
  one("SELECT brand FROM providers WHERE kind='search' AND state!='off' ORDER BY rank, created")?.brand as string | undefined;
export const withAi = <T>(f: (p: AiProvider) => Promise<{ value: T; used: Used }>) =>
  through<T>('ai', 'needs_ai', async (r) => {
    const x = await f(r);
    return { value: x.value, tokens: x.used.in + x.used.out };
  });
export const search = async (q: string, f: Filters): Promise<{ value: Hit[]; by: string }> => {
  if (f.source && f.source !== 'web') {
    const value = await runSearch(q, f, null);
    return { value, by: value[0]?.source ?? '' };
  }
  return through<Hit[]>('search', 'needs_search', async (r) => ({ value: await runSearch(q, f, r as SearchProvider) }));
};
export const test = async (id: string): Promise<{ ok: boolean; why?: string }> => {
  const r = one('SELECT * FROM providers WHERE id=?', id);
  if (!r) return { ok: false, why: 'It’s not here any more' };
  const t = performance.now();
  try {
    if (r.kind === 'ai') await testModel(open(r) as AiProvider);
    else await runSearch('weather', { count: 3 }, open(r) as SearchProvider);
    ok(id, { ms: Math.round(performance.now() - t) });
    return { ok: true };
  } catch (e) {
    const x = asStop(e);
    patch('providers', id, { last_error: x.detail ?? x.message, state: 'trouble' });
    return { ok: false, why: x.detail ?? x.message };
  }
};

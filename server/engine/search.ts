// Searching. Three free public sources work right away. Whole-web search uses a service the person connects.
import { fetchUrl } from './net.ts';
import { Stop } from './stop.ts';
import { squash } from './dom.ts';
import { tidyUrl } from './site.ts';

export type Filters = {
  source?: string;
  when?: '' | 'day' | 'week' | 'month' | 'year';
  country?: string;
  language?: string;
  only?: string[];
  never?: string[];
  count?: number;
};
export type Hit = { url: string; title: string; text: string; host: string; date?: string; source: string; also?: string[] };
export type SearchProvider = { id: string; brand: string; url?: string; secret?: string; name: string };
export const FREE: Record<string, { name: string; about: string }> = {
  wikipedia: { name: 'Wikipedia', about: 'Facts and background' },
  papers: { name: 'Research papers', about: 'Published studies, from Crossref' },
  tech: { name: 'Tech news', about: 'Stories shared on Hacker News' },
};
export const SEARCH_BRANDS: Record<string, { name: string; about: string; needs: ('secret' | 'url')[]; get?: string }> = {
  brave: { name: 'Brave Search', about: 'Its own index of the web', needs: ['secret'] },
  tavily: { name: 'Tavily', about: 'Search made for AI tools', needs: ['secret'] },
  searxng: { name: 'SearXNG', about: 'Search you run yourself', needs: ['url'] },
};
const clean = (s: any) =>
  squash(
    String(s ?? '')
      .replace(/<[^>]+>/g, '')
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;|&apos;/g, '’')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' '),
  );
const days = { day: 1, week: 7, month: 31, year: 365 } as const;
const since = (w: Filters['when']) => (w ? new Date(Date.now() - days[w] * 86_400_000) : null);
const getJson = async (u: string) => {
  const r = await fetchUrl(u, { accept: 'application/json', timeout: 15_000 });
  if (r.status === 429) throw new Stop('too_many');
  if (r.status >= 400) throw new Stop('provider', { detail: `It answered with ${r.status}` });
  try {
    return JSON.parse(r.body.toString('utf8'));
  } catch {
    throw new Stop('provider', { detail: 'Its answer couldn’t be read' });
  }
};
const call = async (u: string, o: RequestInit) => {
  let r: Response;
  try {
    r = await fetch(u, { ...o, signal: AbortSignal.timeout(20_000), redirect: 'error' });
  } catch (e) {
    throw new Stop('provider', { detail: e.name === 'TimeoutError' ? 'It took too long' : 'We couldn’t reach it' });
  }
  if (r.status === 401 || r.status === 403) throw new Stop('provider', { detail: 'It didn’t accept the key' });
  if (r.status === 429) throw new Stop('provider', { detail: 'You’ve used up its limit for now' });
  if (!r.ok) throw new Stop('provider', { detail: `It answered with ${r.status}` });
  try {
    return (await r.json()) as any;
  } catch {
    throw new Stop('provider', { detail: 'Its answer couldn’t be read' });
  }
};
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

export const runSearch = async (q: string, f: Filters, p: SearchProvider | null): Promise<Hit[]> => {
  const n = Math.min(Math.max(f.count ?? 20, 1), 40);
  let hits: Hit[] = [];
  const src = p ? p.name : (FREE[f.source ?? '']?.name ?? '');
  if (!p) {
    if (f.source === 'wikipedia') {
      const l = /^[a-z]{2,3}$/.test(f.language ?? '') ? f.language : 'en';
      const r = await getJson(`https://${l}.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(q)}&limit=${n}`);
      hits = (r.pages ?? []).map((x: any) => ({
        url: `https://${l}.wikipedia.org/wiki/${encodeURIComponent(x.key)}`,
        title: clean(x.title),
        text: [clean(x.description), clean(x.excerpt)].filter(Boolean).join('. '),
        source: src,
      }));
    } else if (f.source === 'papers') {
      const d = since(f.when);
      const r = await getJson(
        `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=${n}&select=DOI,title,abstract,author,published,container-title,URL${d ? `&filter=from-pub-date:${d.toISOString().slice(0, 10)}` : ''}`,
      );
      hits = (r.message?.items ?? []).map((x: any) => ({
        url: x.URL ?? `https://doi.org/${x.DOI}`,
        title: clean(x.title?.[0]) || x.DOI,
        text: [
          (x.author ?? [])
            .slice(0, 3)
            .map((a: any) => clean(a.family ?? a.name))
            .filter(Boolean)
            .join(', '),
          clean(x['container-title']?.[0]),
          clean(x.abstract).slice(0, 320),
        ]
          .filter(Boolean)
          .join('. '),
        date: x.published?.['date-parts']?.[0]?.join('-'),
        source: src,
      }));
    } else if (f.source === 'tech') {
      const d = since(f.when);
      const r = await getJson(
        `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=${n}${d ? `&numericFilters=created_at_i>${Math.floor(+d / 1000)}` : ''}`,
      );
      hits = (r.hits ?? []).map((x: any) => ({
        url: x.url || `https://news.ycombinator.com/item?id=${x.objectID}`,
        title: clean(x.title),
        text: `${x.points ?? 0} points, ${x.num_comments ?? 0} comments`,
        date: x.created_at?.slice(0, 10),
        source: src,
      }));
    } else throw new Stop('needs_search');
  } else {
    const only = (f.only ?? []).filter(Boolean),
      never = (f.never ?? []).filter(Boolean);
    const ops = [only.length ? `(${only.map((s) => `site:${s}`).join(' OR ')})` : '', ...never.map((s) => `-site:${s}`)]
      .filter(Boolean)
      .join(' ');
    if (p.brand === 'brave') {
      const u = new URL('https://api.search.brave.com/res/v1/web/search');
      u.searchParams.set('q', `${q} ${ops}`.trim());
      u.searchParams.set('count', String(Math.min(n, 20)));
      if (f.country) u.searchParams.set('country', f.country.toUpperCase());
      if (f.language) u.searchParams.set('search_lang', f.language);
      if (f.when) u.searchParams.set('freshness', { day: 'pd', week: 'pw', month: 'pm', year: 'py' }[f.when]);
      const r = await call(p.url ? p.url + u.search : u.href, {
        headers: { 'x-subscription-token': p.secret ?? '', accept: 'application/json' },
      });
      hits = (r.web?.results ?? []).map((x: any) => ({
        url: x.url,
        title: clean(x.title),
        text: [clean(x.description), ...(x.extra_snippets ?? []).map(clean)].join(' ').slice(0, 600),
        date: x.page_age?.slice(0, 10),
        source: src,
      }));
    } else if (p.brand === 'tavily') {
      const r = await call(p.url || 'https://api.tavily.com/search', {
        method: 'POST',
        headers: { authorization: `Bearer ${p.secret}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          query: q,
          max_results: Math.min(n, 20),
          ...(f.when ? { time_range: f.when } : {}),
          ...(only.length ? { include_domains: only } : {}),
          ...(never.length ? { exclude_domains: never } : {}),
        }),
      });
      hits = (r.results ?? []).map((x: any) => ({
        url: x.url,
        title: clean(x.title),
        text: clean(x.content).slice(0, 600),
        date: x.published_date?.slice(0, 10),
        source: src,
      }));
    } else if (p.brand === 'searxng') {
      const u = new URL('search', p.url!.endsWith('/') ? p.url : `${p.url}/`);
      u.searchParams.set('q', `${q} ${ops}`.trim());
      u.searchParams.set('format', 'json');
      if (f.language) u.searchParams.set('language', f.language);
      if (f.when) u.searchParams.set('time_range', f.when === 'week' ? 'month' : f.when);
      const r = await call(u.href, { headers: { accept: 'application/json' } });
      hits = (r.results ?? [])
        .slice(0, n)
        .map((x: any) => ({ url: x.url, title: clean(x.title), text: clean(x.content), date: x.publishedDate?.slice(0, 10), source: src }));
    } else throw new Stop('needs_search');
  }
  const out = new Map<string, Hit>();
  for (const h of hits) {
    if (!/^https?:/.test(h.url)) continue;
    const k = tidyUrl(h.url).replace(/^https?:\/\/(www\.)?/, '');
    const host = hostOf(h.url);
    if (f.only?.length && !f.only.some((s) => host === s || host.endsWith(`.${s}`))) continue;
    if (f.never?.some((s) => s && (host === s || host.endsWith(`.${s}`)))) continue;
    const o = out.get(k);
    if (o) {
      (o.also ??= []).push(h.source);
      continue;
    }
    out.set(k, { ...h, host });
  }
  return [...out.values()];
};

// Finds the pages of a website: from its own list first, then by following links.
import { XMLParser } from 'fast-xml-parser';
import { gunzipSync } from 'node:zlib';
import { getDomain } from 'tldts';
import { checkUrl, decode, fetchUrl } from './net.ts';
import { robots } from './robots.ts';
import { absolute, parse, textOf } from './dom.ts';

export type Found = { url: string; title?: string; group: string; from: 'list' | 'link' };
export type SiteMap = {
  site: string;
  host: string;
  pages: Found[];
  groups: { name: string; path: string; count: number; kind: string; sample: string[] }[];
  feeds: number;
  total: number;
  cut: boolean;
  others: string[];
};
const SKIP_EXT = /\.(jpe?g|png|gif|svg|webp|ico|css|js|mjs|woff2?|ttf|mp4|webm|mp3|zip|gz|exe|dmg|xml|json|rss|atom)$/i;
const TRACK = /^(utm_\w+|gclid|fbclid|msclkid|mc_[ce]id|ref|ref_src|igshid|_ga|_gl|yclid|spm|sessionid|sid|phpsessid|jsessionid)$/i;
/** One page, one address: drops tracking codes, page anchors and doubled slashes. */
export const tidyUrl = (raw: string): string => {
  try {
    const u = new URL(raw);
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) if (TRACK.test(k)) u.searchParams.delete(k);
    u.searchParams.sort();
    u.pathname = u.pathname.replace(/\/{2,}/g, '/').replace(/\/index\.(html?|php)$/i, '/');
    let s = u.href;
    if (s.endsWith('?')) s = s.slice(0, -1);
    if (u.pathname !== '/' && s.endsWith('/')) s = s.slice(0, -1);
    return s;
  } catch {
    return raw;
  }
};
export const sameSite = (a: string, b: string, subs = false) => {
  const x = new URL(a).hostname.replace(/^www\./, ''),
    y = new URL(b).hostname.replace(/^www\./, '');
  return x === y || (subs && (getDomain(x) ?? x) === (getDomain(y) ?? y));
};
export const kindOf = (path: string): string => {
  const p = path.toLowerCase();
  return /\/(docs?|guides?|help|manual|reference|learn|tutorials?|support|kb|faq)(\/|$)/.test(p)
    ? 'Guides and help'
    : /\/(products?|shop|store|p|item|catalog(ue)?|collections?|lamps|furniture|kitchen)(\/|$)/.test(p)
      ? 'Products'
      : /\/(blog|news|articles?|stories|posts?|press|\d{4}\/\d{1,2})(\/|$)/.test(p)
        ? 'Articles'
        : /\/(jobs?|careers?|openings|vacancies)(\/|$)/.test(p)
          ? 'Jobs'
          : /\/(pricing|plans|prices)(\/|$)/.test(p)
            ? 'Prices'
            : /\/(about|team|company|contact|legal|privacy|terms|imprint|delivery|returns)(\/|$)/.test(p)
              ? 'About and legal'
              : 'Other pages';
};
/** * stands for anything, as in /blog/* */
export const matches = (url: string, pats: string[]) =>
  pats.some((p) => {
    const t = p.trim();
    if (!t) return false;
    const u = new URL(url);
    const hay = /^https?:/.test(t) ? url : u.pathname + u.search;
    if (!t.includes('*')) return hay.toLowerCase().includes(t.toLowerCase());
    return new RegExp(`^${t.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*')}$`, 'i').test(hay);
  });

const xml = new XMLParser({
  ignoreAttributes: true,
  removeNSPrefix: true,
  isArray: (n) => n === 'url' || n === 'sitemap',
  parseTagValue: false,
  processEntities: true,
});
const readList = async (u: string, seen: Set<string>, out: Set<string>, max: number, left: { n: number }): Promise<void> => {
  if (seen.has(u) || left.n-- <= 0 || out.size >= max) return;
  seen.add(u);
  try {
    const r = await fetchUrl(u, { accept: 'application/xml,text/xml,*/*', maxBytes: 25_000_000, timeout: 15_000 });
    if (r.status >= 400) return;
    const b = r.body[0] === 0x1f && r.body[1] === 0x8b ? gunzipSync(r.body, { maxOutputLength: 60_000_000 }) : r.body;
    const t = decode(b);
    if (!/<(urlset|sitemapindex)/.test(t.slice(0, 3000))) {
      if (r.type === 'text/plain' || /\.txt$/.test(u)) for (const l of t.split('\n')) if (/^https?:/.test(l.trim())) out.add(l.trim());
      return;
    }
    const x = xml.parse(t);
    for (const p of x.urlset?.url ?? []) {
      if (out.size >= max) break;
      if (p.loc) out.add(String(p.loc).trim());
    }
    const kids = (x.sitemapindex?.sitemap ?? []).map((s: any) => String(s.loc).trim());
    for (let i = 0; i < kids.length; i += 4) await Promise.all(kids.slice(i, i + 4).map((k: string) => readList(k, seen, out, max, left)));
  } catch {
    /* one bad list doesn't stop the rest */
  }
};
export const mapSite = async (
  raw: string,
  o: {
    max?: number;
    subs?: boolean;
    follow?: boolean;
    keep?: string[];
    skip?: string[];
    word?: string;
    followRobots?: boolean;
    onProgress?: (n: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<SiteMap> => {
  const start = checkUrl(raw);
  const max = o.max ?? 5000;
  const rules = await robots(start.href);
  const list = new Set<string>();
  const seen = new Set<string>();
  const left = { n: 60 };
  for (const s of rules.sitemaps.slice(0, 20)) await readList(s, seen, list, max * 2, left);
  if (!list.size)
    for (const p of ['/sitemap.xml', '/sitemap_index.xml', '/sitemap-index.xml']) {
      if (list.size) break;
      await readList(start.origin + p, seen, list, max * 2, left);
    }
  const pages = new Map<string, Found>();
  const titles = new Map<string, string>();
  const others = new Set<string>();
  let cut = false;
  const add = (u: string, from: Found['from'], title?: string) => {
    let x: string;
    try {
      const c = checkUrl(u);
      // Old links on a secure site often still say http. It's the same page.
      if (start.protocol === 'https:' && c.protocol === 'http:' && c.host === start.host) c.protocol = 'https:';
      x = tidyUrl(c.href);
    } catch {
      return false;
    }
    if (title && title.length > 1 && title.length < 120 && !titles.has(x)) titles.set(x, title);
    const p = new URL(x).pathname;
    if (SKIP_EXT.test(p)) return false;
    if (!sameSite(x, start.href, o.subs)) {
      const h = new URL(x).hostname;
      if ((getDomain(h) ?? h) === (getDomain(start.hostname) ?? start.hostname)) others.add(h);
      return false;
    }
    if (pages.has(x)) return false;
    if (o.followRobots !== false && !rules.allowed(x)) return false;
    if (o.skip?.length && matches(x, o.skip)) return false;
    if (o.keep?.length && !matches(x, o.keep)) return false;
    if (o.word && !`${x} ${title ?? ''}`.toLowerCase().includes(o.word.toLowerCase())) return false;
    if (pages.size >= max) {
      cut = true;
      return false;
    }
    pages.set(x, { url: x, group: '', from });
    return true;
  };
  for (const u of list) add(u, 'list');
  o.onProgress?.(pages.size);
  // Follow links too: many sites have no list, and many lists are out of date.
  const queue = [tidyUrl(start.href)];
  const read = new Set<string>();
  const budget = list.size > 200 ? 3 : list.size ? 8 : 40;
  while (o.follow !== false && queue.length && read.size < budget && !o.signal?.aborted) {
    const batch = queue.splice(0, 3).filter((u) => !read.has(u));
    await Promise.all(
      batch.map(async (u) => {
        read.add(u);
        try {
          const r = await fetchUrl(u, { timeout: 12_000 });
          if (r.status >= 400 || !/html/.test(r.type)) return;
          const d = parse(decode(r.body, r.headers['content-type']));
          add(r.url, 'link');
          const t = textOf(d.querySelector('h1')) || textOf(d.querySelector('title'));
          if (t) titles.set(tidyUrl(r.url), t);
          for (const a of d.querySelectorAll('a[href]')) {
            const l = absolute(a.getAttribute('href'), r.url);
            if (!l) continue;
            const n = add(l, 'link', textOf(a));
            if (n && queue.length < 200) queue.push(tidyUrl(l));
          }
        } catch {
          /* skip */
        }
      }),
    );
    o.onProgress?.(pages.size);
    if (batch.length) await new Promise((r) => setTimeout(r, start.hostname.endsWith('.example') ? 0 : 300));
  }
  const all = [...pages.values()].map((p) => ({ ...p, title: titles.get(p.url) }));
  const g = new Map<string, Found[]>();
  for (const p of all) {
    const s = new URL(p.url).pathname.split('/').filter(Boolean);
    p.group = s.length > 1 ? `/${s[0]}` : '/';
    g.set(p.group, [...(g.get(p.group) ?? []), p]);
  }
  for (const [k, l] of g)
    if (k !== '/' && l.length === 1) {
      l[0].group = '/';
      g.set('/', [...(g.get('/') ?? []), l[0]]);
      g.delete(k);
    }
  for (const p of all)
    if (p.group === '/') {
      const s = new URL(p.url).pathname;
      if (g.has(s) && s !== '/') {
        p.group = s;
        g.set(s, [p, ...g.get(s)!]);
        g.set(
          '/',
          g.get('/')!.filter((x) => x !== p),
        );
      }
    }
  const human = (p: string) =>
    p === '/'
      ? 'Main pages'
      : decodeURIComponent(p.slice(1))
          .replace(/[-_]+/g, ' ')
          .replace(/^./, (c) => c.toUpperCase());
  return {
    site: start.origin,
    host: start.hostname.replace(/^www\./, ''),
    pages: all,
    groups: [...g]
      .filter(([, l]) => l.length)
      .map(([path, l]) => ({
        name: human(path),
        path,
        count: l.length,
        kind: path === '/' ? '' : kindOf(`${path}/`),
        sample: l.slice(0, 3).map((x) => x.url),
      }))
      .sort((a, b) => (a.path === '/' ? -1 : b.path === '/' ? 1 : b.count - a.count)),
    feeds: seen.size,
    total: all.length,
    cut,
    others: [...others].slice(0, 12),
  };
};

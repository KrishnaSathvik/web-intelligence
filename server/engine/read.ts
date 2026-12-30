// Reads one page: the plain way first, a real browser only when the page needs it.
import { Defuddle } from 'defuddle/node';
import { Readability } from '@mozilla/readability';
import TurndownService from 'turndown';
// @ts-expect-error no types are published for this plugin
import { gfm } from 'turndown-plugin-gfm';
import { LIMITS } from '../config.ts';
import { checkUrl, decode, fetchUrl, judge, type Fetched } from './net.ts';
import { isSample } from './sites.ts';
import { robots } from './robots.ts';
import { asStop, Stop } from './stop.ts';
import { absolute, idOf, inside, number, parse, pickImage, squash, textOf, type Doc } from './dom.ts';
import { readSchema, is, str } from './schema.ts';
import { findRecords } from './records.ts';
import { understand } from './details.ts';
import { buildCopy, stylesheets, type Sheet } from './copy.ts';
import { driver, type BrowserOptions, type BrowserResult } from './browser.ts';
import { FILE_TYPES, readFile } from './files.ts';
import type { Link, PageData, Picture, Table } from './types.ts';

export type ReadOptions = {
  way?: 'auto' | 'plain' | 'browser';
  followRobots?: boolean;
  language?: string;
  etag?: string;
  modified?: string;
  browser?: BrowserOptions;
  signal?: AbortSignal;
  noCopy?: boolean;
  expectBrowser?: boolean;
};
export type ReadResult = {
  data: PageData;
  copy?: string;
  html: string;
  raw?: string;
  sheets: Sheet[];
  etag?: string;
  modified?: string;
  shots?: BrowserResult['pictures'];
  unchanged?: boolean;
  file?: Buffer;
};

const td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', emDelimiter: '*' });
td.use(gfm);
td.remove(['script', 'style', 'noscript', 'iframe', 'button', 'form', 'svg' as any]);
const tidy = (m: string) =>
  m
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/^\s*\[\s*\]\([^)]*\)\s*$/gm, '')
    .trim();
/** Where a link goes, also when the address or its note has brackets of its own, as on Wikipedia. */
const TO = String.raw`\((?:[^()\s]|\([^()\s]*\))*(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)`;
const PIC = new RegExp(String.raw`!\[([^\]]*)\]${TO}`, 'g'),
  LINK = new RegExp(String.raw`\[((?:[^\[\]]|\[[^\[\]]*\])*)\]${TO}`, 'g');
/** Text without its link addresses, its note numbers and its list of notes. */
export const unlink = (m: string, pictures = '$1') =>
  m
    .replace(/^\[\^[^\]]+\]:.*(?:\n(?:[ \t]+\S.*|[ \t]*(?=\n[ \t]+\S)))*/gm, '')
    .replace(PIC, pictures)
    .replace(LINK, '$1')
    .replace(/\[\^[^\]\s]+\]/g, '');
export const plainOf = (m: string) =>
  unlink(m.replace(/```[^\n]*\n?/g, '').replace(/<\/?[a-z][^>]{0,2000}>/gi, ' '))
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\|/g, ' ')
    .replace(/^[\s:-]{3,}$/gm, '')
    .replace(/(\*\*|__|[*_`])(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** The main text of a page as Markdown. */
export const mainText = async (html: string, url: string): Promise<{ text: string; author: string; published: string; by: string }> => {
  const bodyDoc = parse(html);
  const whole = textOf(bodyDoc.querySelector('main,[role=main],article') ?? bodyDoc.body).length;
  let text = '',
    author = '',
    published = '',
    by = 'defuddle';
  // On a list of things by different people, the writer belongs to each thing. The readers would take them all out as if the page had one.
  const many = bodyDoc.querySelectorAll('.author,[itemprop=author],[rel=author]').length > 2;
  if (many) html = html.replace(/(\sclass=["'][^"']*)\bauthor\b/gi, '$1who').replace(/\s(itemprop|rel)=["']author["']/gi, '');
  try {
    const r = await Defuddle(parse(html), url, { separateMarkdown: true, useAsync: false });
    text = tidy(r.contentMarkdown ?? '');
    author = many ? '' : squash(r.author);
    published = squash(r.published);
  } catch {
    /* fall through */
  }
  // Two readers, one answer. The second opinion wins when the first kept too little, or kept mostly menus.
  const size = () => plainOf(text).length;
  const menus = (m: string) => {
    const l = [...m.matchAll(/\[([^\]]*)\]\([^)]*\)/g)].reduce((n, x) => n + x[1].length, 0);
    return l / Math.max(1, plainOf(m).length);
  };
  if (size() < Math.min(whole * 0.5, 4000) || menus(text) > 0.3) {
    try {
      const r = new Readability(parse(html) as any, { charThreshold: 120 }).parse();
      const t = tidy(td.turndown(r?.content ?? ''));
      const n = plainOf(t).length;
      if ((size() < 600 ? n > size() * 1.15 : n > size() * 2.5) || (n > 200 && menus(text) > 0.3 && menus(t) < menus(text) * 0.6)) {
        text = t;
        by = 'readability';
      }
      if (!many) author ||= squash(r?.byline);
      published ||= squash(r?.publishedTime);
    } catch {
      /* fall through */
    }
  }
  if (size() < 600 && size() < whole * 0.35) {
    const d = parse(html);
    for (const e of d.querySelectorAll(
      'nav,header:not(main header),footer,aside,form,script,style,noscript,svg,button,select,[hidden],[aria-hidden=true]',
    ))
      e.remove();
    for (const e of d.querySelectorAll('a[href],img[src]')) {
      const k = e.tagName === 'IMG' ? 'src' : 'href';
      const u = absolute(e.getAttribute(k), url);
      if (u) e.setAttribute(k, u);
    }
    const t = tidy(td.turndown((d.querySelector('main,[role=main]') ?? d.body)?.innerHTML ?? ''));
    if (plainOf(t).length > size() && !(size() > 250 && menus(t) > 0.3)) {
      text = t;
      by = 'page';
    }
  }
  return { text, author, published, by };
};

const thinReason = (d: Doc, html: string): string | null => {
  const body = d.body;
  if (!body) return 'The page came back empty';
  const words = textOf(body).length;
  const scripts =
    d.querySelectorAll('script[src],script[type=module]').length +
    (/(window\.__|createRoot|ReactDOM|document\.(getElementById|querySelector)|fetch\()/.test(html) ? 1 : 0);
  const root = body.querySelector('#root,#app,#__next,#___gatsby,#svelte,app-root,[data-reactroot]');
  if (root && textOf(root).length < 80 && scripts) return 'The page was empty until its scripts ran';
  const no = squash(d.querySelector('noscript')?.textContent);
  if (
    scripts &&
    words < 1200 &&
    /enable javascript|javascript (is )?(required|disabled)|need to enable/i.test(no + textOf(body).slice(0, 1500))
  )
    return 'The page asks for a browser that runs scripts';
  if (scripts && words < 200) return 'Almost nothing was on the page until its scripts ran';
  return null;
};

const readTables = (d: Doc): Table[] =>
  [...d.querySelectorAll('table')]
    .filter((t) => !t.querySelector('table') && !inside(t, 'nav,footer'))
    .slice(0, 40)
    .map((t) => {
      const rows = [...t.querySelectorAll('tr')]
        .map((r) => {
          const o: string[] = [];
          for (const c of r.children) {
            const n = Math.min(Number(c.getAttribute('colspan')) || 1, 20);
            o.push(textOf(c));
            for (let i = 1; i < n; i++) o.push('');
          }
          return { cells: o, head: [...r.children].length > 0 && [...r.children].every((c) => c.tagName === 'TH') };
        })
        .filter((r) => r.cells.some(Boolean));
      const h = rows[0]?.head ? rows.shift()!.cells : [];
      let p: Element | null = t.previousElementSibling;
      for (let i = 0; p && i < 4 && !/^H[1-6]$/.test(p.tagName); i++) p = p.previousElementSibling;
      return {
        title: textOf(t.querySelector('caption')) || (p && /^H[1-6]$/.test(p.tagName) ? textOf(p) : ''),
        head: h,
        rows: rows.map((r) => r.cells),
        el: idOf(t),
      };
    })
    .filter((t) => t.rows.length > 1 && Math.max(...t.rows.map((r) => r.length)) > 1);

/** Turns HTML that's already here into everything we know about the page. */
export const analyse = async (
  html: string,
  url: string,
  asked: string,
  sheets: Sheet[],
): Promise<{ data: Omit<PageData, 'how'>; doc: Doc }> => {
  const d = parse(html);
  number(d);
  const u = new URL(url);
  const baseHref = d.querySelector('base[href]')?.getAttribute('href');
  const base = absolute(baseHref, url) || url;
  const meta: Record<string, string> = {};
  for (const m of d.querySelectorAll('meta[name],meta[property],meta[itemprop]')) {
    const k = (m.getAttribute('property') ?? m.getAttribute('name') ?? m.getAttribute('itemprop'))!.toLowerCase();
    const v = squash(m.getAttribute('content'));
    if (v && !(k in meta)) meta[k] = v.slice(0, 1000);
  }
  const schema = readSchema(d, base);
  const h1 = [...d.querySelectorAll('h1')].find((h) => textOf(h) && !inside(h, 'nav')) ?? null;
  const m = await mainText(html, base);
  const plain = plainOf(m.text);
  const tables = readTables(d);
  const rec = findRecords(d, base);
  const art = schema.find((o) => is(o, 'Article', 'NewsArticle', 'BlogPosting', 'ReportageNewsArticle', 'TechArticle'));
  const person = (s: string) => (/^https?:/.test(s) ? '' : s.replace(/^by\s+/i, '').slice(0, 120));
  const author = person(str(art?.author) || meta.author || m.author || '');
  const published =
    str(art?.datePublished) ||
    meta['article:published_time'] ||
    meta.date ||
    m.published ||
    d.querySelector('article time[datetime],main time[datetime]')?.getAttribute('datetime') ||
    '';
  // Some pages say they were published decades ago and are changed every week. The later day is what a reader needs.
  const later = str(art?.dateModified) || meta['article:modified_time'] || '';
  const updated = published && later && Date.parse(later) - Date.parse(published) > 30 * 86_400_000 ? later : '';
  const words = plain ? plain.split(/\s+/).length : 0;
  const all = textOf(d.body);
  const w = understand(
    { d, url: base, schema, meta, h1 },
    {
      records: rec?.records ?? null,
      share: rec?.share ?? 0,
      tables,
      words: Math.max(1, all.split(' ').length),
      author,
      published,
      updated,
      articleWords: words,
    },
  );
  const seen = new Set<string>();
  const links: Link[] = [];
  for (const a of d.querySelectorAll('a[href]')) {
    const l = absolute(a.getAttribute('href'), base).replace(/#.*$/, '');
    if (!l || seen.has(l) || links.length >= 1500) continue;
    seen.add(l);
    const h = new URL(l).hostname.replace(/^www\./, ''),
      mine = u.hostname.replace(/^www\./, '');
    links.push({
      url: l,
      text: (
        textOf(a) || squash(a.getAttribute('aria-label') ?? a.getAttribute('title') ?? a.querySelector('img')?.getAttribute('alt'))
      ).slice(0, 200),
      inside: h === mine || h.endsWith(`.${mine}`),
      el: idOf(a),
    });
  }
  const pics = new Set<string>();
  const images: Picture[] = [];
  for (const i of d.querySelectorAll('img')) {
    const s = pickImage(i, base);
    if (!s || pics.has(s) || images.length >= 300 || Number(i.getAttribute('width') ?? 99) < 16) continue;
    pics.add(s);
    images.push({ url: s, alt: squash(i.getAttribute('alt')), el: idOf(i) });
  }
  const videos = [
    ...new Set(
      [...d.querySelectorAll('video[src],video source[src],iframe[src]')]
        .map((v) => absolute(v.getAttribute('src'), base))
        .filter((s) => s && (/\.(mp4|webm|m3u8|mov)(\?|$)/i.test(s) || /youtube|youtu\.be|vimeo|wistia|loom/.test(s))),
    ),
  ];
  const icons = [...d.querySelectorAll('link[rel~=icon],link[rel="shortcut icon"],link[rel="apple-touch-icon"]')]
    .map((l) => ({
      u: absolute(l.getAttribute('href'), base),
      s: /apple/.test(l.getAttribute('rel')!)
        ? 180
        : /svg/.test(l.getAttribute('type') ?? l.getAttribute('href') ?? '')
          ? 512
          : parseInt(l.getAttribute('sizes') ?? '16', 10) || 16,
    }))
    .filter((x) => x.u)
    .sort((a, b) => b.s - a.s);
  const title = squash(d.querySelector('title')?.textContent);
  const heading = h1 ? textOf(h1) : '';
  const site = meta['og:site_name'] || str(schema.find((o) => is(o, 'WebSite', 'Organization'))?.name) || '';
  const notes: string[] = [];
  if (schema.some((o) => String(o.isAccessibleForFree).toLowerCase() === 'false'))
    notes.push('Part of this page is only for subscribers, so some of it may be missing.');
  const short =
    heading && heading.length < 120 ? heading : (meta['og:title'] || title).split(/\s[|–—·]\s|\s-\s(?=[^-]+$)/)[0] || u.hostname;
  return {
    doc: d,
    data: {
      url,
      asked,
      host: u.hostname.replace(/^www\./, ''),
      title: short.slice(0, 200),
      heading,
      description: meta.description || meta['og:description'] || '',
      site,
      language: squash(d.documentElement?.getAttribute('lang')),
      author,
      published,
      updated: updated || undefined,
      icon: icons[0]?.u ?? '',
      image: absolute(meta['og:image'], base) || (w.kind === 'product' ? (images[0]?.url ?? '') : ''),
      ...w,
      text: m.text,
      plain,
      words,
      headings: [...d.querySelectorAll('h1,h2,h3,h4')]
        .filter((h) => textOf(h) && !inside(h, 'nav,footer'))
        .slice(0, 200)
        .map((h) => ({ level: Number(h.tagName[1]), text: textOf(h).slice(0, 200), el: idOf(h) })),
      links,
      images,
      videos,
      tables,
      meta: { ...meta, title },
      schema: schema.slice(0, 60).map(({ _els, _micro, ...o }) => o),
      canonical: absolute(d.querySelector('link[rel=canonical]')?.getAttribute('href'), base) || undefined,
      notes,
    },
  };
};

export async function readPage(raw: string, o: ReadOptions = {}): Promise<ReadResult> {
  const u = checkUrl(raw);
  const t0 = performance.now();
  const steps: PageData['how']['steps'] = [];
  const sample = isSample(u.hostname);
  let rules: PageData['how']['robots'] = 'off';
  const allowed = async (x: URL) => {
    if (o.followRobots === false) return;
    const r = await robots(x.href);
    rules = r.found ? 'followed' : rules === 'followed' ? rules : 'none';
    if (!r.allowed(x.href)) throw new Stop('robots');
  };
  let t = performance.now();
  await allowed(u);
  steps.push({ what: 'Checked the site’s rules', ms: Math.round(performance.now() - t) });
  let got: Fetched | null = null,
    html = '',
    why = 'The page was all there the first time',
    way: 'plain' | 'browser' = 'plain',
    thin: string | null = null,
    br: BrowserResult | null = null;
  const mode = o.way ?? 'auto';
  const wants = !!(o.browser?.steps?.length || o.browser?.pictures?.length || o.browser?.network);
  if (mode !== 'browser' && !(wants && mode === 'auto') && !(o.expectBrowser && (await driver.ready()))) {
    t = performance.now();
    const h: Record<string, string> = {};
    if (o.etag) h['if-none-match'] = o.etag;
    if (o.modified) h['if-modified-since'] = o.modified;
    got = await fetchUrl(u.href, {
      headers: h,
      language: o.language,
      signal: o.signal,
      onHop: (x) => (x.host !== u.host ? allowed(x) : undefined),
    });
    steps.push({ what: 'Asked for the page', ms: Math.round(performance.now() - t) });
    if (got.status === 304) return { unchanged: true, data: null as any, html: '', sheets: [] };
    if (FILE_TYPES[got.type] || (/octet-stream/.test(got.type) && /\.(pdf|docx|pptx|xlsx|csv)$/i.test(new URL(got.url).pathname))) {
      judge(got, u.href);
      t = performance.now();
      const name = decodeURIComponent(new URL(got.url).pathname.split('/').pop() || 'file');
      const f = await readFile(got.body, name, got.type);
      steps.push({ what: `Opened the ${f.file!.format} file`, ms: Math.round(performance.now() - t) });
      return {
        html: '',
        sheets: [],
        file: got.body,
        etag: got.headers.etag,
        modified: got.headers['last-modified'],
        data: {
          ...f,
          url: got.url,
          asked: u.href,
          host: new URL(got.url).hostname.replace(/^www\./, ''),
          how: {
            way: sample ? 'sample' : 'file',
            why: 'It’s a file, not a web page',
            status: got.status,
            ms: Math.round(performance.now() - t0),
            bytes: got.body.length,
            hops: got.hops,
            robots: rules,
            steps,
          },
        },
      };
    }
    if (got.type && !/html|xml|text\/plain|json/.test(got.type) && got.status < 400) throw new Stop('not_readable', { detail: got.type });
    html = decode(got.body, got.headers['content-type']);
    judge(got, u.pathname, html);
    if (/json/.test(got.type) || got.type === 'text/plain')
      html = `<!doctype html><title>${u.pathname.split('/').pop() || u.hostname}</title><main><pre>${html.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre></main>`;
    thin = thinReason(parse(html), html);
    if (thin && mode === 'auto') why = thin;
  }
  if (mode === 'browser' || (mode === 'auto' && (wants || thin || !got))) {
    if (await driver.ready()) {
      t = performance.now();
      br = await driver.run(got?.url ?? u.href, { ...o.browser, language: o.language, signal: o.signal }).catch((e) => {
        // The plain page is better than nothing when the browser itself is the problem.
        if (e.reason === 'browser_broken' && got && !wants && textOf(parse(html).body).length >= 60) return null;
        throw e;
      });
    }
    if (br) {
      way = 'browser';
      html = br.html;
      steps.push(...br.log);
      judge(
        {
          url: br.url,
          status: br.status,
          headers: br.headers,
          type: 'text/html',
          body: Buffer.alloc(0),
          ms: br.ms,
          hops: br.url !== u.href ? [u.href] : [],
        },
        u.pathname,
        html,
      );
      if (new URL(br.url).host !== u.host) await allowed(new URL(br.url));
      if (!thin)
        why = wants
          ? 'You asked for something only a browser can do'
          : mode === 'browser'
            ? 'You asked for a browser'
            : 'This site needed a browser last time';
    } else if (!(await driver.ready()) && (mode === 'browser' || wants || (thin && textOf(parse(html).body).length < 60)))
      throw new Stop('needs_browser');
  }
  const url = br?.url ?? got!.url;
  t = performance.now();
  const sheets = o.noCopy ? [] : await stylesheets(parse(html), url);
  const { data, doc } = await analyse(html, url, u.href, sheets);
  steps.push({ what: 'Found what’s on it', ms: Math.round(performance.now() - t) });
  if (thin && !br) data.notes.push('Some of this page only shows up in a browser, so parts may be missing.');
  if (data.plain.length < 20 && !data.records && !data.images.length && !data.links.length)
    throw new Stop(thin ? 'needs_browser' : 'not_readable');
  const copy = o.noCopy ? undefined : buildCopy(doc, url, sheets);
  return {
    html,
    raw: got ? decode(got.body, got.headers['content-type']) : undefined,
    sheets,
    copy,
    etag: got?.headers.etag,
    modified: got?.headers['last-modified'],
    shots: br?.pictures,
    data: {
      ...data,
      network: br?.network.length ? br.network : undefined,
      how: {
        way: sample ? 'sample' : way,
        why,
        status: br?.status ?? got?.status,
        ms: Math.round(performance.now() - t0),
        bytes: got?.body.length ?? html.length,
        hops: got?.hops ?? [],
        robots: rules,
        steps,
        thin: !!thin && !br,
        pressed: o.browser?.steps?.length ? o.browser.steps : undefined,
      },
    },
  };
}
export { asStop, LIMITS };

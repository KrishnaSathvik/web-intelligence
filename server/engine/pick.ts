// Pulls out exactly the fields someone asked for, by what the page calls them or by where they sit. No AI needed.
import type { PageData, Source } from './types.ts';
import { absolute, idOf, number, parse, pickImage, squash, textOf, type Doc, type El } from './dom.ts';
import { convertUnit, parseDate, parseNumber, parsePrice } from './values.ts';

export type Field = {
  name: string;
  type?: 'text' | 'number' | 'price' | 'date' | 'yes_no' | 'link' | 'image' | 'list' | 'size';
  where?: string;
  needed?: boolean;
};
export type Picked = {
  name: string;
  value: unknown;
  shown: string;
  source: Source;
  sure: 'yes' | 'likely' | 'unsure' | 'missing';
  problem?: string;
};
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const SAME: string[][] = [
  ['price', 'cost', 'amount', 'current price'],
  ['name', 'title', 'product', 'product name', 'headline', 'job', 'event', 'dish'],
  ['price before', 'old price', 'original price', 'was', 'list price'],
  ['in stock', 'stock', 'availability', 'available'],
  ['delivery', 'shipping', 'arrives'],
  ['rating', 'stars', 'score', 'reviews'],
  ['written by', 'author', 'by', 'writer'],
  ['published', 'date', 'posted', 'publish date', 'posted on'],
  ['size', 'dimensions', 'measurements'],
  ['made of', 'material', 'materials'],
  ['place', 'location', 'city', 'where'],
  ['product number', 'sku', 'item number', 'model'],
  ['colors', 'color', 'colours', 'colour'],
  ['phone', 'telephone', 'phone number'],
  ['address', 'street address'],
  ['company', 'employer'],
  ['pay', 'salary'],
  ['description', 'summary', 'about'],
  ['sold by', 'seller'],
  ['photo', 'image', 'picture'],
];
const same = (a: string, b: string) => {
  const x = norm(a),
    y = norm(b);
  return x === y || SAME.some((g) => g.includes(x) && g.includes(y));
};
const shape = (raw: string, f: Field): { value: unknown; problem?: string } => {
  const t = f.type ?? 'text';
  if (t === 'price') {
    const p = parsePrice(raw);
    return p ? { value: { amount: p.amount, currency: p.currency } } : { value: null, problem: 'This isn’t a price' };
  }
  if (t === 'number') {
    const m = /-?\d[\d\s.,]*/.exec(raw);
    const n = m ? parseNumber(m[0].trim().replace(/[.,]$/, '')) : NaN;
    return Number.isFinite(n) ? { value: n } : { value: null, problem: 'There’s no number here' };
  }
  if (t === 'date') {
    const d = parseDate(raw);
    return d ? { value: d } : { value: null, problem: 'We can’t tell which date this is' };
  }
  if (t === 'yes_no') {
    const no = /\b(no|not|out of|sold out|unavailable|false|none)\b/i.test(raw);
    return { value: !no && raw !== '' };
  }
  if (t === 'size') {
    const u = convertUnit(raw);
    return u ? { value: u } : { value: null, problem: 'There’s no measurement here' };
  }
  if (t === 'list')
    return {
      value: raw
        .split(/\n|,\s|;\s| · /)
        .map(squash)
        .filter(Boolean),
    };
  return { value: raw };
};
const readEl = (e: El, f: Field, base: string): string =>
  f.type === 'link'
    ? absolute(e.getAttribute('href') ?? e.closest('a')?.getAttribute('href') ?? e.querySelector('a')?.getAttribute('href'), base)
    : f.type === 'image'
      ? e.tagName === 'IMG'
        ? pickImage(e, base)
        : e.querySelector('img')
          ? pickImage(e.querySelector('img')!, base)
          : ''
      : f.type === 'list' && e.children.length > 1
        ? [...e.children]
            .map((c) => textOf(c))
            .filter(Boolean)
            .join('\n')
        : textOf(e) || e.getAttribute('content') || e.getAttribute('value') || '';

/** Builds a selector for a clicked element that has a good chance of working on the site's other pages too. */
export const selectorFor = (d: Doc, id: string): string | null => {
  const e = d.querySelector(`[data-w="${id.replace(/[^\w]/g, '')}"]`);
  if (!e) return null;
  const cls = (x: El) =>
    (x.getAttribute('class') ?? '')
      .split(/\s+/)
      .filter((c) => /^[a-zA-Z][\w-]{1,40}$/.test(c) && !/\d{3,}|active|selected|hover|^(css|sc|jsx)-|__[\w]{5,}$/.test(c));
  const uniq = (s: string) => {
    try {
      return d.querySelectorAll(s)[0] === e;
    } catch {
      return false;
    }
  };
  const el = e.getAttribute('id');
  if (el && /^[a-zA-Z][\w-]*$/.test(el) && !/\d{3,}/.test(el)) return `#${el}`;
  const ip = e.getAttribute('itemprop');
  if (ip && uniq(`[itemprop="${ip}"]`)) return `[itemprop="${ip}"]`;
  const part = (x: El) => {
    const c = cls(x);
    return c.length ? `${x.tagName.toLowerCase()}.${c.slice(0, 2).join('.')}` : x.tagName.toLowerCase();
  };
  let s = part(e);
  if (uniq(s)) return s;
  for (let p = e.parentElement, i = 0; p && p.tagName !== 'BODY' && i < 6; p = p.parentElement, i++) {
    const t = `${part(p)} ${s}`;
    if (uniq(t)) return t;
    const n = [...(e.parentElement?.children ?? [])].filter((x) => x.tagName === e.tagName).indexOf(e) + 1;
    if (i === 0) {
      const u = `${part(p)} > ${e.tagName.toLowerCase()}:nth-of-type(${n})`;
      if (uniq(u)) return u;
    }
    s = `${cls(p).length || p.tagName === 'MAIN' ? part(p) : `${p.tagName.toLowerCase()}`} ${s}`;
  }
  return s;
};
/** Suggests fields from what the page already has, so nobody starts with an empty form. */
export const suggest = (p: PageData): Field[] => {
  const t = (l: string, v: string): Field['type'] =>
    /price|cost|save/i.test(l) && parsePrice(v)
      ? 'price'
      : /published|posted|date/i.test(l)
        ? 'date'
        : /colors|sizes|includes/i.test(l)
          ? 'list'
          : 'text';
  if (p.records && !p.details.length)
    return p.records.columns.map((c) => ({
      name: c.label,
      type: c.type === 'price' ? 'price' : c.type === 'image' ? 'image' : c.type === 'list' ? 'list' : 'text',
    }));
  return p.details.slice(0, 12).map((d) => ({ name: d.label, type: t(d.label, d.value) }));
};

export const pick = (html: string, page: PageData, fields: Field[]): { picked: Picked[]; rows?: Record<string, unknown>[] } => {
  const d = parse(html);
  number(d);
  // Several of the same thing on the page: answer with one row for each.
  if (page.records && !page.details.length) {
    const cols = fields.map((f) => ({ f, c: page.records!.columns.find((c) => same(c.label, f.name)) }));
    if (cols.some((x) => x.c)) {
      const seen = new Set<string>();
      const rows = page.records.rows
        .map((r) =>
          Object.fromEntries(
            cols.map(({ f, c }) => {
              const raw = f.type === 'link' ? (r.link ?? '') : c ? (r.values[c.key] ?? '') : '';
              return [f.name, raw ? shape(raw, f).value : null];
            }),
          ),
        )
        .filter((r) => {
          const k = JSON.stringify(r);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      return {
        rows,
        picked: cols.map(({ f, c }) => ({
          name: f.name,
          value: null,
          shown: c ? `${page.records!.rows.filter((r) => r.values[c.key]).length} found` : '',
          source: { from: 'page', el: c ? page.records!.rows[0]?.els[c.key] : undefined },
          sure: c ? 'yes' : 'missing',
        })),
      };
    }
  }
  const labels: [string, string, El][] = [];
  for (const dt of d.querySelectorAll('dt')) {
    let v = dt.nextElementSibling;
    while (v && v.tagName !== 'DD') v = v.nextElementSibling;
    if (v) labels.push([textOf(dt), textOf(v), v]);
  }
  for (const tr of d.querySelectorAll('tr'))
    if (tr.children.length === 2) labels.push([textOf(tr.children[0]), textOf(tr.children[1]), tr.children[1]]);
  for (const e of d.querySelectorAll('li,p,span,div,strong,b,label')) {
    if (e.children.length > 4) continue;
    const t = textOf(e);
    const m = /^([^:]{2,40}):\s*(.{1,200})$/.exec(t);
    if (m) labels.push([m[1], m[2], e]);
  }
  const picked = fields.map((f): Picked => {
    const done = (raw: string, source: Source, sure: Picked['sure']): Picked => {
      const s = shape(raw, f);
      return {
        name: f.name,
        value: s.value,
        shown: squash(raw).slice(0, 400),
        source,
        sure: s.problem ? 'unsure' : sure,
        problem: s.problem,
      };
    };
    if (f.where) {
      try {
        const e = d.querySelector(f.where);
        const v = e ? readEl(e, f, page.url) : '';
        if (v) return done(v, { el: idOf(e), quote: v.slice(0, 200), from: 'page' }, 'yes');
        return {
          name: f.name,
          value: null,
          shown: '',
          source: { from: 'page' },
          sure: 'missing',
          problem: e ? 'That spot is empty' : 'That spot isn’t on this page',
        };
      } catch {
        return {
          name: f.name,
          value: null,
          shown: '',
          source: { from: 'page' },
          sure: 'missing',
          problem: 'The page location isn’t written correctly',
        };
      }
    }
    if (f.type === 'image' && page.image) return done(page.image, { from: 'page data' }, 'yes');
    if (f.type === 'link' && /^(link|url|address|page)$/i.test(f.name)) return done(page.url, { from: 'address' }, 'yes');
    const det =
      page.details.find((x) => same(x.label, f.name)) ?? page.details.find((x) => norm(x.label).split(' ').includes(norm(f.name)));
    if (det) return done(det.value, det.source, det.sure);
    const lab =
      labels.find(([k]) => same(k, f.name)) ??
      labels.find(([k]) => norm(k).startsWith(norm(f.name)) && norm(k).length < norm(f.name).length + 14);
    if (lab) return done(lab[1], { el: idOf(lab[2]), quote: lab[1].slice(0, 200), from: 'page' }, 'likely');
    const meta = Object.entries(page.meta).find(([k]) =>
      same(k.replace(/^(og|article|product|twitter):/, '').replace(/[_:]/g, ' '), f.name),
    );
    if (meta) return done(meta[1], { from: 'page data', quote: meta[1].slice(0, 200) }, 'likely');
    const h = page.headings.find((x) => norm(x.text) === norm(f.name));
    if (h?.el) {
      const e = d.querySelector(`[data-w="${h.el}"]`);
      const n = e?.nextElementSibling;
      const v = n ? textOf(n) : '';
      if (v) return done(v.slice(0, 600), { el: idOf(n), quote: v.slice(0, 200), from: 'page' }, 'likely');
    }
    const cls = norm(f.name).replace(/ /g, '-');
    try {
      const e = d.querySelector(`[itemprop="${cls}"],[class~="${cls}"],[data-field="${cls}"],#${CSS_SAFE(cls)}`);
      const v = e ? readEl(e, f, page.url) : '';
      if (v && v.length < 600) return done(v, { el: idOf(e), quote: v.slice(0, 200), from: 'page' }, 'likely');
    } catch {
      /* not a usable name */
    }
    return { name: f.name, value: null, shown: '', source: { from: 'page' }, sure: 'missing' };
  });
  return { picked };
};
const CSS_SAFE = (s: string) => s.replace(/[^\w-]/g, '') || 'x';
/** Reads a JSON Schema the way developers write one, as a list of fields. */
export const fromSchema = (s: any): Field[] =>
  Object.entries(s?.properties ?? s?.items?.properties ?? {}).map(([name, v]: [string, any]) => ({
    name: v.title ?? name.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'),
    type:
      v.format === 'date' || v.format === 'date-time'
        ? 'date'
        : v.format === 'uri'
          ? 'link'
          : v.type === 'number' || v.type === 'integer'
            ? /price|cost|amount/i.test(name)
              ? 'price'
              : 'number'
            : v.type === 'boolean'
              ? 'yes_no'
              : v.type === 'array'
                ? 'list'
                : 'text',
    where: v['x-selector'],
    needed: (s.required ?? []).includes(name),
  }));

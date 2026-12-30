// Finds the repeating things on a page (products, jobs, dishes, plans) from structure alone.
import type { Column, RecordRow, Records } from './types.ts';
import { absolute, idOf, inside, ownText, pickImage, squash, textOf, type Doc, type El } from './dom.ts';
import { isPriceOnly, parseDate } from './values.ts';

const classes = (e: El) =>
  (e.getAttribute('class') ?? '')
    .split(/\s+/)
    .filter(
      (c) =>
        c && !/^(is-|has-|js-|active|selected|current|first|last|odd|even|even|col-|hover|focus|sm:|md:|lg:|xl:)|\d{3,}|[:[\]/]/.test(c),
    )
    .slice(0, 3);
const sig = (e: El) =>
  `${e.tagName}${classes(e)
    .map((c) => `.${c.replace(/[-_]?\d+$/, '')}`)
    .sort()
    .join('')}`;
const NAMES: [RegExp, string, Column['type']?][] = [
  [/(^|[-_])(old|was|before|regular|original|compare|strike)[-_]?(price)?/i, 'Price before', 'price'],
  [/price|cost|amount/i, 'Price', 'price'],
  [/salary|\bpay\b|compensation/i, 'Pay'],
  [/location|place|city|office|region|where/i, 'Place'],
  [/team|department|dept/i, 'Team'],
  [/posted|date|time|when|day/i, 'Date', 'date'],
  [/author|by-?line|writer/i, 'By'],
  [/rating|stars?|score/i, 'Rating', 'rating'],
  [/review/i, 'Reviews'],
  [/stock|avail/i, 'In stock'],
  [/brand|maker|vendor/i, 'Brand'],
  [/address|street/i, 'Address'],
  [/phone|tel/i, 'Phone'],
  [/hours|open/i, 'Hours'],
  [/note|desc|summary|excerpt|blurb|teaser|sub/i, 'Description'],
  [/feature|include|benefit|perk/i, 'Includes', 'list'],
  [/people|seat|user/i, 'People'],
  [/\b(tags?|keywords|topics)\b/i, 'Tags'],
  [/categor|genre|type|kind/i, 'Type'],
  [/badge|label|save|discount/i, 'Label'],
  [/size/i, 'Size'],
  [/colou?r/i, 'Colors'],
  [/title|name|head|role|dish/i, 'Name'],
];
type Leaf = { path: string; el: El; text: string; type: Column['type']; head: boolean; hint: string; link?: string };
const STAR: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };

const leaves = (item: El, base: string): Leaf[] => {
  const out: Leaf[] = [];
  const n = new Map<string, number>();
  const push = (path: string, l: Omit<Leaf, 'path'>) => {
    const i = n.get(path) ?? 0;
    n.set(path, i + 1);
    out.push({ path: i && l.type !== 'list' ? `${path}#${i}` : path, ...l });
  };
  const go = (e: El, path: string, head: boolean, link?: string) => {
    if (/^(SCRIPT|STYLE|SVG|BUTTON|FORM|SELECT|INPUT|NOSCRIPT|TEMPLATE)$/i.test(e.tagName) || e.hasAttribute('hidden')) return;
    const p = `${path}>${sig(e)}`;
    const h = head || /^H[1-6]$/.test(e.tagName);
    const hint = `${classes(e).join(' ')} ${e.getAttribute('itemprop') ?? ''} ${e.getAttribute('data-field') ?? ''}`.trim();
    if (e.tagName === 'A') link = absolute(e.getAttribute('href'), base) || link;
    if (e.tagName === 'IMG') {
      const u = pickImage(e, base);
      if (u) push(`${p}@img`, { el: e, text: u, type: 'image', head: false, hint: 'image', link });
      return;
    }
    if ((e.tagName === 'UL' || e.tagName === 'OL') && e.children.length > 1) {
      const t = [...e.children].map((c) => textOf(c)).filter(Boolean);
      if (t.length) push(p, { el: e, text: t.join('\n'), type: 'list', head: false, hint: hint || 'feature' });
      return;
    }
    // A handful of tags is one thing about the item, not one column for each tag.
    if (/^(tags?|tag-?list|keywords|topics)$/i.test(classes(e)[0] ?? '') && e.children.length) {
      const t = [...e.querySelectorAll('a,li,span,b')]
        .filter((c) => !c.children.length)
        .map((c) => textOf(c))
        .filter(Boolean);
      if (t.length) {
        push(p, { el: e, text: [...new Set(t)].join(', '), type: 'text', head: false, hint: 'tags' });
        return;
      }
    }
    const star =
      /star|rating/i.test(hint) &&
      classes(e)
        .map((c) => STAR[c.toLowerCase()])
        .find(Boolean);
    if (star) {
      push(p, { el: e, text: String(star), type: 'rating', head: false, hint: 'rating' });
      return;
    }
    const own = ownText(e);
    const kids = [...e.children].filter((c) => !/^(BR|WBR|SVG|I)$/i.test(c.tagName) || textOf(c));
    // A line of text with bits of styling inside is one value, not several.
    const inline =
      own && kids.length && kids.every((c) => /^(B|STRONG|EM|I|SPAN|SUP|SUB|SMALL|A|TIME)$/.test(c.tagName)) && textOf(e).length < 400;
    const full = textOf(e);
    const by = own && /^by\b/i.test(own) && e.querySelector('[itemprop=author],[rel=author],.author,.byline');
    if (by && full.length < 90) {
      push(p, { el: by, text: textOf(by), type: 'text', head: false, hint: 'author' });
      return;
    }
    if (own && (!kids.length || inline)) {
      const whole = e.getAttribute('title');
      const text = /…$|\.\.\.$/.test(full) && whole && whole.length > full.length ? squash(whole) : full;
      push(p, {
        el: e,
        text,
        type: isPriceOnly(text) ? 'price' : 'text',
        head: h || e.tagName === 'STRONG' || e.tagName === 'B',
        hint,
        link,
      });
      return;
    }
    if (isPriceOnly(full) && full.length < 24 && !e.querySelector('img') && !kids.some((k) => isPriceOnly(textOf(k)))) {
      push(p, { el: e, text: full, type: 'price', head: h, hint, link });
      return;
    }
    if (own) push(`${p}@own`, { el: e, text: own, type: 'text', head: h, hint, link });
    for (const c of e.children) go(c, p, h, link);
  };
  if (item.tagName === 'A') {
    const l = absolute(item.getAttribute('href'), base);
    for (const c of item.children) go(c, '', false, l);
    if (!out.length && textOf(item)) push('@self', { el: item, text: textOf(item), type: 'text', head: true, hint: '', link: l });
  } else for (const c of item.children) go(c, '', false);
  const own = ownText(item);
  if (own.length > 1 && out[0]?.path !== '@self')
    push('@own', { el: item, text: own, type: isPriceOnly(own) ? 'price' : 'text', head: !out.some((l) => l.head), hint: '' });
  return out;
};

const nounFor = (d: Doc, url: string, cols: Column[], rows: RecordRow[]): [string, string] => {
  const where = `${new URL(url).pathname} ${textOf(d.querySelector('h1'))} ${squash(d.querySelector('title')?.textContent)}`.toLowerCase();
  const has = (l: string) => cols.some((c) => c.label === l);
  const perTime =
    rows.filter((r) => /\/\s?(mo|month|yr|year|user|person)|a month|per month/i.test(Object.values(r.values).join(' '))).length >
    rows.length / 2;
  if (/\b(jobs?|careers?|openings?|open roles|roles|positions|vacanc)/.test(where)) return ['jobs', 'job'];
  if (has('Price') && (perTime || /\b(pricing|plans)\b/.test(where)) && rows.length <= 8) return ['plans', 'plan'];
  if (/\b(menu|dinner|lunch|breakfast|dishes|drinks)\b/.test(where) && has('Price')) return ['dishes', 'dish'];
  if (/\b(events?|calendar|concerts?|shows?)\b/.test(where) && has('Date')) return ['events', 'event'];
  if (/\b(restaurants?)\b/.test(where)) return ['places', 'place'];
  if (has('Price')) return ['products', 'product'];
  if (/\b(blog|news|articles?|stories|posts?)\b/.test(where)) return ['articles', 'article'];
  if (/\b(quotes?)\b/.test(where)) return ['quotes', 'quote'];
  return ['items', 'item'];
};

export const findRecords = (d: Doc, url: string): { records: Records; share: number } | null => {
  const root = d.querySelector('main,[role=main]') ?? d.body;
  if (!root) return null;
  const groups = new Map<string, El[]>();
  let seen = 0;
  for (const p of [root, ...root.querySelectorAll('*')]) {
    if (++seen > 25_000) break;
    if (p.children.length < 1 || inside(p, 'nav,footer,[role=navigation],form,select') || (inside(p, 'header') && !inside(p, 'main')))
      continue;
    const local = new Map<string, El[]>();
    for (const c of p.children) {
      if (/^(BR|HR|SCRIPT|STYLE|OPTION|LINK|META|PATH|H[1-6]|P|IMG|TR|TD|TH|TBODY|THEAD|COL)$/i.test(c.tagName)) continue;
      for (const s of new Set([sig(c), `${c.tagName}.${classes(c)[0] ?? ''}`, c.tagName])) local.set(s, [...(local.get(s) ?? []), c]);
    }
    for (const [s, l] of local)
      if (l.length >= 2) {
        const k = `${sig(p)}|${s}`;
        groups.set(k, [...(groups.get(k) ?? []), ...l]);
      }
  }
  const total = Math.max(textOf(root).length, 1);
  let best: { els: El[]; ls: Leaf[][]; score: number; share: number } | null = null;
  for (const els of groups.values()) {
    if (els.length < 3 || els.length > 3000) continue;
    const sample = els.slice(0, 12);
    const len = sample.map((e) => textOf(e).length);
    const avg = len.reduce((a, b) => a + b, 0) / len.length;
    if (avg < 6 || avg > 1600) continue;
    // When one part holds nearly all the words, these are the halves of a page, not things on it.
    if (Math.max(...len) > avg * len.length * 0.8) continue;
    const ls = sample.map((e) => leaves(e, url));
    const fields = ls.reduce((a, l) => a + new Set(l.map((x) => x.path)).size, 0) / ls.length;
    if (fields < 2 || ls.filter((l) => l.length < 2).length > ls.length * 0.4) continue;
    const priced = ls.filter((l) => l.some((x) => x.type === 'price')).length / ls.length;
    const named = ls.filter((l) => l.some((x) => x.head || x.link)).length / ls.length;
    const share = Math.min(1, (avg * els.length) / total);
    // An item holding many prices is a wrapper around the real items.
    const many = ls.reduce((a, l) => a + l.filter((x) => x.type === 'price').length, 0) / ls.length;
    const heads =
      ls.reduce((a, l) => a + l.filter((x) => /^H[1-6]$/.test(x.el.tagName) || !!x.el.closest('h1,h2,h3,h4,h5,h6')).length, 0) / ls.length;
    // Things of one kind hold the same parts. A mix of different parts isn't a list of things.
    const paths = ls.map((l) => new Set(l.map((x) => x.path.replace(/#\d+$/, ''))));
    const kinds = new Set(paths.flatMap((x) => [...x]));
    const alike = [...kinds].reduce((a, k) => a + paths.filter((x) => x.has(k)).length / paths.length, 0) / (kinds.size || 1);
    const score =
      ((0.35 + alike) *
        Math.min(els.length, 60) ** 0.65 *
        Math.min(fields, 7) ** 1.1 *
        (1 + priced * 0.9) *
        (0.5 + named) *
        (0.25 + share)) /
      (many > 3 ? many / 2 : 1) /
      (heads > 1.5 ? heads ** 1.5 : 1);
    if (!best || score > best.score) best = { els, ls, score, share };
  }
  if (!best) return null;
  const els = best.els.filter((e) => textOf(e).length > 2);
  const all = els.map((e) => leaves(e, url));
  const paths = new Map<string, Leaf[]>();
  for (const l of all)
    for (const x of l) if (!paths.get(x.path)?.some((y) => y === x)) paths.set(x.path, [...(paths.get(x.path) ?? []), x]);
  const cols: (Column & { path: string })[] = [];
  const used = new Set<string>();
  const keep = [...paths]
    .filter(([, l]) => l.length >= Math.max(1, els.length * 0.3))
    .filter(([, l]) => l[0].type === 'image' || l.length < 4 || new Set(l.map((x) => x.text)).size > 1 || l[0].type === 'price');
  const add = (path: string, label: string, type: Column['type']) => {
    let l = label,
      i = 2;
    while (used.has(l)) l = `${label} ${i++}`;
    used.add(l);
    cols.push({ path, key: l.toLowerCase().replace(/[^a-z0-9]+/g, '_'), label: l, type });
  };
  const cover = (l: Leaf[]) => l.length / els.length;
  const nameCol = keep
    .filter(([, l]) => l[0].type === 'text')
    .sort(([, a], [, b]) => {
      const v = (l: Leaf[]) =>
        (/^(tags|author)$/.test(l[0].hint) ? -5 : 0) +
        (l[0].head ? 3 : 0) +
        (/title|name|role|dish/i.test(l[0].hint) ? 3 : 0) +
        (l[0].link ? 1 : 0) +
        cover(l) +
        (new Set(l.map((x) => x.text)).size / l.length) * 2 -
        (l.reduce((x, y) => x + y.text.length, 0) / l.length > 120 ? 2 : 0);
      return v(b) - v(a);
    })[0]?.[0];
  // A long sentence that nothing marks as a name is what the thing says, not what it's called.
  const n0 = nameCol ? paths.get(nameCol)! : [];
  const says = n0.length && !n0[0].head && !/title|name/i.test(n0[0].hint) && n0.reduce((x, y) => x + y.text.length, 0) / n0.length > 60;
  if (nameCol) add(nameCol, says ? 'Text' : 'Name', 'text');
  for (const [path, l] of keep) {
    if (path === nameCol) continue;
    const f = l[0];
    const t = l.filter((x) => x.text);
    if (f.type === 'image') {
      if (!used.has('Photo')) add(path, 'Photo', 'image');
      continue;
    }
    if (
      t.length > 3 &&
      t.every((x) =>
        /^(read more|more|view|details|add to (cart|bag|basket)|buy( now)?|apply( now)?|learn more|see more|new|sale|hot)$/i.test(x.text),
      )
    )
      continue;
    if (/\b(btn|button|cta)\b/i.test(f.hint)) continue;
    const hit = NAMES.find(([re]) => re.test(f.hint));
    const priced = t.filter((x) => isPriceOnly(x.text)).length > t.length * 0.6;
    const struck = /^(S|DEL|STRIKE)$/.test(f.el.tagName) || !!f.el.closest('s,del,strike');
    if (priced) add(path, struck || hit?.[1] === 'Price before' ? 'Price before' : 'Price', 'price');
    else if (hit && hit[1] !== 'Name' && !(hit[2] === 'price')) add(path, hit[1], f.type === 'list' ? 'list' : (hit[2] ?? 'text'));
    else if (f.type === 'list') add(path, 'Includes', 'list');
    else if (t.filter((x) => parseDate(x.text)).length > t.length * 0.7) add(path, 'Date', 'date');
    else if (cols.length < 9) add(path, 'Text', 'text');
  }
  const rows: RecordRow[] = els
    .map((e, i) => {
      const r: RecordRow = { el: idOf(e) ?? '', values: {}, els: {} };
      for (const c of cols) {
        const x = all[i].find((l) => l.path === c.path);
        if (!x?.text) continue;
        if (c.type === 'image') {
          r.image = x.text;
        }
        r.values[c.key] = x.text;
        r.els[c.key] = idOf(x.el) ?? '';
      }
      r.link = (all[i].find((l) => l.path === nameCol && l.link) ?? all[i].find((l) => l.link))?.link;
      return r;
    })
    .filter((r) => Object.keys(r.values).length > (cols.length > 2 ? 1 : 0));
  // The heading above each group (Small plates, From the fire) belongs to the items under it.
  const section = els.map((e) => {
    let p: El | null = e.parentElement;
    for (let i = 0; p && i < 3; i++, p = p.parentElement) {
      for (let s: El | null = i ? p : p.firstElementChild, k = 0; s && k < 6; k++, s = i ? s.previousElementSibling : null)
        if (/^H[1-6]$/.test(s.tagName)) return { t: textOf(s), id: idOf(s) };
      const pr = p.previousElementSibling;
      if (pr && /^H[1-6]$/.test(pr.tagName)) return { t: textOf(pr), id: idOf(pr) };
    }
    return null;
  });
  const names = new Set(section.map((s) => s?.t).filter(Boolean));
  if (names.size > 1 && names.size <= els.length / 2) {
    cols.splice(1, 0, { path: '', key: 'section', label: 'Section', type: 'text' });
    const by = new Map(els.map((e, i) => [idOf(e) ?? '', section[i]]));
    for (const r of rows) {
      const s = by.get(r.el);
      if (s?.t) {
        r.values.section = s.t;
        r.els.section = s.id ?? '';
      }
    }
  }
  if (rows.length < 3) return null;
  const columns = cols.map(({ path: _p, ...c }) => c);
  const [noun, one] = nounFor(d, url, columns, rows);
  return { records: { noun, one, columns, rows }, share: best.share };
};

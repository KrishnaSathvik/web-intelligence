// Works out what a page is about and lifts out its facts, each with its place on the page.
import type { Detail, Kind, PageData, Records, Source, Table } from './types.ts';
import { idOf, inside, squash, textOf, type Doc, type El } from './dom.ts';
import { first, is, str } from './schema.ts';
import { isPriceOnly, money, niceDate, parseDate, parseNumber, parsePrice, plural } from './values.ts';

type Ctx = { d: Doc; url: string; schema: any[]; meta: Record<string, string>; h1: El | null };
const LEAF_LIMIT = 6000;

/** Finds the smallest visible element that shows this value. */
export const locate = (d: Doc, value: string, near?: El | null): El | null => {
  const v = squash(value).toLowerCase();
  if (!v || v.length > 300) return null;
  let best: El | null = null,
    size = Infinity,
    n = 0;
  const roots = near ? [near, d.body] : [d.querySelector('main') ?? d.body, d.body];
  for (const r of roots) {
    if (!r) continue;
    for (const e of r.querySelectorAll('*')) {
      if (++n > LEAF_LIMIT) break;
      if (e.children.length > 12 || /^(SCRIPT|STYLE|SVG|OPTION|HEAD|TITLE)$/i.test(e.tagName)) continue;
      const t = textOf(e).toLowerCase();
      if (t.length < size && t.includes(v) && !inside(e, 'nav,footer')) {
        best = e;
        size = t.length;
      }
    }
    if (best) return best;
  }
  return null;
};
const mark = (c: Ctx, value: string, els?: any): Source => {
  const el = (typeof els === 'string' && els) || idOf(locate(c.d, value));
  return el ? { el, quote: value.slice(0, 200), from: 'page' } : { from: 'page data', quote: value.slice(0, 200) };
};
const avail = (s: string) =>
  /InStock|LimitedAvailability|OnlineOnly/i.test(s)
    ? 'Yes'
    : /OutOfStock|SoldOut|Discontinued/i.test(s)
      ? 'No'
      : /PreOrder|BackOrder|PreSale/i.test(s)
        ? 'Order ahead'
        : '';

const product = (c: Ctx): Detail[] => {
  const p = c.schema.find((o) => is(o, 'Product', 'ProductGroup')) ?? {};
  const out: Detail[] = [];
  const put = (key: string, label: string, value: string, o: Partial<Detail> & { find?: string; elId?: string } = {}) => {
    const v = squash(value);
    if (!v || out.some((x) => x.key === key)) return;
    const { find, elId, ...rest } = o;
    out.push({ key, label, value: v, source: rest.source ?? mark(c, find ?? v, elId), sure: 'yes', ...rest });
  };
  const h1 = c.h1 ? textOf(c.h1) : '';
  put('name', 'Name', h1 || str(p.name) || c.meta['og:title'] || '', { elId: h1 ? idOf(c.h1) : undefined });
  const box = (() => {
    let b: El | null = c.h1;
    for (let i = 0; b && i < 6; i++, b = b.parentElement) if (parsePrice(textOf(b))) return b;
    return c.d.querySelector('main') ?? c.d.body;
  })();
  const offers = [p.offers, first(p.hasVariant)?.offers].flat().filter(Boolean);
  const offer = first(offers) ?? {};
  const spec = first(offer.priceSpecification) ?? {};
  // The price a person sees wins over the price in the page's data; the data settles the currency.
  const seen = [...(box?.querySelectorAll('*') ?? [])].filter(
    (e) => isPriceOnly(textOf(e)) && ![...e.children].some((k) => isPriceOnly(textOf(k))) && !inside(e, 'nav,footer'),
  );
  const old = seen.find(
    (e) =>
      /^(S|DEL|STRIKE)$/.test(e.tagName) ||
      e.closest('s,del,strike') ||
      /(^|[-_\s])(old|was|before|original|compare|strike)/i.test(e.getAttribute('class') ?? ''),
  );
  const now = seen.find((e) => e !== old && !old?.contains(e));
  const stated = str(offer.price ?? offer.lowPrice ?? spec.price ?? c.meta['product:price:amount'] ?? c.meta['og:price:amount']);
  const cur = str(offer.priceCurrency ?? spec.priceCurrency ?? c.meta['product:price:currency'] ?? c.meta['og:price:currency']);
  const shown = now ? parsePrice(textOf(now)) : null;
  const amount = shown?.amount ?? (stated ? parseNumber(stated) : NaN);
  const currency = cur || shown?.currency || 'USD';
  if (Number.isFinite(amount)) {
    const agrees = !shown || !stated || Math.abs(parseNumber(stated) - shown.amount) < 0.01;
    put('price', 'Price', money(amount, currency), {
      data: { amount, currency },
      sure: agrees ? 'yes' : 'likely',
      source: now ? { el: idOf(now), quote: textOf(now), from: 'page' } : mark(c, stated),
    });
    const was = old ? parsePrice(textOf(old)) : null;
    if (was && was.amount > amount) {
      put('price_before', 'Price before', money(was.amount, currency), {
        data: { amount: was.amount, currency },
        source: { el: idOf(old), quote: textOf(old!), from: 'page' },
      });
      put('discount', 'You save', `${Math.round((1 - amount / was.amount) * 100)}%`, {
        data: { percent: Math.round((1 - amount / was.amount) * 100) },
        source: { el: idOf(old), from: 'worked out', quote: `${money(was.amount, currency)} to ${money(amount, currency)}` },
      });
    }
  }
  const opts = (re: RegExp): { list: string[]; el?: string } => {
    for (const s of box?.parentElement?.querySelectorAll('select,fieldset,[role=radiogroup],ul,div') ?? []) {
      const tag = `${s.getAttribute('name') ?? ''} ${s.getAttribute('aria-label') ?? ''} ${s.getAttribute('id') ?? ''} ${s.getAttribute('class') ?? ''} ${s.tagName === 'FIELDSET' ? textOf(s.querySelector('legend')) : ''}`;
      if (!re.test(tag)) continue;
      const l = [...s.querySelectorAll('option,label,button,[role=radio],li,[data-value]')]
        .map((o) => squash(o.getAttribute('aria-label') || o.getAttribute('title') || o.getAttribute('data-value') || textOf(o)))
        .filter((t) => t && t.length < 40 && !/choose|select|size guide/i.test(t));
      if (l.length > 1 && l.length < 40) return { list: [...new Set(l)], el: idOf(s) };
    }
    return { list: [] };
  };
  const variants = [p.hasVariant].flat().filter(Boolean);
  const uniq = (k: string) => [...new Set(variants.map((v: any) => str(v[k])).filter(Boolean))];
  const colors = opts(/colou?r|swatch/i),
    sizes = opts(/\bsizes?\b/i);
  const cl = colors.list.length ? colors.list : uniq('color').length ? uniq('color') : [str(p.color)].filter(Boolean);
  const sz = sizes.list.length ? sizes.list : uniq('size');
  if (cl.length) put('colors', cl.length > 1 ? 'Colors' : 'Color', cl.join(', '), { data: cl, elId: colors.el });
  if (sz.length) put('sizes', 'Sizes', sz.join(', '), { data: sz, elId: sizes.el });
  const words = textOf(box?.parentElement ?? box);
  const stockLine =
    /\b(in stock|out of stock|sold out|only \d+ left|\d+ (left|available|in stock)|low stock|back in stock[^.]{0,20}|pre-?order)\b[^.;\n]{0,24}/i.exec(
      words,
    )?.[0];
  const state =
    avail(str(offer.availability ?? c.meta['product:availability'])) ||
    (stockLine ? (/out of|sold out/i.test(stockLine) ? 'No' : /pre-?order/i.test(stockLine) ? 'Order ahead' : 'Yes') : '');
  const left = /in stock\W{0,3}(?:only )?(\d+)|(?<![\d.,$€£])(\d+)\s*(?:left|available|in stock)\b/i.exec(words);
  const count = left ? Number(left[1] ?? left[2]) : undefined;
  if (state)
    put('in_stock', 'In stock', count !== undefined && state === 'Yes' ? `Yes, ${count} left` : state, {
      data: { in_stock: state === 'Yes', left: count },
      find: left?.[0] ?? stockLine?.trim(),
    });
  const ship =
    /\b(?:delivery|delivered|shipping|arrives|ships|dispatched)\b[^.\n]{0,40}?(\d+\s*(?:to|-|–)\s*\d+\s*(?:business |working )?(?:days?|weeks?|hours?)|\d+\s*(?:business |working )?(?:days?|weeks?|hours?)|tomorrow|today|next[- ]day)/i.exec(
      words,
    );
  const free = /\bfree (?:delivery|shipping|returns)\b[^.\n|]{0,24}?(?=[.\n|]|$)/i.exec(words)?.[0];
  if (ship) put('delivery', 'Delivery', ship[1], { find: ship[0], sure: 'likely' });
  else if (free && free.length < 40) put('delivery', 'Delivery', free, { sure: 'likely' });
  const rate = first(p.aggregateRating);
  const rv = str(rate?.ratingValue),
    rc = str(rate?.reviewCount ?? rate?.ratingCount);
  if (rv)
    put('rating', 'Rating', rc ? `${rv} from ${plural(Number(rc), 'review')}` : rv, {
      data: { rating: Number(rv), reviews: Number(rc) || undefined },
      find: rv,
    });
  if (str(p.brand)) put('brand', 'Brand', str(p.brand));
  if (str(p.category)) put('category', 'Category', str(p.category).split('>').pop()!);
  if (str(offer.seller)) put('seller', 'Sold by', str(offer.seller));
  // The list of facts under the product, exactly as the site names them.
  const specs: [string, string, El][] = [];
  for (const dl of (c.d.querySelector('main') ?? c.d.body).querySelectorAll('dl')) {
    const t = [...dl.querySelectorAll('dt')];
    for (const x of t) {
      let v = x.nextElementSibling;
      while (v && v.tagName !== 'DD') v = v.nextElementSibling;
      if (v) specs.push([textOf(x), textOf(v), v]);
    }
  }
  for (const tr of (c.d.querySelector('main') ?? c.d.body).querySelectorAll('table tr')) {
    const k = [...tr.children];
    if (k.length === 2 && textOf(k[0]).length < 40) specs.push([textOf(k[0]), textOf(k[1]), k[1]]);
  }
  for (const a of [p.additionalProperty].flat().filter(Boolean)) {
    const el = locate(c.d, str(a.value));
    if (el) specs.push([str(a.name), str(a.value), el]);
  }
  for (const [k, v, el] of specs) {
    const key = k
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (
      key &&
      v &&
      v.length < 220 &&
      out.length < 24 &&
      !out.some(
        (x) =>
          x.label.toLowerCase() === k.toLowerCase() ||
          (x.key === 'price' && isPriceOnly(v)) ||
          (x.key === 'in_stock' && /^(availability|stock|in stock|stock status)$/i.test(k)),
      )
    )
      put(key, k.replace(/:$/, ''), v, { source: { el: idOf(el), quote: v, from: 'page' } });
  }
  const num = str(p.sku ?? p.mpn ?? p.gtin13 ?? p.gtin ?? p.productID);
  if (num) put('product_number', 'Product number', num);
  return out;
};

const article = (c: Ctx, base: { author: string; published: string; updated?: string; words: number }): Detail[] => {
  const out: Detail[] = [];
  const put = (key: string, label: string, value: string, data?: unknown, find?: string) =>
    value && out.push({ key, label, value, data, source: mark(c, find ?? value), sure: 'yes' });
  put('title', 'Title', c.h1 ? textOf(c.h1) : (c.meta['og:title'] ?? ''));
  put('author', 'Written by', base.author);
  if (base.published) {
    const el = [...c.d.querySelectorAll('time')].find(
      (t) => parseDate(t.getAttribute('datetime') ?? textOf(t))?.slice(0, 10) === parseDate(base.published)?.slice(0, 10),
    );
    out.push({
      key: 'published',
      label: 'Published',
      value: niceDate(base.published),
      data: base.published,
      source: el ? { el: idOf(el), quote: textOf(el), from: 'page' } : mark(c, niceDate(base.published)),
      sure: 'yes',
    });
  }
  put('updated', 'Last changed', base.updated ? niceDate(base.updated) : '', base.updated);
  out.push({
    key: 'length',
    label: 'Length',
    value: `${plural(base.words, 'word')}, about ${plural(Math.max(1, Math.round(base.words / 230)), 'minute')}`,
    data: base.words,
    source: { from: 'worked out' },
    sure: 'yes',
  });
  return out;
};
const thing = (c: Ctx, o: any, map: [string, string, (o: any) => string][]): Detail[] =>
  map
    .map(([key, label, f]) => ({ key, label, value: squash(f(o)) }))
    .filter((x) => x.value)
    .map((x) => ({ ...x, source: mark(c, x.value), sure: 'yes' as const }));
const place = (l: any): string => {
  const x = first(l);
  if (!x) return '';
  const a = first(x.address) ?? x;
  return typeof a === 'string'
    ? a
    : [x.name, a.streetAddress, a.addressLocality, a.addressRegion, str(a.addressCountry)]
        .map(str)
        .filter(Boolean)
        .filter((v, i, z) => z.indexOf(v) === i)
        .join(', ');
};

export const understand = (
  c: Ctx,
  o: {
    records: Records | null;
    share: number;
    tables: Table[];
    words: number;
    author: string;
    published: string;
    updated?: string;
    articleWords: number;
  },
): Pick<PageData, 'kind' | 'details' | 'records' | 'inside' | 'missing'> => {
  const { d, schema, meta, url } = c;
  const path = new URL(url).pathname.toLowerCase();
  let kind: Kind = 'page';
  let details: Detail[] = [];
  let records = o.records ?? undefined;
  const missing: string[] = [];
  const say = (n: number, one: string) => plural(n, one);
  const has = (...t: string[]) => schema.find((x) => is(x, ...t));
  const buys = [...d.querySelectorAll('button,input[type=submit],a')].filter((b) =>
    /add to (cart|bag|basket)|buy now|in den warenkorb|ajouter au panier/i.test(
      b.getAttribute('value') ?? b.getAttribute('aria-label') ?? textOf(b),
    ),
  ).length;
  const prods = schema.filter((x) => is(x, 'Product', 'ProductGroup')).length;
  const deep = path.split('/').filter(Boolean).length > 0;
  const looksProduct =
    (prods === 1 && deep) ||
    (/product/.test(meta['og:type'] ?? '') && !/group/.test(meta['og:type'])) ||
    (buys > 0 && buys <= 2 && !!c.h1 && deep);
  // No label says "product", but a name, a price and a stock note sit together.
  const together = (() => {
    if (!c.h1 || !deep) return false;
    let b: El | null = c.h1;
    for (let i = 0; b && i < 4; i++, b = b.parentElement) {
      const t = textOf(b);
      if (t.length > 2500) return false;
      const n = [...b.querySelectorAll('*')]
        .slice(0, 400)
        .filter(
          (e) =>
            isPriceOnly(textOf(e)) &&
            ![...e.children].some((k) => isPriceOnly(textOf(k))) &&
            ((x) => !x || x.contains(c.h1!))(e.closest('li,article,a,[class*=card]')),
        ).length;
      if (n > 5) return false;
      if (n && /\b(in stock|out of stock|sold out|\d+ (left|available)|availability|add to|sku|upc)\b/i.test(t)) return true;
    }
    return false;
  })();
  const isArticle =
    !!has('Article', 'NewsArticle', 'BlogPosting', 'ReportageNewsArticle', 'TechArticle') ||
    meta['og:type'] === 'article' ||
    (d.querySelectorAll('article').length === 1 && o.articleWords > 200 && !!o.published);
  if (looksProduct || (together && !isArticle)) {
    details = product(c);
    kind = details.some((x) => x.key === 'price') || prods ? 'product' : 'page';
    if (kind === 'product')
      for (const [k, n] of [
        ['price', 'the price'],
        ['in_stock', 'whether it’s in stock'],
        ['delivery', 'delivery times'],
      ])
        if (!details.some((x) => x.key === k)) missing.push(n);
  }
  if (kind === 'page' && has('JobPosting')) {
    const j = has('JobPosting');
    kind = 'jobs';
    const pay = first(j.baseSalary)?.value;
    details = thing(c, j, [
      ['name', 'Job', (x) => str(x.title)],
      ['company', 'Company', (x) => str(x.hiringOrganization)],
      ['place', 'Place', (x) => place(x.jobLocation) || (/TELECOMMUTE/.test(str(x.jobLocationType)) ? 'Remote' : '')],
      [
        'type',
        'Type',
        (x) =>
          str(x.employmentType)
            .replace(/_/g, ' ')
            .toLowerCase()
            .replace(/^./, (y) => y.toUpperCase()),
      ],
      [
        'pay',
        'Pay',
        () =>
          pay
            ? [pay.minValue, pay.maxValue]
                .filter(Boolean)
                .map((n: any) => money(Number(n), str(first(j.baseSalary).currency) || 'USD'))
                .join(' to ') || str(pay.value)
            : '',
      ],
      ['posted', 'Posted', (x) => (x.datePosted ? niceDate(str(x.datePosted)) : '')],
      ['ends', 'Apply by', (x) => (x.validThrough ? niceDate(str(x.validThrough)) : '')],
    ]);
    return { kind, details, records: undefined, inside: say(details.length, 'detail'), missing };
  }
  if (
    kind === 'page' &&
    has('Event', 'MusicEvent', 'SportsEvent', 'TheaterEvent') &&
    schema.filter((x) => /Event$/.test(str(x['@type']))).length === 1
  ) {
    const e = schema.find((x) => /Event$/.test(str(x['@type'])));
    kind = 'event';
    details = thing(c, e, [
      ['name', 'Event', (x) => str(x.name)],
      ['starts', 'Starts', (x) => (x.startDate ? niceDate(str(x.startDate)) : '')],
      ['place', 'Place', (x) => place(x.location)],
      [
        'price',
        'Tickets',
        (x) => {
          const f = first(x.offers);
          return f?.price ? money(Number(f.price), str(f.priceCurrency) || 'USD') : '';
        },
      ],
      ['by', 'By', (x) => str(x.organizer ?? x.performer)],
    ]);
  }
  if (kind === 'page' && has('Recipe')) {
    const r = has('Recipe');
    kind = 'recipe';
    const t = (s: string) => str(s).replace(/^PT?/, '').replace('H', ' h ').replace('M', ' min').trim();
    details = thing(c, r, [
      ['name', 'Recipe', (x) => str(x.name)],
      ['time', 'Total time', (x) => t(x.totalTime)],
      ['serves', 'Serves', (x) => str(first(x.recipeYield))],
      ['ingredients', 'Ingredients', (x) => [x.recipeIngredient].flat().map(str).join(', ')],
      ['calories', 'Calories', (x) => str(x.nutrition?.calories)],
    ]);
  }
  if (kind === 'page' && isArticle && !(records && o.share > 0.6 && !has('Article', 'NewsArticle', 'BlogPosting'))) {
    kind = 'article';
    details = article(c, { author: o.author, published: o.published, updated: o.updated, words: o.articleWords });
    records = undefined;
  }
  if (
    kind === 'page' &&
    records &&
    o.share > 0.22 &&
    records.rows.length >= 3 &&
    (records.columns.some((x) => x.type === 'price') || o.share > 0.4 || /jobs|dishes|plans|events|articles/.test(records.noun))
  ) {
    kind = records.noun === 'jobs' ? 'jobs' : records.noun === 'plans' ? 'plans' : records.noun === 'dishes' ? 'menu' : 'list';
    if (/^(\/docs|\/guide|\/learn|\/help)/.test(path) && records.noun === 'items') kind = 'page';
  }
  if (kind === 'page') {
    const big = o.tables
      .filter((t) => t.rows.length >= 3)
      .sort((a, b) => b.rows.length * (b.head.length || 1) - a.rows.length * (a.head.length || 1))[0];
    const guide =
      /(^|\/)(docs?|guides?|learn|help|manual|tutorials?|reference|handbook|support)(\/|$)/.test(path) ||
      /^(docs|help|learn|support|developer)\./.test(new URL(url).hostname);
    const tableWords = big ? [...big.head, ...big.rows.flat()].join(' ').split(' ').length : 0;
    if (big && tableWords > o.words * 0.45) kind = 'table';
    else if (guide && o.articleWords > 25) kind = 'guide';
    else if (o.articleWords > 350) kind = 'article';
    const biz = has('LocalBusiness', 'Restaurant', 'Store', 'Hotel', 'Organization', 'Corporation');
    if (kind === 'page' && biz && has('LocalBusiness', 'Restaurant', 'Store', 'Hotel')) {
      kind = 'business';
      details = thing(c, biz, [
        ['name', 'Name', (x) => str(x.name)],
        ['address', 'Address', (x) => place({ address: x.address })],
        ['phone', 'Phone', (x) => str(x.telephone)],
        ['hours', 'Hours', (x) => str(x.openingHours)],
        ['price', 'Price level', (x) => str(x.priceRange)],
        ['rating', 'Rating', (x) => str(first(x.aggregateRating)?.ratingValue)],
      ]);
    } else details = article(c, { author: o.author, published: o.published, updated: o.updated, words: o.articleWords });
    if (kind !== 'page' || !(records && o.share > 0.22)) records = undefined;
  }
  if (['list', 'jobs', 'plans', 'menu'].includes(kind) && records) details = [];
  const inside =
    records && details.length === 0
      ? say(records.rows.length, records.one).replace(`${records.one}s`, records.noun)
      : kind === 'article'
        ? 'Article'
        : kind === 'guide'
          ? 'Guide'
          : kind === 'table'
            ? 'Table'
            : kind === 'page'
              ? 'Page'
              : say(details.length, 'detail');
  return { kind, details, records, inside, missing };
};

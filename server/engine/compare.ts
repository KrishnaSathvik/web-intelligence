// Says what changed between two reads of a page, or between two files, in plain words.
import { diffArrays } from 'diff';
import type { PageData } from './types.ts';
import { money, parsePrice, plural } from './values.ts';

export type Change = {
  kind: 'price' | 'stock' | 'detail' | 'added' | 'removed' | 'item' | 'text' | 'look';
  label: string;
  before?: string;
  after?: string;
  words: string;
  way?: 'up' | 'down';
  el?: string;
  amount?: number;
};
const lines = (s: string) =>
  s
    .split(/\n+/)
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter((x) => x.length > 1);
/** Clocks, counters and "3 minutes ago" change by themselves. They aren't news. */
const noise = (s: string) =>
  s
    .replace(/\b\d+\s*(seconds?|minutes?|hours?|days?|mins?|hrs?)\s+ago\b/gi, '~')
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?\b/gi, '~')
    .replace(/\b[\d,.]+k?\s+(views?|likes?|shares?|comments?|people (are )?(viewing|watching)|online)\b/gi, '~');
const priceWords = (what: string, a: string, b: string): Change | null => {
  const x = parsePrice(a),
    y = parsePrice(b);
  if (!x || !y || x.amount === y.amount) return null;
  const up = y.amount > x.amount;
  const f = (m: typeof x) => money(m.amount, m.currency);
  return {
    kind: 'price',
    label: what,
    before: f(x),
    after: f(y),
    way: up ? 'up' : 'down',
    amount: y.amount,
    words: `${what} went from ${f(x)} to ${f(y)}`,
  };
};

export const compare = (a: PageData, b: PageData): Change[] => {
  const out: Change[] = [];
  const A = new Map(a.details.map((d) => [d.key, d]));
  for (const d of b.details) {
    if (/^(length|rating|number_of_reviews|discount)$/.test(d.key)) continue;
    const o = A.get(d.key);
    A.delete(d.key);
    if (!o) {
      out.push({ kind: 'added', label: d.label, after: d.value, words: `${d.label} is new: ${d.value}`, el: d.source.el });
      continue;
    }
    if (o.value === d.value) continue;
    if (/price/.test(d.key)) {
      const p = priceWords(d.key === 'price' ? 'Price' : d.label, o.value, d.value);
      if (p) out.push({ ...p, el: d.source.el });
      continue;
    }
    if (d.key === 'in_stock') {
      const was = /^yes/i.test(o.value),
        is = /^yes/i.test(d.value);
      if (was !== is)
        out.push({
          kind: 'stock',
          label: 'In stock',
          before: o.value,
          after: d.value,
          words: is ? 'Back in stock' : 'Sold out',
          way: is ? 'up' : 'down',
          el: d.source.el,
        });
      else
        out.push({
          kind: 'stock',
          label: 'In stock',
          before: o.value,
          after: d.value,
          words: `Stock went from ${o.value.replace(/^yes, /i, '')} to ${d.value.replace(/^yes, /i, '')}`,
          el: d.source.el,
        });
      continue;
    }
    out.push({
      kind: 'detail',
      label: d.label,
      before: o.value,
      after: d.value,
      words: `${d.label} changed from “${o.value.slice(0, 60)}” to “${d.value.slice(0, 60)}”`,
      el: d.source.el,
    });
  }
  for (const [k, o] of A)
    if (!/^(length|rating|discount)$/.test(k))
      out.push({ kind: 'removed', label: o.label, before: o.value, words: `${o.label} is no longer shown` });
  if (a.records || b.records) {
    const key = (r: any) => (r.link ?? '') + '|' + (r.values.name ?? Object.values(r.values)[0] ?? '');
    const nameOf = (r: any) => String(r.values.name ?? Object.values(r.values)[0] ?? '').slice(0, 80);
    const R = new Map((a.records?.rows ?? []).map((r) => [key(r), r]));
    const byName = new Map((a.records?.rows ?? []).map((r) => [nameOf(r), r]));
    const one = b.records?.one ?? a.records?.one ?? 'item';
    const gone = new Set((a.records?.rows ?? []).map(nameOf));
    const added: any[] = [];
    for (const r of b.records?.rows ?? []) {
      const o = R.get(key(r)) ?? byName.get(nameOf(r));
      gone.delete(nameOf(r));
      if (!o) {
        added.push(r);
        continue;
      }
      for (const c of b.records!.columns) {
        const x = o.values[c.key] ?? '',
          y = r.values[c.key] ?? '';
        if (x === y || c.type === 'image' || c.type === 'rating' || c.label === 'Name') continue;
        const n = nameOf(r) + (one === 'plan' ? ' plan' : '');
        if (c.type === 'price') {
          const p = priceWords(n, x, y);
          if (p) out.push({ ...p, el: r.els[c.key] || r.el });
          continue;
        }
        if (noise(x) !== noise(y))
          out.push({
            kind: 'item',
            label: n,
            before: x,
            after: y,
            words: `${n}: ${c.label.toLowerCase()} ${!x ? `is now “${y.slice(0, 60)}”` : !y ? 'was removed' : `went from “${x.slice(0, 40)}” to “${y.slice(0, 40)}”`}`,
            el: r.els[c.key] || r.el,
          });
      }
    }
    for (const r of added.slice(0, 60))
      out.push({
        kind: 'added',
        label: nameOf(r),
        after: Object.values(r.values as Record<string, string>)
          .filter((v) => !/^https?:/.test(v))
          .slice(1, 4)
          .join(', '),
        words: `New ${one}: ${nameOf(r)}`,
        el: r.el,
      });
    for (const n of [...gone].slice(0, 60))
      out.push({ kind: 'removed', label: n, words: `${one[0].toUpperCase() + one.slice(1)} gone: ${n}` });
    return out;
  }
  if (!out.length || a.kind === 'article' || a.kind === 'guide' || a.kind === 'page' || a.kind === 'file' || a.kind === 'table') {
    let del: string[] = [];
    const flush = (add: string[]) => {
      const n = Math.max(del.length, add.length);
      for (let i = 0; i < n; i++) {
        const x = del[i],
          y = add[i];
        if (x && y && noise(x) === noise(y)) continue;
        if (out.some((c) => (y && c.after && y.includes(c.after)) || (!y && x && c.before && x.includes(c.before)))) continue;
        out.push({
          kind: x && y ? 'text' : y ? 'added' : 'removed',
          label: x && y ? 'Text' : y ? 'New text' : 'Removed text',
          before: x,
          after: y,
          words:
            x && y
              ? `Text changed: “${y.slice(0, 90)}${y.length > 90 ? '…' : ''}”`
              : y
                ? `New text: “${y.slice(0, 90)}${y.length > 90 ? '…' : ''}”`
                : `Text removed: “${x.slice(0, 90)}${x.length > 90 ? '…' : ''}”`,
        });
      }
      del = [];
    };
    for (const p of diffArrays(lines(a.plain), lines(b.plain)) as any[]) {
      if (p.removed) {
        if (del.length) flush([]);
        del = p.value;
      } else if (p.added) flush(p.value);
      else if (del.length) flush([]);
    }
    if (del.length) flush([]);
  }
  return out.slice(0, 120);
};
/** One line for a table or an alert. */
export const headline = (c: Change[]): string => {
  if (!c.length) return '';
  const order = { price: 0, stock: 1, added: 2, removed: 3, detail: 4, item: 5, text: 6, look: 7 } as const;
  const s = [...c].sort((x, y) => order[x.kind] - order[y.kind]);
  const same = c.filter((x) => x.kind === s[0].kind);
  if (c.length > 2 && same.length > 2 && s[0].kind === 'added' && /^New (?!text)/.test(s[0].words))
    return `${same.length} new ${/^New (\w+)/.exec(s[0].words)![1]}s`;
  return c.length === 1 ? s[0].words : `${s[0].words}, and ${plural(c.length - 1, 'more change')}`;
};

export type Rule = {
  when: 'any' | 'price_drop' | 'price_below' | 'price_any' | 'restock' | 'word' | 'new_items' | 'field' | 'look';
  value?: string;
  field?: string;
};
/** Does this change matter to the person who asked? */
export const matters = (c: Change[], r: Rule, before: PageData | null, after: PageData): Change[] => {
  const w = (r.value ?? '').toLowerCase().trim();
  if (r.when === 'any') return c;
  if (r.when === 'price_drop') return c.filter((x) => x.kind === 'price' && x.way === 'down');
  if (r.when === 'price_any') return c.filter((x) => x.kind === 'price');
  if (r.when === 'price_below') {
    const t = Number((r.value ?? '').replace(/[^\d.]/g, ''));
    return c.filter((x) => x.kind === 'price' && x.way === 'down' && (x.amount ?? Infinity) < t);
  }
  if (r.when === 'restock') return c.filter((x) => x.kind === 'stock' && x.words === 'Back in stock');
  if (r.when === 'new_items') return c.filter((x) => x.kind === 'added');
  if (r.when === 'field') return c.filter((x) => x.label.toLowerCase() === (r.field ?? '').toLowerCase());
  if (r.when === 'word') {
    const has = (d: PageData | null) => !!d && d.plain.toLowerCase().includes(w);
    return w && has(after) && !has(before) ? [{ kind: 'added', label: r.value!, after: '', words: `“${r.value}” is now on the page` }] : [];
  }
  return c.filter((x) => x.kind === 'look');
};

// Looks at pages again on a schedule and speaks up only when something that matters changed.
import { now } from './config.ts';
import { all, insert, json, newId, one, patch, settings, type Row } from './db.ts';
import { compare, headline, matters, type Change, type Rule } from './engine/compare.ts';
import { asStop, WORDS } from './engine/stop.ts';
import * as pages from './pages.ts';
import { notify } from './notify.ts';

export const EVERY: Record<number, string> = {
  15: 'Every 15 minutes',
  60: 'Every hour',
  360: 'Every 6 hours',
  1440: 'Every day',
  10080: 'Every week',
};
export const RULES: Record<Rule['when'], string> = {
  any: 'Anything changes',
  price_drop: 'The price drops',
  price_below: 'The price goes below',
  price_any: 'A price changes',
  restock: 'It’s back in stock',
  word: 'A word shows up',
  new_items: 'Something new is added',
  field: 'One detail changes',
  look: 'How it looks changes',
};
export const describe = (r: Rule) =>
  r.when === 'price_below'
    ? `The price goes below ${r.value}`
    : r.when === 'word'
      ? `“${r.value}” shows up`
      : r.when === 'field'
        ? `${r.field} changes`
        : RULES[r.when];

export const startWatch = async (o: {
  url?: string;
  page?: string;
  rule: Rule;
  every: number;
  name?: string;
  days?: number;
  key?: pages.Key;
}) => {
  const got = o.page ? null : await pages.get(o.url!, { key: o.key });
  const page = pages.pageById(o.page ?? got!.id);
  if (!page?.version_id) throw new Error('There’s nothing to compare with yet. Read the page first.');
  const id = newId('w');
  insert('watches', {
    id,
    page_id: page.id,
    name: o.name || page.title,
    what: 'page',
    rule: JSON.stringify(o.rule),
    every: o.every,
    state: 'on',
    next_at: now() + o.every * 60_000,
    last_at: page.read_at,
    ends_at: o.days ? now() + o.days * 86_400_000 : null,
    created: now(),
    base_version: page.version_id,
  });
  return id;
};
const kindOf = (c: Change[]) =>
  (c.some((x) => x.kind === 'price') ? 'price' : c.some((x) => x.kind === 'stock') ? 'stock' : 'change') as 'price' | 'stock' | 'change';
const looking = new Set<string>();
/** Looks once. Used by the schedule and by "Look now". */
export const look = async (id: string): Promise<{ changed: boolean; title?: string; change?: string; problem?: string }> => {
  const w = one('SELECT * FROM watches WHERE id=?', id);
  if (!w || looking.has(id)) return { changed: false };
  looking.add(id);
  const page = pages.pageById(w.page_id)!;
  const next = now() + w.every * 60_000;
  try {
    const got = await pages.get(page.url, { fresh: true, use: 'watch' });
    const before = pages.dataOf(w.base_version);
    const all_ = before ? compare(before, got.data) : [];
    const rule = json<Rule>(w.rule, { when: 'any' });
    const hit = matters(all_, rule, before, got.data);
    patch('watches', id, { last_at: now(), next_at: next, why: null, base_version: got.version });
    if (!hit.length) return { changed: false };
    const title = headline(hit);
    const cid = newId('c');
    insert('changes', {
      id: cid,
      watch_id: id,
      page_id: page.id,
      at: now(),
      title,
      detail: JSON.stringify(hit),
      before_id: w.base_version,
      after_id: got.version,
    });
    patch('pages', page.id, { note: title, note_level: 'change' });
    notify({
      kind: kindOf(hit),
      title: `${page.title}: ${title}`,
      body: hit
        .slice(1, 4)
        .map((h) => h.words)
        .join('. '),
      link: `/watching/changes/${cid}`,
      data: {
        page: page.url,
        changes: hit.slice(0, 20).map(({ kind, label, before, after, words }) => ({ kind, label, before, after, words })),
      },
    });
    return { changed: true, title, change: cid };
  } catch (e) {
    const x = asStop(e);
    if (x.reason === 'over_limit') {
      patch('watches', id, { why: 'over_limit', next_at: now() + 60 * 60_000 });
      return { changed: false, problem: x.reason };
    }
    const again = w.why === x.reason;
    const final = ['gone', 'refused', 'robots', 'sign_in', 'no_site', 'private_address'].includes(x.reason) && again;
    patch('watches', id, { why: x.reason, last_at: now(), next_at: next, ...(final ? { state: 'stopped' } : {}) });
    if (final)
      notify({
        kind: 'failed',
        title: `Stopped watching ${w.name}`,
        body: `${WORDS[x.reason].title}. It happened twice in a row.`,
        link: `/watching/${id}`,
      });
    return { changed: false, problem: x.reason };
  } finally {
    looking.delete(id);
  }
};
let busy = false;
export const lookDue = async () => {
  if (busy || settings().paused) return;
  busy = true;
  try {
    for (const w of all("SELECT * FROM watches WHERE state='on' AND ends_at IS NOT NULL AND ends_at<?", now()))
      patch('watches', w.id, { state: 'ended' });
    const due = all("SELECT id FROM watches WHERE state='on' AND next_at<=? ORDER BY next_at LIMIT 30", now());
    for (let i = 0; i < due.length; i += 4) await Promise.all(due.slice(i, i + 4).map((w) => look(w.id)));
  } finally {
    busy = false;
  }
};
export const watchRow = (w: Row) => {
  const rule = json<Rule>(w.rule, { when: 'any' });
  const last = one('SELECT id, at, title FROM changes WHERE watch_id=? ORDER BY at DESC LIMIT 1', w.id);
  return {
    ...w,
    rule,
    tells: describe(rule),
    often: EVERY[w.every] ?? `Every ${w.every} minutes`,
    problem: w.why ? WORDS[w.why as keyof typeof WORDS] : null,
    last,
  };
};
export const watches = () =>
  all(
    'SELECT w.*, p.url, p.host, p.icon, p.title page_title, p.kind FROM watches w JOIN pages p ON p.id=w.page_id ORDER BY w.created DESC',
  ).map(watchRow);

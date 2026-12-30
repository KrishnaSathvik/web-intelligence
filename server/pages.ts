// Reads pages and keeps them: saved copies, versions, history and the text index.
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { COUNT_SAMPLES, SAMPLE_GAP, CREDITS, DATA_DIR, LIMITS, now } from './config.ts';
import { hold, spend, type Use } from './credits.ts';
import { all, insert, json, newId, one, patch, run, settings, tx, type Row } from './db.ts';
import { dropCopy, hash, loadCopy, saveCopy, type Sheet } from './engine/copy.ts';
import { compare, headline } from './engine/compare.ts';
import { readFile } from './engine/files.ts';
import { checkUrl } from './engine/net.ts';
import { readPage, unlink, type ReadOptions } from './engine/read.ts';
import { robots } from './engine/robots.ts';
import { isSample } from './engine/sites.ts';
import { tidyUrl } from './engine/site.ts';
import { asStop, Stop } from './engine/stop.ts';
import type { PageData } from './engine/types.ts';

export type Key = { id: string; month_limit?: number | null; can?: string[]; sites?: string[] } | null;
/** Some keys may only touch certain sites. This is the one place that decides. */
export const within = (key: Key | undefined, url: string) => {
  if (!key?.sites?.length) return true;
  let h = '';
  try {
    h = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return false;
  }
  return key.sites.some((s) => {
    const t = s.replace(/^www\./, '');
    return h === t || h.endsWith(`.${t}`);
  });
};
export const mustBeWithin = (key: Key | undefined, url: string) => {
  if (!within(key, checkUrl(url).href)) throw new Stop('not_allowed', { detail: 'This key can only read certain sites' });
};
export type GetOptions = ReadOptions & {
  maxAge?: number;
  fresh?: boolean;
  key?: Key;
  job?: string;
  use?: Use['kind'];
  keep?: boolean;
  quiet?: boolean;
};
export type Got = { id: string; version: string; data: PageData; saved: boolean; credits: number; changed: string; page: Row };

// ---- being polite: a few requests at a time to each site, with a pause between them
const lanes = new Map<string, { busy: number; next: number; wait: (() => void)[] }>();
let plain = 0;
const queue: (() => void)[] = [];
const enter = async (host: string, gap: number) => {
  while (plain >= LIMITS.plainAtOnce) await new Promise<void>((r) => queue.push(r));
  plain++;
  const l = lanes.get(host) ?? { busy: 0, next: 0, wait: [] };
  lanes.set(host, l);
  while (l.busy >= LIMITS.perSiteAtOnce) await new Promise<void>((r) => l.wait.push(r));
  l.busy++;
  const t = Date.now(),
    at = Math.max(t, l.next);
  l.next = at + gap;
  if (at > t) await new Promise((r) => setTimeout(r, at - t));
  return () => {
    l.busy--;
    plain--;
    l.wait.shift()?.();
    queue.shift()?.();
    if (!l.busy && !l.wait.length && lanes.size > 400) lanes.delete(host);
  };
};
export const lanesNow = () => ({
  working: plain,
  waiting: queue.length + [...lanes.values()].reduce((a, l) => a + l.wait.length, 0),
  sites: [...lanes].filter(([, l]) => l.busy).map(([h, l]) => ({ host: h, busy: l.busy, waiting: l.wait.length })),
});

const side = (id: string, ext: string) => path.join(DATA_DIR, 'copies', `${id.replace(/[^\w-]/g, '')}.${ext}.gz`);
export const savedHtml = (v: string) => (fs.existsSync(side(v, 'src')) ? gunzipSync(fs.readFileSync(side(v, 'src'))).toString('utf8') : '');
export const savedRaw = (v: string) => (fs.existsSync(side(v, 'raw')) ? gunzipSync(fs.readFileSync(side(v, 'raw'))).toString('utf8') : '');
export const savedSheets = (v: string): Sheet[] =>
  fs.existsSync(side(v, 'css')) ? json(gunzipSync(fs.readFileSync(side(v, 'css'))).toString('utf8'), []) : [];
export const picturePath = (v: string, kind: string) =>
  path.join(DATA_DIR, 'pictures', `${v.replace(/[^\w-]/g, '')}-${kind.replace(/[^\w]/g, '')}.jpg`);
export const filePath = (id: string) => path.join(DATA_DIR, 'files', id.replace(/[^\w-]/g, ''));
export { loadCopy };

/** Splits text into passages people and AI tools can search and quote. */
export const passages = (d: PageData): { heading: string; text: string; place: string }[] => {
  const out: { heading: string; text: string; place: string }[] = [];
  const put = (heading: string, place: string, t: string) => {
    const x = t.trim();
    if (x.length > 1) out.push({ heading, text: x, place });
  };
  const cut = (text: string, place: (i: number) => string) => {
    let h = d.title,
      buf = '',
      i = 0;
    for (const b of text.split(/\n{2,}/)) {
      const m = /^#{1,6}\s+(.+)$/.exec(b.trim());
      if (m) {
        put(h, place(i), buf);
        buf = '';
        h = m[1].replace(/[*_`]/g, '');
        i++;
        continue;
      }
      if (buf.length + b.length > 1100) {
        put(h, place(i), buf);
        buf = buf.length > 200 && !b.startsWith('|') ? `${buf.slice(-120).replace(/^\S*\s/, '')}\n\n` : '';
      }
      buf += `${b.slice(0, 4000)}\n\n`;
    }
    put(h, place(i), buf);
  };
  if (d.file?.pages?.length) for (const p of d.file.pages) cut(p.text, () => `page-${p.n}`);
  else cut(unlink(d.text, ''), () => '');
  if (d.records && !d.details.length)
    for (let i = 0; i < d.records.rows.length; i += 12)
      put(
        d.title,
        d.records.rows[i].el,
        d.records.rows
          .slice(i, i + 12)
          .map((r) =>
            d
              .records!.columns.filter((c) => c.type !== 'image')
              .map((c) => (r.values[c.key] ? `${c.label}: ${r.values[c.key].replace(/\n/g, ', ')}` : ''))
              .filter(Boolean)
              .join('. '),
          )
          .join('\n'),
      );
  if (d.details.length) put(d.title, '', d.details.map((x) => `${x.label}: ${x.value}`).join('\n'));
  return out.slice(0, 3000);
};
const index = (id: string, d: PageData) => {
  run('DELETE FROM passages WHERE page_id=?', id);
  for (const p of passages(d)) insert('passages', { ...p, page_id: id });
};
/** The part of a page that counts as "the same". Times and counters don't. */
const print = (d: PageData) =>
  hash(
    JSON.stringify([
      d.title,
      d.details.map((x) => [x.key, x.value]),
      d.records?.rows.map((r) => r.values),
      d.plain.replace(/\d+\s*(seconds?|minutes?|hours?)\s+ago/gi, ''),
    ]),
  );

export const dataOf = (v: string): PageData | null => {
  const r = one('SELECT data FROM versions WHERE id=?', v);
  return r ? json(r.data, null as any) : null;
};
export const pageByUrl = (u: string) => one('SELECT * FROM pages WHERE url=?', tidyUrl(checkUrl(u).href));
export const pageById = (id: string) => one('SELECT * FROM pages WHERE id=?', id);
export const save = (
  url: string,
  r: {
    data: PageData;
    copy?: string;
    html?: string;
    raw?: string;
    sheets?: Sheet[];
    etag?: string;
    modified?: string;
    shots?: any;
    file?: Buffer;
  },
  o: { job?: string; sample?: boolean; type?: string } = {},
): { id: string; version: string; changed: string; page: Row } => {
  const at = now();
  const d = r.data;
  const old = one('SELECT * FROM pages WHERE url=?', url);
  const id = old?.id ?? newId('p');
  const h = print(d);
  const last = old?.version_id ? one('SELECT * FROM versions WHERE id=?', old.version_id) : undefined;
  let version = last?.id as string;
  let changed = '';
  const before = last ? json<PageData>(last.data, null as any) : null;
  const isNew = !last || last.hash !== h;
  if (isNew) {
    version = newId('v');
    if (before) changed = headline(compare(before, d));
  }
  tx(() => {
    const row = {
      url,
      host: d.host,
      type: o.type ?? (d.kind === 'file' ? 'file' : 'page'),
      kind: d.kind,
      title: d.title,
      inside: d.inside,
      state: 'ok',
      reason: null,
      icon: d.icon,
      read_at: at,
      sample: o.sample ?? false,
      note: changed || (old?.note && old.note_level === 'change' && at - (old.read_at ?? 0) < 86_400_000 ? old.note : null),
      note_level: changed || (old?.note && old.note_level === 'change' && at - (old.read_at ?? 0) < 86_400_000) ? 'change' : null,
    };
    if (old) patch('pages', id, { ...row, version_id: version });
    else insert('pages', { id, ...row, version_id: null, created: at, job_id: o.job ?? null });
    if (isNew) {
      insert('versions', {
        id: version,
        page_id: id,
        at,
        hash: h,
        data: JSON.stringify(d),
        copy: r.copy ? 1 : 0,
        etag: r.etag ?? null,
        modified: r.modified ?? null,
      });
    } else
      run(
        'UPDATE versions SET data=?, etag=?, modified=?, copy=MAX(copy,?) WHERE id=?',
        JSON.stringify({ ...d, pictures: d.pictures ?? before?.pictures, network: d.network ?? before?.network }),
        r.etag ?? null,
        r.modified ?? null,
        r.copy ? 1 : 0,
        version,
      );
    patch('pages', id, { version_id: version });
    index(id, d);
  });
  if (r.file) fs.writeFileSync(filePath(id), r.file);
  if (r.copy) saveCopy(version, r.copy);
  if (r.html) fs.writeFileSync(side(version, 'src'), gzipSync(r.html));
  if (r.raw && r.raw !== r.html) fs.writeFileSync(side(version, 'raw'), gzipSync(r.raw));
  if (r.sheets?.length) fs.writeFileSync(side(version, 'css'), gzipSync(JSON.stringify(r.sheets)));
  if (r.shots) {
    const p: any = { ...(d.pictures ?? {}) };
    for (const k of ['desktop', 'phone'] as const)
      if (r.shots[k]) {
        fs.writeFileSync(picturePath(version, k), r.shots[k]);
        p[k] = `/api/pages/${id}/picture/${k}?v=${version}`;
      }
    (r.shots.steps ?? []).forEach((b: Buffer, i: number) => fs.writeFileSync(picturePath(version, `step${i}`), b));
    if (r.shots.steps?.length) p.steps = r.shots.steps.length;
    if (Object.keys(p).length) {
      d.pictures = p;
      run('UPDATE versions SET data=? WHERE id=?', JSON.stringify(d), version);
    }
  }
  return { id, version, changed, page: pageById(id)! };
};
export const removePage = (id: string) => {
  for (const v of all('SELECT id FROM versions WHERE page_id=?', id)) {
    dropCopy(v.id);
    for (const e of ['src', 'raw', 'css']) fs.rmSync(side(v.id, e), { force: true });
    for (const k of ['desktop', 'phone', 'step0', 'step1', 'step2', 'step3']) fs.rmSync(picturePath(v.id, k), { force: true });
  }
  fs.rmSync(filePath(id), { force: true });
  run('DELETE FROM passages WHERE page_id=?', id);
  run('DELETE FROM pages WHERE id=?', id);
};

const going = new Map<string, Promise<Got>>();
export const get = (raw: string, o: GetOptions = {}): Promise<Got> => {
  const u = checkUrl(raw);
  const url = tidyUrl(u.href);
  mustBeWithin(o.key, u.href);
  // Two people asking for the same page at the same moment share one request.
  const k = JSON.stringify([url, o.way, o.browser, !!o.fresh, o.keep]);
  const live = going.get(k);
  if (live) return live;
  const p = doGet(url, o).finally(() => going.delete(k));
  going.set(k, p);
  return p;
};
const doGet = async (url: string, o: GetOptions): Promise<Got> => {
  const s = settings();
  const sample = isSample(new URL(url).hostname);
  const old = one('SELECT * FROM pages WHERE url=?', url);
  // If something had to be pressed to see this page, press it again. Otherwise the next look compares two different things.
  if (o.fresh && old?.version_id && !o.way && !o.browser?.steps) {
    const steps = dataOf(old.version_id)?.how.pressed;
    if (steps?.length) o = { ...o, browser: { ...o.browser, steps } };
  }
  const special = !!(o.browser?.steps?.length || o.browser?.pictures?.length || o.browser?.network);
  const maxAge = (o.maxAge ?? s.savedCopyMinutes) * 60_000;
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (old?.version_id && old.state === 'ok' && !o.fresh && !special && now() - old.read_at < maxAge) {
    const data = dataOf(old.version_id);
    if (data) {
      if (!o.quiet)
        spend({
          kind: o.use ?? 'page',
          name: old.title,
          what: 'Opened your saved copy',
          credits: 0,
          page_id: old.id,
          job_id: o.job,
          key_id: o.key?.id,
          host,
          how: 'saved',
          ms: 0,
          saved: sample ? 0 : CREDITS.page,
        });
      return {
        id: old.id,
        version: old.version_id,
        data: { ...data, how: { ...data.how, way: 'saved' } },
        saved: true,
        credits: 0,
        changed: '',
        page: old,
      };
    }
  }
  const cost = sample && !COUNT_SAMPLES ? 0 : CREDITS.page;
  hold(cost, o.key)(); // says no right away when there's nothing left
  let release = () => {};
  const rules = o.followRobots ?? s.followRobots;
  const habit = one('SELECT * FROM site_habits WHERE host=?', host);
  const last =
    old?.version_id && old.state === 'ok' && !special && o.way !== 'browser'
      ? one('SELECT etag,modified FROM versions WHERE id=?', old.version_id)
      : undefined;
  let leave: (() => void) | null = null;
  const t0 = performance.now();
  try {
    const gap = sample ? SAMPLE_GAP.ms : Math.max(LIMITS.perSiteGapMs, rules ? (await robots(url)).delay * 1000 : 0);
    leave = await enter(host, gap);
    if (o.signal?.aborted) throw new Stop('cancelled');
    // Set the credit aside only once it's this page's turn, so pages still in line don't use up the limit.
    release = hold(cost, o.key);
    const r = await readPage(url, {
      ...o,
      followRobots: rules,
      language: o.language || s.language,
      etag: last?.etag,
      modified: last?.modified,
      expectBrowser: !!habit?.browser && (o.way ?? 'auto') === 'auto',
    });
    const ms = Math.round(performance.now() - t0);
    if (r.unchanged && old) {
      patch('pages', old.id, { read_at: now() });
      const data = dataOf(old.version_id)!;
      if (!o.quiet)
        spend({
          kind: o.use ?? 'page',
          name: old.title,
          what: 'Asked again. Nothing had changed',
          credits: 0,
          page_id: old.id,
          job_id: o.job,
          key_id: o.key?.id,
          host,
          how: 'plain',
          ms,
          saved: cost,
        });
      return {
        id: old.id,
        version: old.version_id,
        data: { ...data, how: { ...data.how, unchanged: true } },
        saved: false,
        credits: 0,
        changed: '',
        page: pageById(old.id)!,
      };
    }
    run(
      'INSERT INTO site_habits(host,browser,plain_ok,plain_thin,ms,at) VALUES(?,?,?,?,?,?) ON CONFLICT(host) DO UPDATE SET browser=excluded.browser, plain_ok=plain_ok+excluded.plain_ok, plain_thin=plain_thin+excluded.plain_thin, ms=excluded.ms, at=excluded.at',
      host,
      r.data.how.way === 'browser' && !special && o.way !== 'browser' ? 1 : 0,
      r.data.how.way === 'plain' ? 1 : 0,
      r.data.how.thin || r.data.how.way === 'browser' ? 1 : 0,
      ms,
      now(),
    );
    if (o.keep === false) {
      spend({
        kind: o.use ?? 'page',
        name: host,
        what: 'Read 1 page without keeping it',
        credits: cost,
        job_id: o.job,
        key_id: o.key?.id,
        host,
        how: r.data.how.way,
        ms,
      });
      return { id: '', version: '', data: r.data, saved: false, credits: cost, changed: '', page: {} };
    }
    const saved = save(url, r, { job: o.job, sample });
    spend({
      kind: o.use ?? 'page',
      name: r.data.title,
      what: o.use === 'watch' ? 'Looked for changes' : 'Read the page',
      credits: cost,
      page_id: saved.id,
      job_id: o.job,
      key_id: o.key?.id,
      host,
      how: r.data.how.way,
      ms,
    });
    return { ...saved, data: r.data, saved: false, credits: cost };
  } catch (e) {
    const x = asStop(e);
    if (x.reason === 'cancelled' || x.reason === 'over_limit') throw x;
    const ms = Math.round(performance.now() - t0);
    let id = old?.id;
    if (o.keep !== false) {
      if (old)
        patch('pages', old.id, {
          state: 'failed',
          reason: x.reason,
          note: null,
          note_level: null,
          ...(old.version_id ? {} : { read_at: now() }),
        });
      else {
        id = newId('p');
        insert('pages', {
          id,
          url,
          host,
          type: 'page',
          title: `${host}${new URL(url).pathname === '/' ? '' : new URL(url).pathname}`,
          inside: 'Nothing',
          state: 'failed',
          reason: x.reason,
          read_at: now(),
          created: now(),
          job_id: o.job ?? null,
          sample,
        });
      }
    }
    spend({
      kind: o.use ?? 'page',
      name: old?.title ?? host,
      what: 'Couldn’t read it',
      credits: 0,
      page_id: id,
      job_id: o.job,
      key_id: o.key?.id,
      host,
      how: x.reason,
      ms,
      ok: false,
    });
    (x as any).pageId = id;
    throw x;
  } finally {
    release();
    leave?.();
  }
};
export const addFile = async (name: string, type: string, body: Buffer, o: { key?: Key; sample?: boolean } = {}) => {
  const release = hold(o.sample ? 0 : CREDITS.page, o.key);
  try {
    const t = performance.now();
    const f = await readFile(body, name, type);
    const url = `file:${hash(body.toString('base64')).slice(0, 16)}/${name}`;
    const ms = Math.round(performance.now() - t);
    const data: PageData = {
      ...f,
      url,
      how: {
        way: 'file',
        why: 'You added this file',
        ms,
        bytes: body.length,
        hops: [],
        robots: 'off',
        steps: [{ what: `Opened the ${f.file!.format} file`, ms }],
      },
    };
    const s = save(url, { data }, { type: 'file' });
    fs.writeFileSync(filePath(s.id), body);
    spend({
      kind: 'file',
      name: f.title,
      what: 'Read 1 file',
      credits: o.sample ? 0 : CREDITS.page,
      page_id: s.id,
      key_id: o.key?.id,
      how: 'file',
      ms,
    });
    return { ...s, data, saved: false, credits: CREDITS.page };
  } finally {
    release();
  }
};

export const findPassages = (q: string, o: { collection?: string; count?: number; kind?: string; key?: Key } = {}): Row[] => {
  if (o.key?.sites?.length)
    return findPassages(q, { ...o, key: null, count: 400 })
      .filter((r) => within(o.key, r.url))
      .slice(0, o.count ?? 20);
  const words =
    q
      .normalize('NFKC')
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((w) => !/^(the|a|an|of|to|in|on|is|are|was|for|and|or|what|which|who|how|do|does|did|can|with|it|its|at|by|be)$/i.test(w))
      .slice(0, 14) ?? [];
  if (!words.length) return [];
  const n = o.count ?? 20;
  const go = (m: string) =>
    all(
      `SELECT p.page_id, p.heading, p.text, p.place, snippet(passages,0,'\u0001','\u0002','…',28) bit, bm25(passages,1.0,2.5) score, g.title, g.url, g.host, g.icon, g.kind, g.inside, g.read_at, g.type FROM passages p JOIN pages g ON g.id=p.page_id ${o.collection ? 'JOIN collection_items c ON c.page_id=g.id AND c.collection_id=?' : ''} WHERE passages MATCH ? ${o.kind ? 'AND g.kind=?' : ''} ORDER BY score LIMIT ?`,
      ...[...(o.collection ? [o.collection] : []), m, ...(o.kind ? [o.kind] : []), n],
    );
  const esc = (w: string) => `"${w.replace(/"/g, '')}"`;
  const strict = go(words.map((w) => `${esc(w)}*`).join(' AND '));
  if (strict.length >= Math.min(4, n)) return strict;
  const seen = new Set(strict.map((r) => r.page_id + r.text));
  return [...strict, ...go(words.map((w) => `${esc(w)}*`).join(' OR ')).filter((r) => !seen.has(r.page_id + r.text))].slice(0, n);
};
/** Price history: every price we saw, with the day we first saw it. */
export const prices = (id: string) => {
  const o: { at: number; amount: number; currency: string; version: string }[] = [];
  for (const v of all('SELECT id, at, data FROM versions WHERE page_id=? ORDER BY at', id)) {
    const p = json<PageData>(v.data, null as any)?.details.find((d) => d.key === 'price')?.data as any;
    if (p && (!o.length || o.at(-1)!.amount !== p.amount)) o.push({ at: v.at, ...p, version: v.id });
  }
  return o;
};

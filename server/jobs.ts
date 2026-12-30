// Longer work: reading many links or a whole site. It can be paused, resumed, stopped, retried, and it survives a restart.
import { now } from './config.ts';
import { all, insert, json, newId, one, patch, run, settings, tx, type Row } from './db.ts';
import { asStop, passing, WORDS, type Reason } from './engine/stop.ts';
import { mapSite, matches, sameSite, tidyUrl } from './engine/site.ts';
import { pick, type Field } from './engine/pick.ts';
import { robots } from './engine/robots.ts';
import { checkUrl } from './engine/net.ts';
import { plural } from './engine/values.ts';
import { notify } from './notify.ts';
import * as pages from './pages.ts';

export type JobInput = {
  urls?: string[];
  url?: string;
  max?: number;
  depth?: number;
  keep?: string[];
  skip?: string[];
  subs?: boolean;
  way?: 'auto' | 'plain' | 'browser';
  fresh?: boolean;
  fields?: Field[];
  collection?: string;
  cap?: number;
  followRobots?: boolean;
};
const AT_ONCE = 4;
const active = new Map<string, AbortController>();
const listeners = new Set<(id: string) => void>();
/** Screens listen here so they can move while the work does. */
export const onJob = (f: (id: string) => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
const tell = (id: string) => {
  for (const f of listeners) f(id);
};

const addItem = (job: string, url: string, depth = 0) =>
  Number(run('INSERT OR IGNORE INTO job_items(job_id,url,depth,state) VALUES(?,?,?,?)', job, url, depth, 'waiting').changes);
const count = (id: string) => {
  const c = Object.fromEntries(all('SELECT state, COUNT(*) n FROM job_items WHERE job_id=? GROUP BY state', id).map((r) => [r.state, r.n]));
  const done = (c.done ?? 0) + (c.failed ?? 0) + (c.skipped ?? 0);
  return {
    done,
    ok: c.done ?? 0,
    failed: c.failed ?? 0,
    skipped: c.skipped ?? 0,
    waiting: c.waiting ?? 0,
    working: c.working ?? 0,
    total: Object.values(c).reduce((a: number, b: any) => a + b, 0) as number,
  };
};
const refresh = (id: string) => {
  const c = count(id);
  const credits = one('SELECT COALESCE(SUM(credits),0) n FROM usage WHERE job_id=?', id)!.n;
  patch('jobs', id, { done: c.done, total: c.total, failed: c.failed, credits });
  tell(id);
};

export const startMany = (input: JobInput, o: { title?: string; key?: pages.Key; parent?: string } = {}): string => {
  const id = newId('job');
  const good: string[] = [],
    bad: { url: string; reason: Reason }[] = [];
  for (const raw of input.urls ?? []) {
    const t = raw.trim();
    if (!t) continue;
    try {
      good.push(tidyUrl(checkUrl(t).href));
    } catch (e) {
      bad.push({ url: t.slice(0, 500), reason: asStop(e).reason });
    }
  }
  tx(() => {
    insert('jobs', {
      id,
      type: 'bulk',
      title: o.title ?? plural(new Set(good).size + bad.length, 'link'),
      input: JSON.stringify({ ...input, urls: undefined }),
      state: 'waiting',
      created: now(),
      key_id: o.key?.id,
      parent: o.parent,
    });
    for (const u of new Set(good)) addItem(id, u);
    for (const b of bad)
      run('INSERT OR IGNORE INTO job_items(job_id,url,depth,state,reason) VALUES(?,?,0,?,?)', id, b.url, 'failed', b.reason);
  });
  refresh(id);
  kick();
  return id;
};
export const startSite = (input: JobInput, o: { key?: pages.Key; parent?: string } = {}): string => {
  const u = checkUrl(input.url!);
  const id = newId('job');
  insert('jobs', {
    id,
    type: 'site',
    title: u.hostname.replace(/^www\./, ''),
    input: JSON.stringify({ ...input, url: u.href }),
    state: 'waiting',
    created: now(),
    key_id: o.key?.id,
    parent: o.parent,
  });
  refresh(id);
  kick();
  return id;
};

export const pause = (id: string) => {
  const j = one('SELECT state FROM jobs WHERE id=?', id);
  if (j && ['waiting', 'running'].includes(j.state)) {
    patch('jobs', id, { state: 'paused', why: 'you' });
    active.get(id)?.abort('pause');
    tell(id);
  }
};
export const resume = (id: string) => {
  const j = one('SELECT state FROM jobs WHERE id=?', id);
  if (j?.state === 'paused') {
    patch('jobs', id, { state: 'waiting', why: null });
    tell(id);
    kick();
  }
};
export const cancel = (id: string) => {
  const j = one('SELECT state FROM jobs WHERE id=?', id);
  if (j && ['waiting', 'running', 'paused'].includes(j.state)) {
    patch('jobs', id, { state: 'stopped', why: 'you', finished: now() });
    active.get(id)?.abort('stop');
    run("UPDATE job_items SET state='skipped', reason='cancelled' WHERE job_id=? AND state IN ('waiting','working')", id);
    refresh(id);
  }
};
export const retry = (id: string, item?: number) => {
  const n = Number(
    run(
      `UPDATE job_items SET state='waiting', reason=NULL, tries=0, after=0 WHERE job_id=? AND state='failed'${item ? ' AND id=?' : ''}`,
      ...(item ? [id, item] : [id]),
    ).changes,
  );
  const j = one('SELECT state FROM jobs WHERE id=?', id);
  if (n && j && ['done', 'stopped', 'failed'].includes(j.state)) patch('jobs', id, { state: 'waiting', why: null, finished: null });
  refresh(id);
  kick();
  return n;
};
/** Called when a limit is raised: work that stopped for that reason carries on. */
export const resumeLimited = () => {
  for (const j of all("SELECT id FROM jobs WHERE state='paused' AND why='over_limit'")) resume(j.id);
};
export const removeJob = (id: string) => {
  cancel(id);
  run('DELETE FROM jobs WHERE id=?', id);
};

export const job = (id: string) => {
  const j = one('SELECT * FROM jobs WHERE id=?', id);
  if (!j) return null;
  return { ...j, input: json(j.input, {}), result: json(j.result, null), counts: count(id) } as Row;
};
export const items = (id: string, o: { state?: string; limit?: number; offset?: number } = {}) =>
  all(
    `SELECT i.id, i.url, i.depth, i.state, i.reason, i.page_id, i.tries, p.title, p.inside, p.kind, p.icon, p.version_id FROM job_items i LEFT JOIN pages p ON p.id=i.page_id WHERE i.job_id=? ${o.state ? 'AND i.state=?' : ''} ORDER BY CASE i.state WHEN 'working' THEN 0 WHEN 'waiting' THEN 2 ELSE 1 END, i.id LIMIT ? OFFSET ?`,
    ...(o.state ? [id, o.state] : [id]),
    o.limit ?? 200,
    o.offset ?? 0,
  ).map((r) => ({ ...r, words: r.reason ? WORDS[r.reason as Reason] : null }));

/** The rows a job collected, one table for all of its pages. */
export const rowsOf = (id: string): { head: string[]; rows: Record<string, unknown>[] } => {
  const j = job(id);
  if (!j) return { head: [], rows: [] };
  const fields: Field[] = j.input.fields ?? [];
  const rows: Record<string, unknown>[] = [];
  const list = all(
    "SELECT i.url, i.meta, p.version_id, p.title, p.kind, p.inside FROM job_items i JOIN pages p ON p.id=i.page_id WHERE i.job_id=? AND i.state='done' ORDER BY i.id",
    id,
  );
  if (fields.length)
    for (const i of list) {
      const m = json<any>(i.meta, {});
      if (m.rows) rows.push(...m.rows.map((r: any) => ({ ...r, Page: i.url })));
      else rows.push({ ...m.values, Page: i.url });
    }
  else {
    // Pages of the same kind make a useful table. A mix gets one plain row for each page.
    const kinds = new Map<string, number>();
    for (const i of list) kinds.set(i.kind, (kinds.get(i.kind) ?? 0) + 1);
    const main = ['product', 'article', 'jobs', 'recipe', 'event', 'business'].find(
      (k) => (kinds.get(k) ?? 0) >= Math.max(2, list.length / 2),
    );
    for (const i of list) {
      const d = main || list.length === 1 ? pages.dataOf(i.version_id) : null;
      if (main ? i.kind !== main : false) continue;
      if (d?.records && !d.details.length) {
        for (const r of d.records.rows)
          rows.push({
            ...Object.fromEntries(
              d.records.columns.filter((c) => c.type !== 'image').map((c) => [c.label, (r.values[c.key] ?? '').replace(/\n/g, ', ')]),
            ),
            Page: i.url,
          });
      } else if (d)
        rows.push({
          ...(d.details.some((x) => /^(name|title)$/i.test(x.label)) ? {} : { Name: d.title }),
          ...Object.fromEntries(
            d.details
              .filter((x) => x.key !== 'length')
              .slice(0, 14)
              .map((x) => [x.label, x.value]),
          ),
          Page: i.url,
        });
      else rows.push({ Title: i.title, 'What’s inside': i.inside, Page: i.url });
    }
  }
  const head = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((h) => h !== 'Page');
  return { head: [...head, 'Page'], rows };
};

const keyOf = (id?: string | null): pages.Key => {
  if (!id) return null;
  const k = one('SELECT * FROM keys WHERE id=?', id);
  return k ? { id: k.id, month_limit: k.month_limit, can: json(k.can, []), sites: json(k.sites, []) } : null;
};

const work = async (j: Row) => {
  const id: string = j.id;
  const stop = new AbortController();
  active.set(id, stop);
  const input = json<JobInput>(j.input, {});
  const key = keyOf(j.key_id);
  const max = Math.min(input.max ?? 100, 2000);
  try {
    if (j.type === 'site' && !j.total) {
      // First the site's own list of pages, then whatever its links lead to.
      const m = await mapSite(input.url!, {
        max,
        subs: input.subs,
        keep: input.keep,
        skip: input.skip,
        followRobots: input.followRobots ?? settings().followRobots,
        signal: stop.signal,
      });
      const start = tidyUrl(checkUrl(input.url!).href);
      const list = [start, ...m.pages.map((p) => p.url).filter((u) => u !== start)]
        .filter((u, i) => i === 0 || new URL(u).pathname.split('/').filter(Boolean).length <= (input.depth ?? 9))
        .slice(0, max);
      tx(() => {
        for (const u of list) addItem(id, u, new URL(u).pathname.split('/').filter(Boolean).length);
      });
      refresh(id);
    }
    const one_ = async (it: Row) => {
      patch('job_items', it.id, { state: 'working' });
      tell(id);
      // Working out a page keeps the computer busy. Let clicks like Pause through between pages.
      await new Promise((r) => setImmediate(r));
      try {
        const got = await pages.get(it.url, {
          way: input.way,
          fresh: input.fresh,
          key,
          job: id,
          use: j.type === 'site' ? 'site' : 'page',
          signal: stop.signal,
          followRobots: input.followRobots,
        });
        let meta: string | null = null;
        if (input.fields?.length) {
          const p = pick(pages.savedHtml(got.version), got.data, input.fields);
          meta = JSON.stringify(
            p.rows
              ? { rows: p.rows }
              : {
                  values: Object.fromEntries(p.picked.map((x) => [x.name, x.shown])),
                  missing: p.picked.filter((x) => x.sure === 'missing').map((x) => x.name),
                },
          );
        }
        if (one('SELECT state FROM job_items WHERE id=?', it.id)?.state === 'working')
          patch('job_items', it.id, { state: 'done', page_id: got.id, reason: null, meta });
        if (input.collection && got.id)
          run('INSERT OR IGNORE INTO collection_items(collection_id,page_id,added) VALUES(?,?,?)', input.collection, got.id, now());
        if (j.type === 'site' && count(id).total < max) {
          const rules = await robots(it.url);
          tx(() => {
            let left = max - count(id).total;
            for (const l of got.data.links) {
              if (left <= 0) break;
              if (!l.inside || !sameSite(l.url, input.url!, input.subs)) continue;
              const u = tidyUrl(l.url);
              const p = new URL(u).pathname;
              if (
                /\.(jpe?g|png|gif|svg|webp|ico|css|js|zip|mp4|mp3|xml|json)$/i.test(p) ||
                p.split('/').filter(Boolean).length > (input.depth ?? 9) ||
                (input.skip?.length && matches(u, input.skip)) ||
                (input.keep?.length && !matches(u, input.keep)) ||
                !rules.allowed(u)
              )
                continue;
              left -= addItem(id, u, (it.depth ?? 0) + 1);
            }
          });
        }
      } catch (e) {
        const x = asStop(e);
        const state = one('SELECT state FROM jobs WHERE id=?', id)?.state;
        if (!state) return;
        if (x.reason === 'unknown') console.error('[job]', (e as any)?.stack ?? e);
        if (state !== 'running') {
          if (state !== 'stopped') patch('job_items', it.id, { state: 'waiting' });
          return;
        }
        if (x.reason === 'over_limit') {
          patch('job_items', it.id, { state: 'waiting' });
          patch('jobs', id, { state: 'paused', why: 'over_limit' });
          return;
        }
        if (passing(x.reason) && it.tries < 2)
          patch('job_items', it.id, {
            state: 'waiting',
            tries: it.tries + 1,
            after: Date.now() + Math.max((x.retryAfter ?? 0) * 1000, 1500 * 3 ** it.tries),
          });
        else patch('job_items', it.id, { state: 'failed', reason: x.reason, tries: it.tries + 1, page_id: (x as any).pageId ?? null });
      } finally {
        refresh(id);
      }
    };
    const going = new Set<Promise<void>>();
    for (;;) {
      if (one('SELECT state FROM jobs WHERE id=?', id)?.state !== 'running') break;
      if (
        input.cap &&
        one('SELECT COALESCE(SUM(credits),0) n FROM usage WHERE job_id=?', id)!.n + going.size >= input.cap &&
        one("SELECT 1 x FROM job_items WHERE job_id=? AND state='waiting'", id)
      ) {
        await Promise.all(going);
        if (one('SELECT COALESCE(SUM(credits),0) n FROM usage WHERE job_id=?', id)!.n >= input.cap) {
          run("UPDATE job_items SET state='skipped', reason='over_limit' WHERE job_id=? AND state='waiting'", id);
          patch('jobs', id, { why: 'cap' });
        }
      }
      const next =
        going.size < AT_ONCE
          ? one("SELECT * FROM job_items WHERE job_id=? AND state='waiting' AND after<=? ORDER BY id LIMIT 1", id, Date.now())
          : undefined;
      if (next) {
        const p = one_(next).finally(() => going.delete(p));
        going.add(p);
        continue;
      }
      if (going.size) {
        await Promise.race(going);
        continue;
      }
      const later = one("SELECT MIN(after) t FROM job_items WHERE job_id=? AND state='waiting'", id)?.t;
      if (later === null || later === undefined) break;
      await new Promise((r) => {
        const t = setTimeout(r, Math.max(50, later - Date.now()));
        stop.signal.addEventListener(
          'abort',
          () => {
            clearTimeout(t);
            r(null);
          },
          { once: true },
        );
      });
    }
    await Promise.all(going);
    if (one('SELECT state FROM jobs WHERE id=?', id)?.state === 'running') {
      const c = count(id);
      const failed = c.ok === 0 && c.failed > 0;
      patch('jobs', id, { state: failed ? 'failed' : 'done', finished: now() });
      refresh(id);
      if (!j.parent && c.total > 1)
        notify(
          failed
            ? {
                kind: 'failed',
                title: `Couldn’t read ${j.title}`,
                body: `None of the ${plural(c.total, 'page')} could be read.`,
                link: `/jobs/${id}`,
              }
            : {
                kind: 'done',
                title: `Finished reading ${j.title}`,
                body: `${plural(c.ok, 'page')} read${c.failed ? `, ${c.failed} couldn’t be read` : ''}.`,
                link: `/jobs/${id}`,
              },
        );
    }
  } catch (e) {
    const x = asStop(e);
    if (one('SELECT state FROM jobs WHERE id=?', id)?.state === 'running') {
      patch('jobs', id, { state: 'failed', why: x.reason, finished: now() });
      notify({ kind: 'failed', title: `Couldn’t read ${j.title}`, body: x.message, link: `/jobs/${id}` });
    }
  } finally {
    active.delete(id);
    tell(id);
    setImmediate(kick);
  }
};
/** Starts waiting work, two jobs at a time. */
export const kick = () => {
  if (settings().paused) return;
  for (const j of all("SELECT * FROM jobs WHERE state='waiting' AND type IN ('bulk','site') ORDER BY priority DESC, created LIMIT 5")) {
    if (active.size >= 2) return;
    if (active.has(j.id)) continue;
    patch('jobs', j.id, { state: 'running', started: j.started ?? now(), why: null });
    void work({ ...j, state: 'running' });
  }
};
/** After a restart, half-done work goes back in line. */
export const recover = () => {
  run("UPDATE job_items SET state='waiting' WHERE state='working'");
  run("UPDATE jobs SET state='waiting' WHERE state='running' AND type IN ('bulk','site')");
  run("UPDATE jobs SET state='failed', why='unknown', finished=? WHERE state='running'", now());
  run("UPDATE answers SET state='failed', why='cancelled' WHERE state='running'");
  kick();
};
export const settled = (id: string, ms = 120_000) =>
  new Promise<Row>((ok) => {
    const done = () => {
      const j = job(id);
      return !j || ['done', 'failed', 'stopped', 'paused'].includes(j.state) ? j : null;
    };
    const j = done();
    if (j) return ok(j);
    const off = onJob((x) => {
      if (x !== id) return;
      const y = done();
      if (y) {
        off();
        clearTimeout(t);
        ok(y);
      }
    });
    const t = setTimeout(() => {
      off();
      ok(job(id)!);
    }, ms);
  });

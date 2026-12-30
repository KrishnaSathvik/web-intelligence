// Automations: a list of steps that runs by itself. Every run keeps what each step did.
import { CREDITS, now } from './config.ts';
import { hold, spend } from './credits.ts';
import { all, insert, json, newId, one, patch, run, settings, tx, type Row } from './db.ts';
import { summarise } from './engine/ai.ts';
import { pick, type Field } from './engine/pick.ts';
import { mapSite } from './engine/site.ts';
import { asStop, Stop, WORDS } from './engine/stop.ts';
import { parsePrice, plural } from './engine/values.ts';
import { notify } from './notify.ts';
import * as pages from './pages.ts';
import * as providers from './providers.ts';

export type FlowStep =
  | { do: 'read'; urls: string[] }
  | { do: 'site'; url: string; keep?: string; max?: number }
  | { do: 'search'; query: string; source?: string; max?: number }
  | { do: 'collection'; id: string }
  | { do: 'pick'; fields: Field[] }
  | { do: 'keep'; field: string; is: 'has' | 'not' | 'above' | 'below'; value: string }
  | { do: 'new' }
  | { do: 'sum' }
  | { do: 'save'; id: string }
  | { do: 'tell'; title?: string };
export type Flow = { every: number; cap: number; steps: FlowStep[] };
export const STEP_NAMES: Record<FlowStep['do'], string> = {
  read: 'Read pages',
  site: 'Read part of a site',
  search: 'Search',
  collection: 'Read a collection again',
  pick: 'Pick details',
  keep: 'Keep only some',
  new: 'Keep only what’s new',
  sum: 'Sum it up',
  save: 'Save to a collection',
  tell: 'Tell me',
};
export type RunStep = {
  do: FlowStep['do'];
  what: string;
  state: 'done' | 'failed' | 'skipped' | 'working';
  note?: string;
  ms?: number;
  count?: number;
};

export const saveFlow = (o: { id?: string; name: string; body: Flow; state?: string }) => {
  const t = now();
  const next = o.body.every ? t + o.body.every * 60_000 : null;
  if (o.id) {
    const w = one('SELECT * FROM workflows WHERE id=?', o.id);
    if (w) {
      const changed = w.body !== JSON.stringify(o.body);
      tx(() => {
        patch('workflows', o.id!, {
          name: o.name,
          body: JSON.stringify(o.body),
          version: w.version + (changed ? 1 : 0),
          next_at: next,
          ...(o.state ? { state: o.state } : {}),
        });
        if (changed) insert('workflow_versions', { workflow_id: o.id, version: w.version + 1, body: JSON.stringify(o.body), at: t });
      });
      return o.id;
    }
  }
  const id = newId('f');
  tx(() => {
    insert('workflows', { id, name: o.name, body: JSON.stringify(o.body), state: o.state ?? 'on', version: 1, created: t, next_at: next });
    insert('workflow_versions', { workflow_id: id, version: 1, body: JSON.stringify(o.body), at: t });
  });
  return id;
};
type RowIn = { page?: string; url: string; title: string; values: Record<string, string> };
const words = (r: RowIn) => Object.values(r.values).find(Boolean) ?? r.title;
/** Runs the steps once. A trial run changes nothing outside: it doesn't save, and it doesn't tell anyone. */
export const runFlow = async (id: string, o: { trial?: boolean; body?: Flow; by?: string } = {}): Promise<string> => {
  const w = one('SELECT * FROM workflows WHERE id=?', id)!;
  const flow = o.body ?? json<Flow>(w.body, { every: 0, cap: 50, steps: [] });
  const rid = newId('run');
  insert('jobs', {
    id: rid,
    type: 'workflow',
    title: w.name,
    input: JSON.stringify({ flow: id, version: w.version, trial: !!o.trial, by: o.by ?? 'you' }),
    state: 'running',
    created: now(),
    started: now(),
    parent: id,
  });
  const log: RunStep[] = [];
  let rows: RowIn[] = [];
  let used = 0;
  let summary = '';
  const save = () =>
    patch('jobs', rid, {
      result: JSON.stringify({ steps: log, rows: rows.slice(0, 500), summary }),
      credits: used,
      done: log.length,
      total: flow.steps.length,
    });
  const read = async (urls: string[]) => {
    const bad: string[] = [];
    for (let i = 0; i < urls.length; i += 4)
      await Promise.all(
        urls.slice(i, i + 4).map(async (u) => {
          if (used >= flow.cap) throw new Stop('over_limit', { detail: 'This automation’s own limit' });
          try {
            const g = await pages.get(u, { job: rid, fresh: true });
            used += g.credits;
            rows.push({ page: g.id, url: g.data.url, title: g.data.title, values: {} });
          } catch (e) {
            const x = asStop(e);
            if (x.reason === 'over_limit') throw x;
            bad.push(`${u.replace(/^https?:\/\//, '')}: ${WORDS[x.reason].title.toLowerCase()}`);
          }
        }),
      );
    if (!rows.length && urls.length) throw new Stop('unknown', { detail: bad[0] ?? 'None of the pages could be read' });
    return bad;
  };
  let state = 'done',
    why: string | null = null;
  for (const s of flow.steps) {
    const t = performance.now();
    const l: RunStep = { do: s.do, what: STEP_NAMES[s.do], state: 'working' };
    log.push(l);
    save();
    try {
      if (s.do === 'read') {
        const bad = await read(s.urls);
        l.note = `${plural(rows.length, 'page')} read${bad.length ? `. ${bad.join('. ')}` : ''}`;
      } else if (s.do === 'site') {
        const m = await mapSite(s.url, { max: s.max ?? 20, keep: s.keep ? [s.keep] : undefined, followRobots: settings().followRobots });
        const bad = await read(m.pages.slice(0, s.max ?? 20).map((p) => p.url));
        l.note = `${plural(rows.length, 'page')} read${bad.length ? `, ${bad.length} couldn’t be` : ''}`;
      } else if (s.do === 'search') {
        if (used >= flow.cap) throw new Stop('over_limit', { detail: 'This automation’s own limit' });
        const free = hold(CREDITS.search);
        const r = await providers.search(s.query, { source: s.source ?? 'web', count: s.max ?? 10 }).finally(free);
        spend({ kind: 'search', name: s.query, what: 'Searched', credits: CREDITS.search, job_id: rid });
        rows = r.value.slice(0, s.max ?? 10).map((h) => ({ url: h.url, title: h.title, values: { Title: h.title, Text: h.text } }));
        used++;
        l.note = `${plural(rows.length, 'result')} found`;
      } else if (s.do === 'collection') {
        const u = all(
          'SELECT p.url FROM collection_items c JOIN pages p ON p.id=c.page_id WHERE c.collection_id=? AND p.type!=?',
          s.id,
          'file',
        ).map((x) => x.url);
        const bad = await read(u);
        l.note = `${plural(rows.length, 'page')} read again${bad.length ? `, ${bad.length} couldn’t be` : ''}`;
      } else if (s.do === 'pick') {
        const out: RowIn[] = [];
        for (const r of rows) {
          const p = r.page && pages.pageById(r.page);
          if (!p) {
            out.push(r);
            continue;
          }
          const x = pick(pages.savedHtml(p.version_id), pages.dataOf(p.version_id)!, s.fields);
          if (x.rows)
            out.push(
              ...x.rows.map((v: any) => ({
                ...r,
                values: Object.fromEntries(
                  Object.entries(v).map(([k, y]: any) => [
                    k,
                    y && typeof y === 'object' && 'amount' in y
                      ? `${y.amount} ${y.currency}`
                      : Array.isArray(y)
                        ? y.join(', ')
                        : String(y ?? ''),
                  ]),
                ),
              })),
            );
          else out.push({ ...r, values: Object.fromEntries(x.picked.map((y) => [y.name, y.shown])) });
        }
        rows = out;
        l.note = `${plural(rows.length, 'row')} with ${plural(s.fields.length, 'detail')} each`;
      } else if (s.do === 'keep') {
        const before = rows.length;
        const num = (v: string) => parsePrice(v)?.amount ?? Number(v.replace(/[^\d.-]/g, ''));
        rows = rows.filter((r) => {
          const v = r.values[s.field] ?? (/^title$/i.test(s.field) ? r.title : '');
          return s.is === 'has'
            ? v.toLowerCase().includes(s.value.toLowerCase())
            : s.is === 'not'
              ? !v.toLowerCase().includes(s.value.toLowerCase())
              : s.is === 'above'
                ? num(v) > Number(s.value)
                : v !== '' && num(v) < Number(s.value);
        });
        l.note = `Kept ${rows.length} of ${before}`;
      } else if (s.do === 'new') {
        const last = one(
          "SELECT result FROM jobs WHERE parent=? AND type='workflow' AND state='done' AND id!=? AND json_extract(input,'$.trial')=0 ORDER BY created DESC LIMIT 1",
          id,
          rid,
        );
        const seen = new Set<string>(last ? (json<any>(last.result, {}).seen ?? []) : []);
        const key = (r: RowIn) => `${r.url}|${Object.values(r.values).join('|')}`;
        const now_ = rows.map(key);
        const n = rows.length;
        if (last) rows = rows.filter((r) => !seen.has(key(r)));
        (l as any).seen = [...new Set([...now_, ...seen])].slice(0, 3000);
        l.note = last ? `${rows.length} of ${n} ${rows.length === 1 ? 'is' : 'are'} new` : `First run, so all ${n} are new`;
      } else if (s.do === 'sum') {
        if (!rows.length) {
          l.note = 'Nothing to sum up';
        } else {
          if (used >= flow.cap) throw new Stop('over_limit', { detail: 'This automation’s own limit' });
          const free = hold(CREDITS.answer);
          const r = await providers
            .withAi((m) =>
              summarise(
                m,
                w.name,
                rows
                  .slice(0, 80)
                  .map(
                    (x) =>
                      `${x.title}\n${
                        Object.entries(x.values)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join('\n') || (x.page ? pages.dataOf(pages.pageById(x.page)!.version_id)?.plain.slice(0, 3000) : '')
                      }`,
                  )
                  .join('\n\n'),
              ),
            )
            .finally(free);
          spend({ kind: 'answer', name: 'Summary', what: 'Summed up for an automation', credits: CREDITS.answer, job_id: rid });
          used += CREDITS.answer;
          summary = r.value.points.map((p) => `• ${p}`).join('\n');
          l.note = `Written by ${r.by}`;
        }
      } else if (s.do === 'save') {
        if (o.trial) {
          l.state = 'skipped';
          l.note = 'Not in a trial run';
        } else {
          let n = 0;
          for (const r of rows)
            if (r.page)
              n += Number(
                run('INSERT OR IGNORE INTO collection_items(collection_id,page_id,added) VALUES(?,?,?)', s.id, r.page, now()).changes,
              );
          l.note = n ? `${plural(n, 'page')} added` : 'They were already there';
        }
      } else if (s.do === 'tell') {
        if (o.trial) {
          l.state = 'skipped';
          l.note = 'Not in a trial run';
        } else if (!rows.length) {
          l.state = 'skipped';
          l.note = 'Nothing to tell';
        } else {
          const title = s.title || `${w.name}: ${plural(rows.length, 'result')}`;
          notify({
            kind: 'change',
            title,
            body: summary || rows.slice(0, 5).map(words).join('\n'),
            link: `/automations/${id}/runs/${rid}`,
            data: rows.slice(0, 50),
          });
          l.note = 'Sent';
        }
      }
      l.count = rows.length;
      if (l.state === 'working') l.state = 'done';
      l.ms = Math.round(performance.now() - t);
    } catch (e) {
      const x = asStop(e);
      l.state = 'failed';
      l.note = x.reason === 'unknown' ? x.detail : x.message;
      l.ms = Math.round(performance.now() - t);
      state = 'failed';
      why = x.reason;
      break;
    }
    save();
  }
  const seen = (log.find((l) => (l as any).seen) as any)?.seen;
  for (const l of log) delete (l as any).seen;
  for (const s of flow.steps.slice(log.length))
    log.push({ do: s.do, what: STEP_NAMES[s.do], state: 'skipped', note: 'Didn’t get this far' });
  patch('jobs', rid, {
    state,
    why,
    finished: now(),
    credits: used,
    done: log.filter((l) => l.state === 'done').length,
    total: flow.steps.length,
    result: JSON.stringify({ steps: log, rows: rows.slice(0, 500), summary, seen }),
  });
  if (!o.trial) patch('workflows', id, { last_at: now() });
  if (state === 'failed' && !o.trial && o.by === 'schedule')
    notify({
      kind: 'failed',
      title: `${w.name} didn’t finish`,
      body: log.find((l) => l.state === 'failed')?.note,
      link: `/automations/${id}/runs/${rid}`,
    });
  return rid;
};
export const flowRow = (w: Row) => {
  const last = one("SELECT id,state,finished,result FROM jobs WHERE parent=? AND type='workflow' ORDER BY created DESC LIMIT 1", w.id);
  return {
    ...w,
    body: json<Flow>(w.body, { every: 0, cap: 50, steps: [] }),
    last: last && { id: last.id, state: last.state, at: last.finished, count: json<any>(last.result, {}).rows?.length ?? 0 },
  };
};
export const flows = () => all('SELECT * FROM workflows ORDER BY created DESC').map(flowRow);
export const flowRuns = (id: string) =>
  all(
    "SELECT id,state,why,created,finished,credits,input,result FROM jobs WHERE parent=? AND type='workflow' ORDER BY created DESC LIMIT 60",
    id,
  ).map((r) => {
    const x = json<any>(r.result, {});
    return { ...r, input: json(r.input, {}), result: undefined, steps: x.steps ?? [], count: x.rows?.length ?? 0 };
  });
let busy = false;
export const flowsDue = async () => {
  if (busy || settings().paused) return;
  busy = true;
  try {
    for (const w of all("SELECT * FROM workflows WHERE state='on' AND next_at IS NOT NULL AND next_at<=? LIMIT 10", now())) {
      patch('workflows', w.id, { next_at: now() + json<Flow>(w.body, { every: 1440 } as Flow).every * 60_000 });
      await runFlow(w.id, { by: 'schedule' });
    }
  } finally {
    busy = false;
  }
};

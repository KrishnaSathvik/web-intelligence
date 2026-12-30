// Questions. Finds pages, reads them, and writes an answer that points at where each part came from.
// Without an AI model it shows the closest parts of the pages instead of pretending to answer.
import { CREDITS, now } from './config.ts';
import { hold, spend } from './credits.ts';
import { all, insert, json, newId, one, patch, type Row } from './db.ts';
import { planSearches, writeAnswer, type AnswerSource } from './engine/ai.ts';
import { parse } from './engine/dom.ts';
import { locate } from './engine/details.ts';
import { asStop, Stop, WORDS } from './engine/stop.ts';
import { notify } from './notify.ts';
import * as pages from './pages.ts';
import * as providers from './providers.ts';

export type Ask = {
  question: string;
  mode?: 'quick' | 'deep';
  collection?: string;
  source?: string;
  only?: string[];
  never?: string[];
  maxPages?: number;
  parent?: string;
  key?: pages.Key;
};
type StepRow = { what: string; state: 'done' | 'working' | 'waiting' | 'failed'; note?: string };
type SourceRow = {
  n: number;
  page_id?: string;
  title: string;
  url: string;
  host: string;
  icon?: string;
  state: 'read' | 'failed' | 'waiting' | 'reading';
  why?: string;
  words?: number;
  date?: string;
  bits?: { text: string; heading?: string; place?: string }[];
  quote?: string;
  el?: string;
};
const stops = new Map<string, AbortController>();
export const stopAnswer = (id: string) => {
  stops.get(id)?.abort();
  const a = one('SELECT state FROM answers WHERE id=?', id);
  if (a?.state === 'running') patch('answers', id, { state: 'stopped', why: 'cancelled' });
};
/** The parts of a long page that have something to do with the question. */
const closest = (page: string, q: string, limit: number) => {
  const p = pages.findPassages(q, { count: 60 }).filter((x) => x.page_id === page);
  let t = '';
  for (const x of p) {
    if (t.length + x.text.length > limit) break;
    t += `${x.text}\n\n`;
  }
  return t;
};

export const ask = (o: Ask): string => {
  const id = newId('a');
  const max = Math.min(o.maxPages ?? (o.mode === 'deep' ? 24 : 6), 60);
  insert('answers', {
    id,
    question: o.question,
    mode: o.mode ?? 'quick',
    collection_id: o.collection ?? null,
    state: 'running',
    steps: '[]',
    sources: '[]',
    at: now(),
    parent: o.parent ?? null,
    max_pages: max,
  });
  void work(id, o, max);
  return id;
};
const work = async (id: string, o: Ask, max: number) => {
  const stop = new AbortController();
  stops.set(id, stop);
  const steps: StepRow[] = [];
  let sources: SourceRow[] = [];
  let used = 0;
  const save = () => {
    if (!stop.signal.aborted) patch('answers', id, { steps: JSON.stringify(steps), sources: JSON.stringify(sources), credits: used });
  };
  const step = (what: string) => {
    const s: StepRow = { what, state: 'working' };
    steps.push(s);
    save();
    return (note?: string, state: StepRow['state'] = 'done') => {
      s.state = state;
      s.note = note;
      save();
    };
  };
  const check = () => {
    if (stop.signal.aborted) throw new Stop('cancelled');
  };
  try {
    const ai = providers.hasAi();
    if (o.collection) {
      const end = step('Looked through your pages');
      const hits = pages.findPassages(o.question, { collection: o.collection, count: 40, key: o.key });
      const by = new Map<string, Row[]>();
      for (const h of hits) by.set(h.page_id, [...(by.get(h.page_id) ?? []), h]);
      sources = [...by].slice(0, max).map(([pid, l], i) => ({
        n: i + 1,
        page_id: pid,
        title: l[0].title,
        url: l[0].url,
        host: l[0].host,
        icon: l[0].icon,
        state: 'read',
        date: new Date(l[0].read_at).toISOString().slice(0, 10),
        bits: l.slice(0, 3).map((x) => ({ text: x.text.slice(0, 700), heading: x.heading, place: x.place })),
      }));
      end(sources.length ? `${sources.length} have something close` : 'Nothing close to this');
    } else {
      let qs = [o.question];
      if (o.mode === 'deep' && ai) {
        const end = step('Planned what to look for');
        const p = await providers.withAi((m) => planSearches(m, o.question, 5));
        qs = p.value.searches.slice(0, 5);
        end(qs.join(', '));
        check();
      }
      const end = step('Searched');
      const found = new Map<string, SourceRow>();
      let failed: Stop | null = null;
      for (const q of qs) {
        const free = hold(CREDITS.search, o.key);
        try {
          const r = await providers.search(q, {
            source: o.source ?? (providers.hasSearch() ? 'web' : 'wikipedia'),
            only: o.key?.sites?.length ? o.key.sites : o.only,
            never: o.never,
            count: 12,
          });
          spend({ kind: 'search', name: q, what: 'Searched', credits: CREDITS.search, job_id: id, key_id: o.key?.id });
          used += CREDITS.search;
          for (const h of r.value)
            if (!found.has(h.url))
              found.set(h.url, {
                n: 0,
                title: h.title,
                url: h.url,
                host: h.host,
                state: 'waiting',
                date: h.date,
                bits: [{ text: h.text }],
              });
        } catch (e) {
          failed = asStop(e);
          if (failed.reason === 'over_limit') throw failed;
        } finally {
          free();
        }
        check();
      }
      if (!found.size && failed) {
        end(failed.message, 'failed');
        throw failed;
      }
      end(found.size ? `${found.size} pages found` : 'Nothing found');
      sources = [...found.values()].slice(0, max + 4).map((s, i) => ({ ...s, n: i + 1 }));
      const end2 = step('Read the pages');
      let next = 0;
      const reader = async () => {
        while (next < sources.length && sources.filter((s) => s.state === 'read').length < max) {
          check();
          const s = sources[next++];
          s.state = 'reading';
          save();
          try {
            const g = await pages.get(s.url, { job: id, key: o.key, signal: stop.signal, use: 'answer' });
            used += g.credits;
            s.state = 'read';
            s.page_id = g.id;
            s.title = g.data.title || s.title;
            s.icon = g.data.icon;
            s.words = g.data.words;
            s.date = g.data.updated || g.data.published || s.date;
          } catch (e) {
            const x = asStop(e);
            s.state = 'failed';
            s.why = WORDS[x.reason].title;
            if (x.reason === 'over_limit') throw x;
          }
          save();
        }
      };
      const r = await Promise.allSettled([reader(), reader(), reader()]);
      const over = r.find((x) => x.status === 'rejected') as PromiseRejectedResult | undefined;
      if (over && !sources.some((s) => s.state === 'read')) throw over.reason;
      check();
      for (const s of sources) if (s.state === 'waiting' || s.state === 'reading') s.state = 'failed';
      sources = sources.filter((s) => s.state !== 'failed' || s.why);
      const n = sources.filter((s) => s.state === 'read').length;
      end2(`${n} read${sources.length - n ? `, ${sources.length - n} couldn’t be` : ''}`);
      sources = [...sources.filter((s) => s.state === 'read'), ...sources.filter((s) => s.state !== 'read')].map((s, i) => ({
        ...s,
        n: i + 1,
      }));
      const says = outright(o.question);
      for (const s of sources)
        if (s.page_id && s.state === 'read')
          s.bits = pages
            .findPassages(o.question, { count: 60 })
            .filter((x) => x.page_id === s.page_id)
            // The part that says it outright goes first, then sentences, then big tables, which rarely say it in words.
            .sort((a, b) => Number(says(b.text)) - Number(says(a.text)) || Number(/^\s*\|/.test(a.text)) - Number(/^\s*\|/.test(b.text)))
            .slice(0, 3)
            .map((x) => ({ text: x.text.slice(0, 700), heading: x.heading, place: x.place }));
      save();
    }
    const good = sources.filter((s) => s.state === 'read' && s.page_id);
    if (!good.length) {
      patch('answers', id, {
        state: 'done',
        body: JSON.stringify({ kind: 'nothing', source: o.source }),
        sources: JSON.stringify(sources),
        steps: JSON.stringify(steps),
        credits: used,
      });
      return;
    }
    if (!ai) {
      patch('answers', id, {
        state: 'done',
        body: JSON.stringify({ kind: 'closest', source: o.source }),
        sources: JSON.stringify(sources),
        steps: JSON.stringify(steps),
        credits: used,
      });
      return;
    }
    const end = step('Wrote the answer');
    const free = hold(CREDITS.answer, o.key);
    try {
      const each = Math.floor(120_000 / good.length);
      const src: AnswerSource[] = good.map((s) => {
        const d = pages.dataOf(pages.pageById(s.page_id!)!.version_id)!;
        const t = d.plain.length <= each ? d.plain : closest(s.page_id!, o.question, each) || d.plain.slice(0, each);
        const facts = d.details.length ? `${d.details.map((x) => `${x.label}: ${x.value}`).join('\n')}\n\n` : '';
        return { n: s.n, title: s.title, url: s.url, host: s.host, date: s.date, text: facts + t };
      });
      const past: { q: string; a: string }[] = [];
      for (let p = o.parent; p && past.length < 4;) {
        const a = one('SELECT question, body, parent FROM answers WHERE id=?', p);
        if (!a) break;
        past.unshift({ q: a.question, a: json<any>(a.body, {}).answer ?? '' });
        p = a.parent;
      }
      const w = await providers.withAi(async (m) => {
        const r = await writeAnswer(m, o.question, src, past);
        return { value: r.body, used: r.used };
      });
      check();
      spend({
        kind: 'answer',
        name: o.question,
        what: `Answered from ${good.length} pages`,
        credits: CREDITS.answer,
        job_id: id,
        key_id: o.key?.id,
      });
      used += CREDITS.answer;
      for (const q of w.value.quotes) {
        const s = sources.find((x) => x.n === q.source);
        if (s && !s.quote) {
          s.quote = q.quote;
          const copy = pages.loadCopy(pages.pageById(s.page_id!)!.version_id);
          if (copy) s.el = locate(parse(copy), q.quote)?.getAttribute('data-w') ?? undefined;
        }
      }
      end(`Checked ${w.value.quotes.length} quotes against the pages`);
      patch('answers', id, {
        state: 'done',
        body: JSON.stringify({ kind: 'answer', source: o.source, by: w.by, ...w.value }),
        sources: JSON.stringify(sources),
        steps: JSON.stringify(steps),
        credits: used,
      });
      if (o.mode === 'deep') notify({ kind: 'done', title: 'Your answer is ready', body: o.question, link: `/answers/${id}` });
    } finally {
      free();
    }
  } catch (e) {
    const x = asStop(e);
    if (one('SELECT state FROM answers WHERE id=?', id)?.state === 'running') {
      for (const s of steps) if (s.state === 'working') s.state = 'failed';
      patch('answers', id, {
        state: x.reason === 'cancelled' ? 'stopped' : 'failed',
        why: x.reason,
        steps: JSON.stringify(steps),
        sources: JSON.stringify(sources),
        credits: used,
        body: JSON.stringify({ kind: 'stopped', source: o.source, detail: x.detail }),
      });
    }
  } finally {
    stops.delete(id);
  }
};
/** For “how tall is it”, the part with a number right by the word “tall”. */
export const outright = (q: string) => {
  const w = /\bhow (tall|high|big|long|far|old|fast|heavy|deep|wide|large|hot|cold)\b/i.exec(q)?.[1];
  const re = w && new RegExp(String.raw`\d[^.\n]{0,40}\b${w}\b`, 'i');
  return (t: string) => !!re && re.test(t);
};
export const answer = (id: string) => {
  const a = one('SELECT * FROM answers WHERE id=?', id);
  if (!a) return null;
  const thread: Row[] = [];
  for (let p = a.parent; p && thread.length < 8;) {
    const q = one('SELECT id,question,body,parent FROM answers WHERE id=?', p);
    if (!q) break;
    thread.unshift({ id: q.id, question: q.question, answer: json<any>(q.body, {}).answer ?? '' });
    p = q.parent;
  }
  return {
    ...a,
    steps: json(a.steps, []),
    sources: json(a.sources, []),
    body: json(a.body, null),
    words: a.why ? WORDS[a.why as keyof typeof WORDS] : null,
    thread,
    collection: a.collection_id ? one('SELECT id,name,color FROM collections WHERE id=?', a.collection_id) : null,
  } as Row;
};
export const answers = () =>
  all(
    'SELECT id,question,mode,state,collection_id,sources,credits,at,body FROM answers WHERE id NOT IN (SELECT parent FROM answers WHERE parent IS NOT NULL) ORDER BY at DESC LIMIT 200',
  ).map((a) => {
    const s = json<SourceRow[]>(a.sources, []);
    return {
      ...a,
      sources: undefined,
      body: undefined,
      answer: json<any>(a.body, {})?.answer ?? '',
      kind: json<any>(a.body, {})?.kind,
      read: s.filter((x) => x.state === 'read').length,
      icons: s.slice(0, 4).map((x) => ({ host: x.host, icon: x.icon })),
    };
  });
export const waitAnswer = async (id: string, ms = 180_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const a = answer(id);
    if (!a || a.state !== 'running') return a;
    await new Promise((r) => setTimeout(r, 150));
  }
  return answer(id);
};

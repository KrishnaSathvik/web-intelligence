// Everything other programs can ask this app to do. The web API, the Claude and Cursor connection, and the docs are all made from this one list.
import { z } from 'zod';
import { CREDITS, now } from './config.ts';
import { budget, hold, spend } from './credits.ts';
import { all, insert, newId, one, patch, run } from './db.ts';
import { answer, ask, waitAnswer } from './answers.ts';
import { kit, makeKit } from './brands.ts';
import { compare } from './engine/compare.ts';
import { fromSchema, pick, type Field } from './engine/pick.ts';
import { fillFields } from './engine/ai.ts';
import { DESIGN_FORMATS } from './engine/exports.ts';
import { mapSite } from './engine/site.ts';
import { Stop } from './engine/stop.ts';
import type { PageData } from './engine/types.ts';
import * as jobs from './jobs.ts';
import * as pages from './pages.ts';
import * as providers from './providers.ts';
import * as watch from './watch.ts';

type Ctx = { key: { id: string; month_limit?: number | null; can?: string[]; sites?: string[] } | null; signal?: AbortSignal };
export type Action = {
  tool: string;
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  title: string;
  about: string;
  group: string;
  can: string;
  changes: boolean;
  input: z.ZodObject<any>;
  example: Record<string, unknown>;
  answers: string;
  run: (i: any, c: Ctx) => Promise<unknown>;
  api?: boolean;
  mcp?: boolean;
};
const act = <T extends z.ZodObject<any>>(
  a: Omit<Action, 'input' | 'run'> & { input: T; run: (i: z.infer<T>, c: Ctx) => Promise<unknown> },
): Action => a as any;

const url = z.string().min(3).max(4000).describe('The page’s web address');
const FIELD = z.object({
  name: z.string().max(80).describe('What to look for, such as Price'),
  type: z.enum(['text', 'number', 'price', 'date', 'yes_no', 'link', 'image', 'list', 'size']).optional(),
  where: z.string().max(500).optional().describe('A CSS selector, if you know exactly where it is'),
});
const include = z
  .array(z.enum(['text', 'details', 'links', 'images', 'tables', 'headings', 'metadata', 'places', 'network']))
  .optional()
  .describe('Which parts to send back. Text and details if you leave it out');

export const shape = (d: PageData, id: string, o: { include?: string[]; max?: number } = {}) => {
  const has = (k: string) => (o.include ? o.include.includes(k) : ['text', 'details'].includes(k));
  const max = o.max ?? 200_000;
  return {
    id: id || undefined,
    url: d.url,
    title: d.title,
    description: d.description || undefined,
    kind: d.kind,
    inside: d.inside,
    language: d.language || undefined,
    author: d.author || undefined,
    published: d.published || undefined,
    ...(has('details')
      ? {
          details: d.details.map((x) => ({
            name: x.label,
            value: x.value,
            ...(x.data !== undefined ? { data: x.data } : {}),
            sure: x.sure,
            ...(has('places') ? { place: x.source } : {}),
          })),
          ...(d.records
            ? {
                items: d.records.rows.map((r) => ({
                  ...Object.fromEntries(d.records!.columns.map((c) => [c.key, r.values[c.key] ?? null])),
                  ...(r.link ? { link: r.link } : {}),
                })),
              }
            : {}),
          missing: d.missing,
        }
      : {}),
    ...(has('text') ? { text: d.text.slice(0, max), ...(d.text.length > max ? { text_cut: true, text_length: d.text.length } : {}) } : {}),
    ...(has('links') ? { links: d.links.map((l) => ({ url: l.url, text: l.text, same_site: l.inside })) } : {}),
    ...(has('images') ? { images: d.images.map((l) => ({ url: l.url, alt: l.alt })) } : {}),
    ...(has('tables') ? { tables: d.tables.map((t) => ({ title: t.title, head: t.head, rows: t.rows })) } : {}),
    ...(has('headings') ? { headings: d.headings.map((h) => ({ level: h.level, text: h.text })) } : {}),
    ...(has('metadata') ? { metadata: d.meta, structured_data: d.schema } : {}),
    ...(has('network') ? { network: d.network ?? [] } : {}),
    read: { how: d.how.way, why: d.how.why, status: d.how.status, ms: d.how.ms, notes: d.notes },
  };
};
export const pickFields = async (id: string, fields: Field[], useAi: boolean, key: Ctx['key'], hint = '') => {
  const p = pages.pageById(id);
  if (!p?.version_id) throw new Stop('gone');
  const d = pages.dataOf(p.version_id)!;
  const r = pick(pages.savedHtml(p.version_id), d, fields);
  if (!useAi || r.rows) return r;
  const left = fields.filter((f) => r.picked.find((x) => x.name === f.name)?.sure === 'missing');
  if (!left.length) return r;
  const free = hold(CREDITS.answer, key);
  try {
    const a = await providers.withAi(async (m) => {
      const x = await fillFields(m, d.title, d.plain.slice(0, 120_000), left, hint);
      return { value: x.found, used: x.used };
    });
    spend({ kind: 'answer', name: d.title, what: 'Looked for details with AI', credits: CREDITS.answer, page_id: id, key_id: key?.id });
    for (const f of a.value) {
      const i = r.picked.findIndex((x) => x.name === f.name);
      if (i >= 0) r.picked[i] = { name: f.name, value: f.value, shown: f.value, source: { from: 'page', quote: f.quote }, sure: 'likely' };
    }
    return r;
  } finally {
    free();
  }
};
/** A key that may only read certain sites sees its own jobs, and nobody else's. */
const mine = (key: Ctx['key'], id: string) => {
  if (key?.sites?.length && jobs.job(id)?.key_id !== key.id) throw new Stop('not_allowed');
};
const jobOut = (id: string, rows = false) => {
  const j = jobs.job(id);
  if (!j) throw new Stop('gone');
  return {
    id: j.id,
    type: j.type,
    title: j.title,
    state: j.state,
    why: j.why ?? undefined,
    pages: j.counts,
    credits: j.credits,
    ...(rows
      ? {
          items: jobs.items(id, { limit: 500 }).map((i: any) => ({
            url: i.url,
            state: i.state,
            title: i.title ?? undefined,
            page: i.page_id ?? undefined,
            problem: i.words?.title,
          })),
          rows: jobs.rowsOf(id).rows.slice(0, 1000),
        }
      : {}),
  };
};

export const ACTIONS: Action[] = [
  act({
    tool: 'read_page',
    method: 'POST',
    path: '/read',
    title: 'Read a page',
    group: 'Pages',
    can: 'read',
    changes: false,
    about:
      'Reads one web page or file and returns its clean text and the details on it. Opens a browser by itself when the page needs one.',
    answers: 'The page’s title, clean text, details and, on list pages, every item',
    input: z.object({
      url,
      include,
      fresh: z.boolean().optional().describe('Skip the saved copy and ask the site again'),
      way: z.enum(['auto', 'plain', 'browser']).optional().describe('Leave out to let the app decide'),
      max_text: z.number().int().min(200).max(500_000).optional(),
    }),
    example: { url: 'https://ostrahome.example/lamps/pebble' },
    run: async (i, c) => {
      const g = await pages.get(i.url, {
        fresh: i.fresh,
        way: i.way,
        key: c.key,
        signal: c.signal,
        browser: i.include?.includes('network') ? { network: true } : undefined,
      });
      return { ...shape(g.data, g.id, { include: i.include, max: i.max_text }), saved_copy: g.saved, credits: g.credits };
    },
  }),
  act({
    tool: 'pick_details',
    method: 'POST',
    path: '/pick',
    title: 'Pick details',
    group: 'Pages',
    can: 'read',
    changes: false,
    about: 'Reads a page and returns only the details you name. On a page with many of the same thing you get one row for each.',
    answers: 'A value for every name you gave, or null when the page doesn’t say',
    input: z.object({
      url,
      fields: z.array(FIELD).max(60).optional(),
      schema: z.record(z.string(), z.any()).optional().describe('A JSON Schema, instead of fields'),
      ai: z.boolean().optional().describe('Let your AI model look for what rules can’t find'),
      hint: z.string().max(1000).optional(),
    }),
    example: {
      url: 'https://ostrahome.example/lamps/pebble',
      fields: [{ name: 'Name' }, { name: 'Price', type: 'price' }, { name: 'In stock', type: 'yes_no' }],
    },
    run: async (i, c) => {
      const f = i.fields?.length ? i.fields : i.schema ? fromSchema(i.schema) : [];
      if (!f.length) throw new Stop('bad_address', { detail: 'Name at least one detail' });
      const g = await pages.get(i.url, { key: c.key, signal: c.signal });
      const r = await pickFields(g.id, f as Field[], !!i.ai, c.key, i.hint);
      return {
        page: g.id,
        url: g.data.url,
        ...(r.rows ? { rows: r.rows } : { values: Object.fromEntries(r.picked.map((p) => [p.name, p.value])) }),
        details: r.picked.map((p) => ({ name: p.name, shown: p.shown, sure: p.sure, quote: p.source.quote, problem: p.problem })),
        credits: g.credits,
      };
    },
  }),
  act({
    tool: 'take_picture',
    method: 'POST',
    path: '/pictures',
    title: 'Take a picture',
    group: 'Pages',
    can: 'read',
    changes: false,
    about: 'Opens a page in a browser and takes a picture of all of it, on a computer screen, a phone, or both.',
    answers: 'Addresses of the pictures',
    input: z.object({ url, screens: z.array(z.enum(['desktop', 'phone'])).optional() }),
    example: { url: 'https://ostrahome.example', screens: ['desktop', 'phone'] },
    run: async (i, c) => {
      const g = await pages.get(i.url, { key: c.key, signal: c.signal, browser: { pictures: i.screens ?? ['desktop'] } });
      return { page: g.id, pictures: g.data.pictures ?? {}, credits: g.credits };
    },
  }),
  act({
    tool: 'map_site',
    method: 'POST',
    path: '/map',
    title: 'Map a site',
    group: 'Sites',
    can: 'read',
    changes: false,
    about: 'Lists the pages of a website without reading them all.',
    answers: 'Addresses, titles and groups',
    input: z.object({
      url,
      max: z.number().int().min(1).max(5000).optional(),
      word: z.string().max(100).optional().describe('Only addresses or titles with this word'),
    }),
    example: { url: 'https://ostrahome.example', max: 100 },
    run: async (i, c) => {
      pages.mustBeWithin(c.key, i.url);
      const free = hold(CREDITS.page, c.key);
      try {
        const m = await mapSite(i.url, { max: i.max ?? 500, word: i.word, signal: c.signal });
        const cost = m.host.endsWith('.example') ? 0 : CREDITS.page;
        spend({ kind: 'site', name: m.host, what: 'Listed its pages', credits: cost, key_id: c.key?.id, host: m.host });
        return {
          site: m.site,
          total: m.total,
          groups: m.groups.map((g) => ({ name: g.name, path: g.path, count: g.count })),
          pages: m.pages.map((p) => ({ url: p.url, title: p.title })),
          credits: cost,
        };
      } finally {
        free();
      }
    },
  }),
  act({
    tool: 'read_site',
    method: 'POST',
    path: '/sites',
    title: 'Read a whole site',
    group: 'Sites',
    can: 'read',
    changes: false,
    about: 'Starts reading many pages of a site. It runs in the background: check on it with get_job.',
    answers: 'A job to check on',
    input: z.object({
      url,
      max: z.number().int().min(1).max(2000).optional().describe('Stop after this many pages. 50 if you leave it out'),
      depth: z.number().int().min(1).max(20).optional(),
      keep: z.array(z.string().max(300)).max(30).optional().describe('Only pages like /blog/*'),
      skip: z.array(z.string().max(300)).max(30).optional(),
      most_credits: z.number().int().min(1).optional(),
    }),
    example: { url: 'https://norrvik.example', max: 20 },
    run: async (i, c) => {
      pages.mustBeWithin(c.key, i.url);
      return jobOut(
        jobs.startSite({ url: i.url, max: i.max ?? 50, depth: i.depth, keep: i.keep, skip: i.skip, cap: i.most_credits }, { key: c.key }),
      );
    },
  }),
  act({
    tool: 'read_many',
    method: 'POST',
    path: '/bulk',
    title: 'Read many links',
    group: 'Sites',
    can: 'read',
    changes: false,
    about: 'Reads up to 1,000 links in the background, and can pick the same details from each.',
    answers: 'A job to check on',
    input: z.object({
      urls: z.array(z.string().max(4000)).min(1).max(1000),
      fields: z.array(FIELD).max(60).optional(),
      most_credits: z.number().int().min(1).optional(),
    }),
    example: {
      urls: ['https://ostrahome.example/lamps/pebble', 'https://ostrahome.example/lamps/linen-drum-lamp'],
      fields: [{ name: 'Name' }, { name: 'Price', type: 'price' }],
    },
    run: async (i, c) => jobOut(jobs.startMany({ urls: i.urls, fields: i.fields as Field[], cap: i.most_credits }, { key: c.key })),
  }),
  act({
    tool: 'get_job',
    method: 'GET',
    path: '/jobs/{id}',
    title: 'Check on a job',
    group: 'Sites',
    can: 'read',
    changes: false,
    about: 'Says how far a job is and returns what it has so far.',
    answers: 'Its state, its pages and their details as rows',
    input: z.object({
      id: z.string(),
      wait: z.coerce.number().int().min(0).max(60).optional().describe('Wait up to this many seconds for it to finish'),
    }),
    example: { id: 'job_…' },
    run: async (i, c) => {
      mine(c.key, i.id);
      if (i.wait) await jobs.settled(i.id, i.wait * 1000);
      return jobOut(i.id, true);
    },
  }),
  act({
    tool: 'stop_job',
    method: 'POST',
    path: '/jobs/{id}/stop',
    title: 'Stop a job',
    group: 'Sites',
    can: 'read',
    changes: true,
    about: 'Stops a job. What it already read is kept.',
    answers: 'The job',
    input: z.object({ id: z.string() }),
    example: { id: 'job_…' },
    run: async (i, c) => {
      mine(c.key, i.id);
      jobs.cancel(i.id);
      return jobOut(i.id);
    },
  }),
  act({
    tool: 'search',
    method: 'POST',
    path: '/search',
    title: 'Search',
    group: 'Search',
    can: 'search',
    changes: false,
    about:
      'Searches the web, Wikipedia, research papers, tech news, or the pages saved in this app. Searching the whole web needs a connected search service.',
    answers: 'Results with titles, addresses and a short text',
    input: z.object({
      query: z.string().min(1).max(500),
      source: z.enum(['web', 'wikipedia', 'papers', 'tech', 'saved']).optional(),
      when: z.enum(['day', 'week', 'month', 'year']).optional(),
      only: z.array(z.string().max(200)).max(20).optional().describe('Only these sites'),
      count: z.number().int().min(1).max(40).optional(),
    }),
    example: { query: 'table lamp', source: 'saved' },
    run: async (i, c) => {
      const src = i.source ?? (providers.hasSearch() ? 'web' : 'wikipedia');
      if (src === 'saved')
        return {
          results: pages
            .findPassages(i.query, { count: i.count ?? 10, key: c.key })
            .map((p) => ({ page: p.page_id, title: p.title, url: p.url, heading: p.heading, text: p.text.slice(0, 1200) })),
          credits: 0,
        };
      const free = hold(CREDITS.search, c.key);
      try {
        const r = await providers.search(i.query, {
          source: src,
          when: i.when,
          only: c.key?.sites?.length ? c.key.sites : i.only,
          count: i.count ?? 10,
        });
        spend({ kind: 'search', name: i.query, what: 'Searched', credits: CREDITS.search, key_id: c.key?.id });
        return {
          results: r.value.map((h) => ({ title: h.title, url: h.url, text: h.text, date: h.date })),
          from: r.by,
          credits: CREDITS.search,
        };
      } finally {
        free();
      }
    },
  }),
  act({
    tool: 'answer_question',
    method: 'POST',
    path: '/answers',
    title: 'Answer a question',
    group: 'Search',
    can: 'answer',
    changes: false,
    about:
      'Finds pages, reads them and answers with a source for every part. Needs a connected AI model; without one you get the closest passages.',
    answers: 'The answer, its sources, where they disagree and what’s missing',
    input: z.object({
      question: z.string().min(2).max(2000),
      collection: z.string().optional().describe('Answer only from this collection'),
      source: z.enum(['web', 'wikipedia', 'papers', 'tech']).optional(),
      deep: z.boolean().optional().describe('Look wider. Takes longer and uses more credits'),
      max_pages: z.number().int().min(1).max(60).optional(),
    }),
    example: { question: 'Which plan suits a team of five?' },
    run: async (i, c) => {
      const id = ask({
        question: i.question,
        collection: i.collection,
        source: i.source,
        mode: i.deep ? 'deep' : 'quick',
        maxPages: i.max_pages,
        key: c.key,
      });
      const a = (await waitAnswer(id, 170_000)) ?? answer(id)!;
      if (a.state === 'failed') throw new Stop(a.why ?? 'unknown', { detail: a.body?.detail });
      return {
        id,
        state: a.state,
        kind: a.body?.kind,
        answer: a.body?.answer,
        sections: a.body?.sections,
        disagree: a.body?.disagree,
        missing: a.body?.missing,
        sources: a.sources.map((s: any) => ({
          n: s.n,
          title: s.title,
          url: s.url,
          read: s.state === 'read',
          quote: s.quote,
          passages: a.body?.kind === 'closest' ? s.bits?.map((b: any) => b.text) : undefined,
        })),
        credits: a.credits,
      };
    },
  }),
  act({
    tool: 'get_brand',
    method: 'POST',
    path: '/brand',
    title: 'Get a brand',
    group: 'Brands',
    can: 'read',
    changes: false,
    about: 'Works out a company’s name, logo, colors, fonts, links and tone from its website.',
    answers: 'The brand, with what couldn’t be found',
    input: z.object({ url }),
    example: { url: 'https://ostrahome.example' },
    run: async (i, c) => {
      const k = kit(await makeKit(i.url, { key: c.key }))!;
      return { id: k.id, ...k.brand };
    },
  }),
  act({
    tool: 'get_design_system',
    method: 'POST',
    path: '/design',
    title: 'Get a design system',
    group: 'Brands',
    can: 'read',
    changes: false,
    about: 'Works out a site’s colors, type, spacing, shapes and components from its stylesheets, as a file you can use.',
    answers: 'The design system in the format you ask for',
    input: z.object({ url, format: z.enum(['data', ...DESIGN_FORMATS.map((f) => f.id)] as [string, ...string[]]).optional() }),
    example: { url: 'https://ostrahome.example', format: 'design-md' },
    run: async (i, c) => {
      const k = kit(await makeKit(i.url, { key: c.key }))!;
      const f = DESIGN_FORMATS.find((x) => x.id === i.format);
      return f ? { file: f.file, text: f.make(k.design, k.host, new Date(k.at).toISOString().slice(0, 10)) } : k.design;
    },
  }),
  act({
    tool: 'compare_pages',
    method: 'POST',
    path: '/compare',
    title: 'Compare two pages',
    group: 'Watching',
    can: 'read',
    changes: false,
    about: 'Says what is different between two pages, or between a page now and the last time it was read.',
    answers: 'Each difference in plain words',
    input: z.object({ url, with: z.string().optional().describe('Another address. Leave out to compare with the last saved copy') }),
    example: { url: 'https://brightdesk.example/pricing', with: 'https://tallyroom.example/pricing' },
    run: async (i, c) => {
      if (i.with) {
        const [a, b] = [await pages.get(i.url, { key: c.key }), await pages.get(i.with, { key: c.key })];
        return { changes: compare(a.data, b.data), credits: a.credits + b.credits };
      }
      const old = pages.pageByUrl(i.url);
      const before = old?.version_id ? pages.dataOf(old.version_id) : null;
      const g = await pages.get(i.url, { key: c.key, fresh: true });
      return {
        first_time: !before,
        last_read: old?.read_at ? new Date(old.read_at).toISOString() : undefined,
        changes: before ? compare(before, g.data) : [],
        credits: g.credits,
      };
    },
  }),
  act({
    tool: 'watch_page',
    method: 'POST',
    path: '/watches',
    title: 'Watch a page',
    group: 'Watching',
    can: 'watch',
    changes: true,
    about: 'Looks at a page on a schedule and reports when something changes. Each look costs 1 credit.',
    answers: 'The watch',
    input: z.object({
      url,
      tell_me_when: z.enum(['any', 'price_drop', 'price_below', 'price_any', 'restock', 'word', 'new_items', 'field']).optional(),
      value: z.string().max(200).optional().describe('The price or the word to look for'),
      field: z.string().max(80).optional(),
      every_minutes: z.number().int().min(15).max(43_200).optional(),
    }),
    example: { url: 'https://ostrahome.example/lamps/pebble', tell_me_when: 'price_drop', every_minutes: 1440 },
    run: async (i, c) => {
      const id = await watch.startWatch({
        url: i.url,
        rule: { when: i.tell_me_when ?? 'any', value: i.value, field: i.field },
        every: i.every_minutes ?? 1440,
        key: c.key,
      });
      const w = watch.watches().find((x: any) => x.id === id)! as any;
      return { id, page: w.url, tells: w.tells, often: w.often, next_look: new Date(w.next_at).toISOString() };
    },
  }),
  act({
    tool: 'list_watches',
    method: 'GET',
    path: '/watches',
    title: 'List what’s watched',
    group: 'Watching',
    can: 'watch',
    changes: false,
    about: 'Everything being watched and the last change to each.',
    answers: 'Watches',
    input: z.object({}),
    example: {},
    run: async (_, c) => ({
      watches: watch
        .watches()
        .filter((w: any) => pages.within(c.key, w.url))
        .map((w: any) => ({
          id: w.id,
          name: w.name,
          page: w.url,
          state: w.state,
          tells: w.tells,
          often: w.often,
          last_change: w.last?.title,
        })),
    }),
  }),
  act({
    tool: 'stop_watching',
    method: 'DELETE',
    path: '/watches/{id}',
    title: 'Stop watching',
    group: 'Watching',
    can: 'watch',
    changes: true,
    about: 'Stops watching a page. Its history is kept.',
    answers: 'Whether it stopped',
    input: z.object({ id: z.string() }),
    example: { id: 'w_…' },
    run: async (i, c) => {
      const w = one('SELECT p.url FROM watches w JOIN pages p ON p.id=w.page_id WHERE w.id=?', i.id);
      if (!w) throw new Stop('gone');
      pages.mustBeWithin(c.key, w.url);
      patch('watches', i.id, { state: 'off' });
      return { stopped: true };
    },
  }),
  act({
    tool: 'list_collections',
    method: 'GET',
    path: '/collections',
    title: 'List collections',
    group: 'Collections',
    can: 'read',
    changes: false,
    about: 'The collections in this app and how many pages each has.',
    answers: 'Collections',
    input: z.object({}),
    example: {},
    run: async () => ({
      collections: all(
        'SELECT c.id, c.name, COUNT(i.page_id) pages FROM collections c LEFT JOIN collection_items i ON i.collection_id=c.id GROUP BY c.id ORDER BY c.created',
      ),
    }),
  }),
  act({
    tool: 'add_to_collection',
    method: 'POST',
    path: '/collections/add',
    title: 'Add to a collection',
    group: 'Collections',
    can: 'save',
    changes: true,
    about: 'Reads a page and adds it to a collection. Makes the collection if it doesn’t exist.',
    answers: 'The collection and page',
    input: z.object({ url, collection: z.string().min(1).max(80).describe('Its name or id') }),
    example: { url: 'https://quillkit.example/docs/install', collection: 'Docs' },
    run: async (i, c) => {
      const g = await pages.get(i.url, { key: c.key });
      let col = one('SELECT id,name FROM collections WHERE id=? OR lower(name)=lower(?)', i.collection, i.collection);
      if (!col) {
        col = { id: newId('col'), name: i.collection };
        insert('collections', { ...col, color: '#5B7FA6', created: now() });
      }
      run('INSERT OR IGNORE INTO collection_items(collection_id,page_id,added) VALUES(?,?,?)', col.id, g.id, now());
      return { collection: col, page: g.id, credits: g.credits };
    },
  }),
  act({
    tool: 'check_credits',
    method: 'GET',
    path: '/credits',
    title: 'Check credits',
    group: 'Account',
    can: '',
    changes: false,
    about: 'How many credits are used and left this month.',
    answers: 'Credits',
    input: z.object({}),
    example: {},
    run: async () => {
      const b = budget();
      return { used: b.used, left: b.left, limit: b.cap, starts_over: new Date(b.resets).toISOString() };
    },
  }),
];

// The routes the screens use. Everything here is for the person signed in to the app itself.
import fs from 'node:fs';
import path from 'node:path';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { ACTIONS, pickFields } from './actions.ts';
import { answer, answers, ask, stopAnswer } from './answers.ts';
import { asset } from './asset.ts';
import * as auth from './auth.ts';
import { backup, backups, health, dropAll, exportAll } from './care.ts';
import { kit, kits, makeKit, removeKit } from './brands.ts';
import { APP_NAME, COUNT_SAMPLES, CREDITS, LIMITS, now, PUBLIC_URL } from './config.ts';
import { budget, spend, spending } from './credits.ts';
import { all, audit, insert, json, newId, one, patch, run, setSetting, settings, DEFAULTS, type Row } from './db.ts';
import { AI_BRANDS } from './engine/ai.ts';
import { driver, type Step } from './engine/browser.ts';
import { compare, type Rule } from './engine/compare.ts';
import { contrast } from './engine/design.ts';
import { asPlainData, asTable, DESIGN_FORMATS, toCsv, toXlsx, zip } from './engine/exports.ts';
import { brandGuide } from './engine/guide.ts';
import { pdfPicture } from './engine/files.ts';
import { fromSchema, selectorFor, suggest, type Field } from './engine/pick.ts';
import { parse, number } from './engine/dom.ts';
import { FREE, SEARCH_BRANDS } from './engine/search.ts';
import { mapSite } from './engine/site.ts';
import { asStop, Stop, WORDS } from './engine/stop.ts';
import type { PageData } from './engine/types.ts';
import * as jobs from './jobs.ts';
import { CHANNELS, EVENTS, resend, saveChannel, testChannel } from './notify.ts';
import * as pages from './pages.ts';
import * as providers from './providers.ts';
import { SAMPLES } from './samples.ts';
import { readPage } from './engine/read.ts';
import { perform, openapi } from './v1.ts';
import * as watch from './watch.ts';
import { flowRow, flowRuns, flows, runFlow, saveFlow, STEP_NAMES, type Flow } from './workflows.ts';

type Env = { Variables: { user: Row } };
export const app = new Hono<Env>();
const fail = (c: Context, e: unknown) => {
  const x = asStop(e);
  if (x.reason === 'unknown') console.error('[app]', (e as any)?.stack ?? e);
  return c.json(
    {
      error: {
        reason: x.reason,
        title: WORDS[x.reason].title,
        body: x.reason === 'unknown' && x.detail ? `${x.detail}` : WORDS[x.reason].body,
        detail: x.detail,
        page: (x as any).pageId,
      },
    },
    x.reason === 'over_limit' ? 402 : 422,
  );
};
app.onError((e, c) => {
  if (e instanceof z.ZodError)
    return c.json(
      { error: { reason: 'bad_request', title: 'Something here isn’t filled in right', body: e.issues[0]?.message ?? '' } },
      400,
    );
  return fail(c, e);
});
const say = (c: Context, title: string, status = 400, body = '') =>
  c.json({ error: { reason: 'bad_request', title, body } }, status as 400);
const file = (c: Context, name: string, type: string, body: Buffer | string) => {
  const n = name.replace(/[^\w. -]+/g, '-').slice(0, 100);
  return new Response(body as any, {
    headers: { 'content-type': type, 'content-disposition': `attachment; filename="${n}"`, 'x-content-type-options': 'nosniff' },
  });
};
const read = async <T extends z.ZodType>(c: Context, s: T): Promise<z.infer<T>> => s.parse(await c.req.json().catch(() => ({})));

app.use('*', async (c, next) => {
  if (!auth.fromHere(c)) return say(c, 'That came from another website, so we stopped it', 403);
  c.header('cache-control', 'no-store');
  await next();
});
app.use(
  '*',
  bodyLimit({
    maxSize: LIMITS.uploadBytes + 1_000_000,
    onError: (c) => say(c, 'That file is too big', 413, `The most we take is ${Math.round(LIMITS.uploadBytes / 1_048_576)} MB.`),
  }),
);

// ---- open to anyone
app.get('/me', (c) => {
  const u = auth.who(c);
  return c.json({
    app: APP_NAME,
    url: PUBLIC_URL,
    setup: auth.needsSetup(),
    locked: auth.locked(),
    user: u && { id: u.id, name: u.name, email: u.email, role: u.role },
    theme: settings().theme,
    visitors: settings().visitors || !auth.locked(),
    welcomed: settings().welcomed,
    // For the setup lines that start a small program from this folder. Only when the app runs on the person's own computer.
    ...(!auth.locked() ? { node: process.execPath, folder: process.cwd() } : {}),
  });
});
app.post('/sign-in', async (c) => {
  const b = await read(c, z.object({ email: z.string(), pass: z.string() }));
  const r = auth.signIn(c, b.email, b.pass);
  return typeof r === 'string' ? say(c, r, 401) : c.json({ ok: true });
});
app.post('/setup', async (c) => {
  if (!auth.needsSetup()) return say(c, 'This is already set up', 403);
  const b = await read(c, z.object({ name: z.string(), email: z.string(), pass: z.string(), code: z.string().optional() }));
  if ((b.code ?? '').trim() !== auth.setupCode) return say(c, 'That setup code isn’t right', 403);
  const e = auth.setPassword(c, auth.owner(), b);
  return e ? say(c, e) : c.json({ ok: true });
});
app.get('/invite/:t', (c) => {
  const i = auth.inviteFor(c.req.param('t'));
  return i
    ? c.json({ role: i.role, about: auth.ROLES[i.role as auth.Role].about, from: auth.owner().name })
    : say(c, 'This invite has already been used or has run out', 404);
});
app.post('/invite/:t', async (c) => {
  const e = auth.join(c, c.req.param('t'), await read(c, z.object({ name: z.string(), email: z.string(), pass: z.string() })));
  return e ? say(c, e) : c.json({ ok: true });
});
const visits = new Map<string, number[]>();
app.post('/try', async (c) => {
  const u = auth.who(c);
  if (!u) {
    if (!settings().visitors) return say(c, 'Sign in to read pages', 401);
    const k = c.req.header('x-forwarded-for')?.split(',')[0] ?? 'visitor';
    const l = (visits.get(k) ?? []).filter((t) => Date.now() - t < 3_600_000);
    if (l.length >= 5) return say(c, 'That’s 5 links this hour', 429, 'Sign in to keep going, or come back later.');
    visits.set(k, [...l, Date.now()]);
  }
  const b = await read(c, z.object({ url: z.string().min(3) }));
  const g = await pages.get(b.url, { keep: false, fresh: true });
  const d = g.data;
  return c.json({
    title: d.title,
    url: d.url,
    host: d.host,
    icon: d.icon,
    image: d.image,
    kind: d.kind,
    inside: d.inside,
    details: d.details,
    records: d.records && { ...d.records, rows: d.records.rows.slice(0, 30) },
    count: d.records?.rows.length ?? 0,
    text: d.text.slice(0, 20_000),
    missing: d.missing,
    ms: d.how.ms,
  });
});

// ---- everything below needs a person
app.use('*', async (c, next) => {
  const u = auth.who(c);
  if (!u) return say(c, 'Sign in first', 401);
  c.set('user', u);
  if (u.role === 'viewer' && c.req.method !== 'GET' && !/\/(sign-out|password|pick|find)$/.test(c.req.path))
    return say(c, 'You can look, but not change things', 403, 'Ask the owner if you need to do more.');
  await next();
});
const own = async (c: Context<Env>, next: () => Promise<void>) => {
  if (c.get('user').role !== 'owner') return say(c, 'Only the owner can do this', 403);
  await next();
};
const log = (c: Context<Env>, what: string) => audit(c.get('user').name, what, now());
app.post('/sign-out', (c) => {
  auth.endSession(c);
  return c.json({ ok: true });
});
app.post('/password', async (c) => {
  const b = await read(c, z.object({ name: z.string().optional(), email: z.string(), pass: z.string(), old: z.string().optional() }));
  const e = auth.setPassword(c, one('SELECT * FROM users WHERE id=?', c.get('user').id)!, b);
  return e ? say(c, e) : c.json({ ok: true });
});
app.patch('/me', async (c) => {
  const b = await read(c, z.object({ name: z.string().trim().min(1, 'Add a name').max(80) }));
  patch('users', c.get('user').id, { name: b.name });
  return c.json({ ok: true });
});

// ---- the frame around every screen
const page_ = 'id,url,host,type,kind,title,inside,state,reason,icon,read_at,note,note_level,sample,version_id';
// The main picture of each page, for the screens. A version never changes, so each one is only looked up once.
const faces = new Map<string, string | null>();
const face = (v: string | null | undefined): string | null => {
  if (!v) return null;
  let x = faces.get(v);
  if (x === undefined) {
    if (faces.size > 5000) faces.clear();
    x = (one("SELECT json_extract(data,'$.image') i FROM versions WHERE id=?", v)?.i as string | null) ?? null;
    faces.set(v, x);
  }
  return x;
};
const pageRow = (p: Row) => ({ ...p, image: face(p.version_id), words: p.reason ? WORDS[p.reason as keyof typeof WORDS] : null });
app.get('/side', (c) => {
  const b = budget();
  return c.json({
    collections: all(
      'SELECT c.id,c.name,c.color,COUNT(i.page_id) n FROM collections c LEFT JOIN collection_items i ON i.collection_id=c.id GROUP BY c.id ORDER BY c.created',
    ),
    credits: b,
    counts: {
      pages: one('SELECT COUNT(*) n FROM pages WHERE hidden=0')!.n,
      searches: one('SELECT COUNT(*) n FROM searches')!.n,
      watching: one("SELECT COUNT(*) n FROM watches WHERE state='on'")!.n,
      answers: one('SELECT COUNT(*) n FROM answers')!.n,
    },
    unread: one('SELECT COUNT(*) n FROM notices WHERE seen=0')!.n,
    changes:
      one('SELECT COUNT(*) n FROM changes WHERE seen=0')!.n +
      one("SELECT COUNT(*) n FROM notices WHERE seen=0 AND link NOT LIKE '/watching/changes/%'")!.n,
    working: all(
      "SELECT id,type,title,state,done,total FROM jobs WHERE state IN ('running','waiting') AND type IN ('bulk','site') ORDER BY created DESC LIMIT 5",
    ),
    paused: settings().paused,
    ai: providers.hasAi(),
    search: providers.hasSearch(),
  });
});
type Item = {
  type: 'page' | 'site' | 'search' | 'answer';
  id: string;
  name: string;
  sub: string;
  inside: string;
  at: number;
  icon?: string;
  host?: string;
  level?: 'change' | 'bad' | 'progress';
  note?: string;
  share?: number;
  kind?: string;
  url?: string;
  image?: string | null;
  version?: string | null;
};
/** One list of everything someone did lately, whatever it was. */
const recent = (n: number): Item[] => {
  const ps: Item[] = all(
    `SELECT ${page_} FROM pages WHERE hidden=0 AND (note_level='change' OR job_id IS NULL) ORDER BY read_at DESC LIMIT ?`,
    n,
  ).map((p) => ({
    type: 'page',
    id: p.id,
    name: p.title,
    sub: p.type === 'file' && p.url.startsWith('file:') ? 'Your file' : p.host,
    inside: p.inside,
    at: p.read_at,
    icon: p.icon,
    host: p.host,
    kind: p.kind,
    url: p.url,
    image: face(p.version_id),
    version: p.version_id,
    ...(p.state === 'failed'
      ? { level: 'bad' as const, note: WORDS[p.reason as keyof typeof WORDS]?.title }
      : p.note_level === 'change'
        ? { level: 'change' as const, note: p.note }
        : {}),
  }));
  const js: Item[] = all(
    "SELECT id,type,title,state,why,done,total,failed,created,finished,input FROM jobs WHERE type IN ('site','bulk') AND parent IS NULL ORDER BY created DESC LIMIT ?",
    n,
  ).map((j) => {
    const ok = j.done - j.failed;
    const host = j.type === 'site' ? j.title : undefined;
    const progress = ['running', 'waiting', 'paused'].includes(j.state);
    return {
      type: 'site',
      id: j.id,
      name: j.type === 'site' ? `All of ${j.title}` : j.title,
      sub: j.type === 'site' ? 'Whole site' : 'Many links',
      inside: `${ok.toLocaleString('en-US')} ${ok === 1 ? 'page' : 'pages'}`,
      at: j.finished ?? j.created,
      host,
      ...(progress
        ? {
            level: 'progress' as const,
            share: j.total ? j.done / j.total : 0,
            note:
              j.state === 'paused'
                ? j.why === 'over_limit'
                  ? 'Paused at your credit limit'
                  : `Paused at ${j.done} of ${j.total} pages`
                : j.total
                  ? `${j.done} of ${j.total} pages`
                  : 'Finding its pages',
          }
        : j.state === 'failed'
          ? { level: 'bad' as const, note: 'Couldn’t be read' }
          : j.failed
            ? { level: 'bad' as const, note: `${j.failed} ${j.failed === 1 ? 'page' : 'pages'} couldn’t be read` }
            : {}),
    };
  });
  const ss: Item[] = all('SELECT id,query,provider,at,json_array_length(results) n FROM searches ORDER BY at DESC LIMIT ?', n).map((s) => ({
    type: 'search',
    id: s.id,
    name: s.query,
    sub: s.provider ? `Searched ${s.provider}` : 'Search',
    inside: `${s.n} ${s.n === 1 ? 'result' : 'results'}`,
    at: s.at,
  }));
  const as: Item[] = answers()
    .slice(0, n)
    .map((a: any) => ({
      type: 'answer',
      id: a.id,
      name: a.question,
      sub: 'Answer',
      inside: a.state === 'done' ? `${a.read} ${a.read === 1 ? 'source' : 'sources'}` : '',
      at: a.at,
      ...(a.state === 'running'
        ? { level: 'progress' as const, share: 0.5, note: 'Working on it' }
        : a.state === 'failed'
          ? { level: 'bad' as const, note: 'Didn’t finish' }
          : {}),
    }));
  return [...ps, ...js, ...ss, ...as].sort((a, b) => b.at - a.at).slice(0, n);
};
app.get('/home', async (c) => {
  const items = recent(Number(c.req.query('n') ?? 9));
  const x = one(
    'SELECT c.id,c.at,c.title,c.seen,c.detail,c.after_id,p.title page,p.host,p.icon,p.kind FROM changes c JOIN pages p ON p.id=c.page_id WHERE c.at>? ORDER BY c.at DESC LIMIT 1',
    now() - 14 * 86_400_000,
  );
  const a = answers().find((y: any) => y.state === 'done' && y.answer) as any;
  const j = one(
    "SELECT id,title,type,done-failed ok,finished at FROM jobs WHERE type='site' AND parent IS NULL AND state='done' ORDER BY finished DESC LIMIT 1",
  );
  return c.json({
    items,
    latest: {
      change: x && { ...x, detail: json<any[]>(x.detail, []).slice(0, 1), image: face(x.after_id) },
      answer: a && { id: a.id, question: a.question, answer: a.answer, read: a.read },
      site: j && {
        ...j,
        images: all(
          "SELECT p.version_id v FROM job_items i JOIN pages p ON p.id=i.page_id WHERE i.job_id=? AND i.state='done' ORDER BY p.kind!='product', i.id LIMIT 40",
          j.id,
        )
          .map((y) => face(y.v))
          .filter((y, n, l) => y && l.indexOf(y) === n)
          .slice(0, 8),
      },
    },
    samples: SAMPLES,
    credits: { monthly: budget().monthly, page: CREDITS.page },
    browser: await driver.ready(),
  });
});
const shown = new Map<string, string>();
app.get('/preview', async (c) => {
  const u = c.req.query('u') ?? '';
  if (!SAMPLES.some((s) => s.url === u)) return c.text('', 404);
  let h = shown.get(u);
  if (!h) {
    h = (await readPage(u)).copy ?? '';
    shown.set(u, h);
  }
  return new Response(h, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': FRAME } });
});
app.get('/img', (c) => (c.req.header('sec-fetch-site') === 'cross-site' ? c.text('', 403) : asset(c.req.query('u') ?? '')));
app.get('/pages/:id/sheet/:n', async (c) => {
  const f = pages.filePath(c.req.param('id'));
  if (!fs.existsSync(f)) return c.text('', 404);
  const b = await pdfPicture(fs.readFileSync(f), Number(c.req.param('n')));
  return b
    ? new Response(b as any, { headers: { 'content-type': 'image/png', 'cache-control': 'private, max-age=86400' } })
    : c.text('', 404);
});
app.get('/find', (c) => {
  const q = (c.req.query('q') ?? '').trim();
  if (!q)
    return c.json({
      pages: all(`SELECT ${page_} FROM pages WHERE hidden=0 ORDER BY read_at DESC LIMIT 6`).map(pageRow),
      passages: [],
      others: [],
    });
  const like = `%${q.replace(/[%_]/g, '')}%`;
  return c.json({
    pages: all(
      `SELECT ${page_} FROM pages WHERE hidden=0 AND (title LIKE ? OR url LIKE ?) ORDER BY read_at DESC LIMIT ?`,
      like,
      like,
      Number(c.req.query('n') ?? 6),
    ).map(pageRow),
    passages: pages.findPassages(q, { count: Number(c.req.query('n') ?? 6) * 2 }),
    others: [
      ...all('SELECT id,name title,color FROM collections WHERE name LIKE ? LIMIT 4', like).map((x) => ({ ...x, type: 'collection' })),
      ...all('SELECT id,question title FROM answers WHERE question LIKE ? ORDER BY at DESC LIMIT 4', like).map((x) => ({
        ...x,
        type: 'answer',
      })),
      ...all('SELECT id,name title FROM watches WHERE name LIKE ? LIMIT 4', like).map((x) => ({ ...x, type: 'watch' })),
      ...all('SELECT id,name title FROM workflows WHERE name LIKE ? LIMIT 4', like).map((x) => ({ ...x, type: 'automation' })),
      ...all('SELECT id,name title FROM kits WHERE name LIKE ? OR host LIKE ? LIMIT 4', like, like).map((x) => ({ ...x, type: 'brand' })),
      ...all('SELECT id,query title FROM searches WHERE query LIKE ? ORDER BY at DESC LIMIT 3', like).map((x) => ({
        ...x,
        type: 'search',
      })),
    ],
  });
});

// ---- pages
app.post('/read', async (c) => {
  const b = await read(
    c,
    z.object({
      url: z.string().trim().min(1, 'Paste a link first').max(4000),
      fresh: z.boolean().optional(),
      way: z.enum(['auto', 'plain', 'browser']).optional(),
      collection: z.string().optional(),
    }),
  );
  const g = await pages.get(b.url, { fresh: b.fresh, way: b.way, signal: c.req.raw.signal });
  run('UPDATE pages SET job_id=NULL WHERE id=?', g.id);
  if (b.collection) run('INSERT OR IGNORE INTO collection_items(collection_id,page_id,added) VALUES(?,?,?)', b.collection, g.id, now());
  return c.json({ id: g.id, saved: g.saved, changed: g.changed, credits: g.credits });
});
app.get('/pages', (c) => {
  const t = c.req.query('type') ?? '',
    q = c.req.query('q') ?? '';
  const where = [
    'hidden=0',
    ...(t === 'products'
      ? ["kind='product'"]
      : t === 'files'
        ? ["(type='file' OR kind='file')"]
        : t === 'trouble'
          ? ["state='failed'"]
          : t === 'changed'
            ? ["note_level='change'"]
            : []),
    ...(q ? ['(title LIKE ? OR url LIKE ?)'] : []),
  ];
  const a = q ? [`%${q}%`, `%${q}%`] : [];
  return c.json({
    pages: all(
      `SELECT ${page_} FROM pages WHERE ${where.join(' AND ')} ORDER BY read_at DESC LIMIT 200 OFFSET ?`,
      ...a,
      Number(c.req.query('from') ?? 0),
    ).map(pageRow),
    total: one(`SELECT COUNT(*) n FROM pages WHERE ${where.join(' AND ')}`, ...a)!.n,
    counts: {
      sites: one("SELECT COUNT(*) n FROM jobs WHERE type IN ('site','bulk') AND parent IS NULL")!.n,
      brands: one('SELECT COUNT(*) n FROM kits')!.n,
    },
  });
});
const need = (id: string) => {
  const p = pages.pageById(id);
  if (!p) throw new Stop('gone', { detail: 'It’s not here any more' });
  return p;
};
app.get('/pages/:id', (c) => {
  const p = need(c.req.param('id')!);
  const v = c.req.query('v');
  const ver = v
    ? one('SELECT * FROM versions WHERE id=? AND page_id=?', v, p.id)
    : p.version_id
      ? one('SELECT * FROM versions WHERE id=?', p.version_id)
      : undefined;
  const d = ver ? json<PageData>(ver.data, null as any) : null;
  const near =
    p.type === 'file'
      ? []
      : all(`SELECT ${page_} FROM pages WHERE host=? AND id!=? AND state='ok' ORDER BY read_at DESC LIMIT 6`, p.host, p.id);
  return c.json({
    page: pageRow(p),
    version: ver && { id: ver.id, at: ver.at, copy: !!ver.copy },
    data: d && {
      ...d,
      network: undefined,
      hasNetwork: !!d.network?.length,
      original: fs.existsSync(pages.filePath(p.id)),
      links: d.links.slice(0, 1000),
      images: d.images.slice(0, 300),
      schema: d.schema.slice(0, 20),
    },
    plain: d ? asPlainData(d) : null,
    versions: one('SELECT COUNT(*) n FROM versions WHERE page_id=?', p.id)!.n,
    watches: all('SELECT * FROM watches WHERE page_id=? AND state=?', p.id, 'on').map(watch.watchRow),
    collections: all(
      'SELECT c.id,c.name,c.color FROM collection_items i JOIN collections c ON c.id=i.collection_id WHERE i.page_id=?',
      p.id,
    ),
    kit: one('SELECT id FROM kits WHERE host=?', p.host)?.id,
    near,
    prices: d?.kind === 'product' ? pages.prices(p.id).length : 0,
    change: one('SELECT id,title,at FROM changes WHERE page_id=? ORDER BY at DESC LIMIT 1', p.id),
  });
});
app.delete('/pages/:id', (c) => {
  const p = need(c.req.param('id')!);
  pages.removePage(p.id);
  log(c, `Deleted ${p.title}`);
  return c.json({ ok: true });
});
const FRAME =
  "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline' data:; font-src 'self' data:; media-src 'none'; frame-ancestors 'self'; sandbox allow-same-origin";
app.get('/copies/:v', (c) => {
  const h = pages.loadCopy(c.req.param('v'));
  return new Response(h ?? '<!doctype html><body style="font:15px system-ui;padding:40px;color:#5C6866">There’s no picture of this page.', {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': FRAME,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    },
  });
});
app.get('/pages/:id/picture/:k', (c) => {
  const p = need(c.req.param('id')!);
  const f = pages.picturePath(c.req.query('v') ?? p.version_id, c.req.param('k'));
  if (!fs.existsSync(f)) return say(c, 'No picture yet', 404);
  const b = fs.readFileSync(f);
  const type = b[0] === 0x89 ? 'image/png' : 'image/jpeg';
  return new Response(b as any, {
    headers: {
      'content-type': type,
      'cache-control': 'private, max-age=86400',
      ...(c.req.query('save') ? { 'content-disposition': `attachment; filename="${p.host}-${c.req.param('k')}.${type.slice(6)}"` } : {}),
    },
  });
});
app.get('/pages/:id/file', (c) => {
  const p = need(c.req.param('id')!);
  const d = pages.dataOf(p.version_id);
  const f = pages.filePath(p.id);
  if (!fs.existsSync(f)) return say(c, 'The original isn’t saved here', 404);
  return file(c, d?.file?.name ?? 'file', 'application/octet-stream', fs.readFileSync(f));
});
const STEP = z.discriminatedUnion('do', [
  z.object({ do: z.literal('click'), target: z.string().min(1, 'Say what to press') }),
  z.object({ do: z.literal('type'), target: z.string().min(1, 'Say where to type'), text: z.string() }),
  z.object({ do: z.literal('choose'), target: z.string().min(1), value: z.string() }),
  z.object({ do: z.literal('scroll'), times: z.number().int().min(1).max(30).optional() }),
  z.object({ do: z.literal('wait'), target: z.string().optional(), seconds: z.number().min(0).max(20).optional() }),
  z.object({ do: z.literal('press'), key: z.string().min(1) }),
  z.object({ do: z.literal('more'), target: z.string().min(1, 'Say which button'), times: z.number().int().min(1).max(20).optional() }),
  z.object({ do: z.literal('picture') }),
]);
app.post('/pages/:id/again', async (c) => {
  const p = need(c.req.param('id')!);
  const b = await read(
    c,
    z.object({
      way: z.enum(['auto', 'plain', 'browser']).optional(),
      pictures: z.array(z.enum(['desktop', 'phone'])).optional(),
      network: z.boolean().optional(),
      steps: z.array(STEP).max(30).optional(),
    }),
  );
  const g = await pages.get(p.url, {
    fresh: true,
    way: b.way,
    signal: c.req.raw.signal,
    browser: b.pictures || b.network || b.steps ? { pictures: b.pictures, network: b.network, steps: b.steps as Step[] } : undefined,
  });
  return c.json({ id: g.id, changed: g.changed, credits: g.credits, unchanged: !!g.data.how.unchanged, log: g.data.how.steps });
});
app.get('/pages/:id/network', (c) => {
  const p = need(c.req.param('id')!);
  const d = p.version_id ? pages.dataOf(p.version_id) : null;
  return c.json({ items: d?.network ?? null });
});
app.get('/pages/:id/fields', (c) => {
  const p = need(c.req.param('id')!);
  const d = pages.dataOf(p.version_id)!;
  return c.json({
    suggested: suggest(d),
    templates: all('SELECT id,name,host,fields FROM templates ORDER BY (host=?) DESC, created DESC', p.host).map((t) => ({
      ...t,
      fields: json(t.fields, []),
    })),
    title: d.title,
  });
});
const FIELDS = z
  .array(
    z.object({
      name: z.string().trim().min(1, 'Give each detail a name').max(80),
      type: z.enum(['text', 'number', 'price', 'date', 'yes_no', 'link', 'image', 'list', 'size']).optional(),
      where: z.string().max(500).optional(),
    }),
  )
  .min(1, 'Add at least one detail')
  .max(60);
app.post('/pages/:id/pick', async (c) => {
  const p = need(c.req.param('id')!);
  const b = await read(c, z.object({ fields: FIELDS, ai: z.boolean().optional() }));
  return c.json(await pickFields(p.id, b.fields as Field[], !!b.ai, null));
});
app.post('/pages/:id/where', async (c) => {
  const p = need(c.req.param('id')!);
  const b = await read(c, z.object({ el: z.string() }));
  const d = parse(pages.savedHtml(p.version_id));
  number(d);
  return c.json({ where: selectorFor(d, b.el) });
});
app.post('/schema', async (c) => c.json({ fields: fromSchema(await c.req.json().catch(() => ({}))) }));
app.get('/templates', (c) =>
  c.json(all('SELECT * FROM templates ORDER BY created DESC').map((t) => ({ ...t, fields: json(t.fields, []) }))),
);
app.post('/templates', async (c) => {
  const b = await read(
    c,
    z.object({ name: z.string().trim().min(1, 'Give it a name').max(80), host: z.string().optional(), fields: FIELDS }),
  );
  const id = newId('t');
  insert('templates', { id, name: b.name, host: b.host ?? null, fields: JSON.stringify(b.fields), created: now() });
  return c.json({ id });
});
app.delete('/templates/:id', (c) => {
  run('DELETE FROM templates WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.get('/recipes', (c) =>
  c.json(
    all('SELECT * FROM recipes WHERE host=? OR host IS NULL ORDER BY created DESC', c.req.query('host') ?? '').map((t) => ({
      ...t,
      steps: json(t.steps, []),
    })),
  ),
);
app.post('/recipes', async (c) => {
  const b = await read(c, z.object({ name: z.string().trim().min(1, 'Give it a name'), host: z.string(), steps: z.array(STEP).min(1) }));
  const id = newId('r');
  insert('recipes', { id, name: b.name, host: b.host, steps: JSON.stringify(b.steps), created: now() });
  return c.json({ id });
});
app.delete('/recipes/:id', (c) => {
  run('DELETE FROM recipes WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.get('/pages/:id/history', (c) => {
  const p = need(c.req.param('id')!);
  const d = p.version_id ? pages.dataOf(p.version_id) : null;
  return c.json({
    page: pageRow(p),
    how: d?.how ?? null,
    words: d?.words,
    notes: d?.notes ?? [],
    uses: all('SELECT at,what,credits,ms,how,ok,saved FROM usage WHERE page_id=? ORDER BY at DESC LIMIT 30', p.id),
    versions: all('SELECT id,at,copy FROM versions WHERE page_id=? ORDER BY at DESC LIMIT 60', p.id),
  });
});
/** Pages from other shops whose name shares most words with this one. */
const alike = (title: string, list: any[]) => {
  const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
  const w = words(title);
  return list
    .map((x) => ({ ...x, score: [...words(x.title)].filter((y) => w.has(y)).length / Math.max(1, w.size) }))
    .filter((x) => x.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
};
app.get('/pages/:id/prices', (c) => {
  const p = need(c.req.param('id')!);
  const d = pages.dataOf(p.version_id)!;
  const w = one("SELECT * FROM watches WHERE page_id=? AND state='on' ORDER BY created LIMIT 1", p.id);
  return c.json({
    page: pageRow(p),
    image: d.image,
    details: d.details,
    prices: pages.prices(p.id),
    first: one('SELECT MIN(at) t FROM versions WHERE page_id=?', p.id)!.t,
    looks: one('SELECT COUNT(*) n FROM usage WHERE page_id=? AND ok=1', p.id)!.n,
    watch: w ? watch.watchRow(w) : null,
    same: alike(
      p.title,
      all(`SELECT ${page_} FROM pages WHERE kind='product' AND host!=? AND state='ok' ORDER BY read_at DESC LIMIT 200`, p.host),
    ),
  });
});
const EXPORTS: Record<string, [string, string]> = {
  csv: ['text/csv; charset=utf-8', 'csv'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx'],
  json: ['application/json', 'json'],
  md: ['text/markdown; charset=utf-8', 'md'],
  txt: ['text/plain; charset=utf-8', 'txt'],
  html: ['text/html; charset=utf-8', 'html'],
};
app.get('/pages/:id/export', (c) => {
  const p = need(c.req.param('id')!);
  const d = pages.dataOf(p.version_id)!;
  const as = c.req.query('as') ?? 'csv';
  const e = EXPORTS[as];
  if (!e) return say(c, 'We don’t have that format');
  const t = asTable(d);
  const body =
    as === 'csv'
      ? `\ufeff${toCsv(t.head, t.rows)}`
      : as === 'xlsx'
        ? toXlsx([
            { name: 'Data', head: t.head, rows: t.rows },
            ...(d.tables.length > 1
              ? d.tables.slice(0, 20).map((x, i) => ({ name: x.title || `Table ${i + 1}`, head: x.head, rows: x.rows }))
              : []),
          ])
        : as === 'json'
          ? JSON.stringify(asPlainData(d), null, 2)
          : as === 'md'
            ? `# ${d.title}\n\n${d.text}\n`
            : as === 'txt'
              ? d.plain
              : pages.savedHtml(p.version_id);
  return file(c, `${(d.file?.name ?? d.title).replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 60)}.${e[1]}`, e[0], body);
});
app.get('/compare', (c) => {
  const a = c.req.query('a')!,
    b = c.req.query('b')!;
  const x = one('SELECT v.*, p.title, p.url, p.icon, p.host FROM versions v JOIN pages p ON p.id=v.page_id WHERE v.id=?', a),
    y = one('SELECT v.*, p.title, p.url, p.icon, p.host FROM versions v JOIN pages p ON p.id=v.page_id WHERE v.id=?', b);
  if (!x || !y) return say(c, 'One of these isn’t saved any more', 404);
  const A = json<PageData>(x.data, null as any),
    B = json<PageData>(y.data, null as any);
  const side = (r: Row, d: PageData) => ({
    id: r.id,
    page: r.page_id,
    title: d.title,
    url: r.url,
    icon: r.icon,
    host: r.host,
    at: r.at,
    text: d.text,
    kind: d.kind,
    format: d.file?.format,
  });
  return c.json({ a: side(x, A), b: side(y, B), changes: compare(A, B) });
});

// ---- files
app.post('/files', async (c) => {
  const f = (await c.req.parseBody()).file;
  if (!(f instanceof File)) return say(c, 'Choose a file first');
  const g = await pages.addFile(f.name.slice(0, 200), f.type, Buffer.from(await f.arrayBuffer()));
  return c.json({ id: g.id });
});

// ---- sites and many links
app.post('/map', async (c) => {
  const b = await read(c, z.object({ url: z.string().trim().min(1, 'Paste a link first'), subs: z.boolean().optional() }));
  const m = await mapSite(b.url, { max: 2000, subs: b.subs, followRobots: settings().followRobots, signal: c.req.raw.signal });
  spend({
    kind: 'site',
    name: m.host,
    what: 'Listed its pages',
    credits: m.host.endsWith('.example') && !COUNT_SAMPLES ? 0 : CREDITS.page,
    host: m.host,
  });
  const have = new Set(all('SELECT url FROM pages WHERE host=?', m.host).map((x) => x.url));
  return c.json({ ...m, pages: m.pages.slice(0, 2000).map((p) => ({ ...p, have: have.has(p.url) })) });
});
app.post('/sites', async (c) => {
  const b = await read(
    c,
    z.object({
      url: z.string().trim().min(1, 'Paste a link first'),
      max: z.number().int().min(1).max(LIMITS.sitePages),
      depth: z.number().int().min(1).max(20).optional(),
      keep: z.array(z.string()).optional(),
      skip: z.array(z.string()).optional(),
      subs: z.boolean().optional(),
      cap: z.number().int().min(1).optional(),
      way: z.enum(['auto', 'plain', 'browser']).optional(),
      collection: z.string().optional(),
    }),
  );
  return c.json({ id: jobs.startSite({ ...b, depth: b.depth ?? 9 }) });
});
app.post('/bulk', async (c) => {
  const b = await read(
    c,
    z.object({
      urls: z
        .array(z.string())
        .min(1, 'Paste at least one link')
        .max(LIMITS.bulkLinks, `That’s more than ${LIMITS.bulkLinks.toLocaleString('en-US')} links. Split it into parts.`),
      fields: FIELDS.optional(),
      title: z.string().optional(),
      collection: z.string().optional(),
      cap: z.number().int().min(1).optional(),
    }),
  );
  return c.json({
    id: jobs.startMany({ urls: b.urls, fields: b.fields as Field[], collection: b.collection, cap: b.cap }, { title: b.title }),
  });
});
app.get('/jobs', (c) =>
  c.json(
    all(
      "SELECT id,type,title,state,why,done,total,failed,credits,created,finished FROM jobs WHERE type IN ('site','bulk') AND parent IS NULL ORDER BY created DESC LIMIT 100",
    ),
  ),
);
app.get('/jobs/:id', (c) => {
  const j = jobs.job(c.req.param('id')!);
  if (!j) return say(c, 'This isn’t here any more', 404);
  const state = c.req.query('state');
  return c.json({
    job: { ...j, words: j.why && j.why in WORDS ? WORDS[j.why as keyof typeof WORDS] : null },
    items: jobs.items(j.id, { state: state || undefined, limit: 300 }).map((i: Row) => ({ ...i, image: face(i.version_id) })),
    kinds: all(
      "SELECT p.kind, COUNT(*) n FROM job_items i JOIN pages p ON p.id=i.page_id WHERE i.job_id=? AND i.state='done' GROUP BY p.kind ORDER BY n DESC",
      j.id,
    ),
  });
});
app.get('/jobs/:id/rows', (c) => {
  const r = jobs.rowsOf(c.req.param('id')!);
  return c.json({ head: r.head, rows: r.rows.slice(0, 500), total: r.rows.length });
});
app.get('/jobs/:id/export', (c) => {
  const j = jobs.job(c.req.param('id')!);
  if (!j) return say(c, 'This isn’t here any more', 404);
  const as = c.req.query('as') ?? 'csv';
  const r = jobs.rowsOf(j.id);
  const cell = (v: unknown) =>
    v === null || v === undefined
      ? ''
      : typeof v === 'object'
        ? 'amount' in (v as any)
          ? String((v as any).amount)
          : Array.isArray(v)
            ? v.join(', ')
            : JSON.stringify(v)
        : String(v);
  const rows = r.rows.map((x) => r.head.map((h) => cell(x[h])));
  if (as === 'zip') {
    const files: Record<string, string> = {};
    for (const i of all(
      "SELECT p.version_id,p.url FROM job_items i JOIN pages p ON p.id=i.page_id WHERE i.job_id=? AND i.state='done'",
      j.id,
    )) {
      const d = pages.dataOf(i.version_id);
      if (!d) continue;
      let n = new URL(i.url).pathname.replace(/^\/|\/$/g, '').replace(/[^\w/-]+/g, '-') || 'home';
      while (files[`${n}.md`]) n += '-2';
      files[`${n}.md`] = `# ${d.title}\n\n${d.url}\n\n${d.text}\n`;
    }
    return file(c, `${j.title}.zip`, 'application/zip', zip(files));
  }
  return as === 'xlsx'
    ? file(c, `${j.title}.xlsx`, EXPORTS.xlsx[0], toXlsx([{ name: 'Data', head: r.head, rows }]))
    : as === 'json'
      ? file(c, `${j.title}.json`, 'application/json', JSON.stringify(r.rows, null, 2))
      : file(c, `${j.title}.csv`, EXPORTS.csv[0], `\ufeff${toCsv(r.head, rows)}`);
});
app.post('/jobs/:id/:do', async (c) => {
  const { id } = c.req.param();
  switch (c.req.param('do')) {
    case 'pause':
      jobs.pause(id);
      break;
    case 'resume':
      jobs.resume(id);
      break;
    case 'stop':
      jobs.cancel(id);
      break;
    case 'retry':
      return c.json({ n: jobs.retry(id, ((await c.req.json().catch(() => ({}))) as any).item) });
    case 'collect': {
      const b = await read(c, z.object({ collection: z.string() }));
      for (const i of all("SELECT page_id FROM job_items WHERE job_id=? AND state='done' AND page_id IS NOT NULL", id))
        run('INSERT OR IGNORE INTO collection_items(collection_id,page_id,added) VALUES(?,?,?)', b.collection, i.page_id, now());
      break;
    }
    default:
      return say(c, 'We don’t know that one', 404);
  }
  return c.json({ ok: true });
});
app.delete('/jobs/:id', (c) => {
  jobs.removeJob(c.req.param('id')!);
  return c.json({ ok: true });
});

// ---- search and answers
app.get('/sources', (c) =>
  c.json({
    free: Object.entries(FREE).map(([id, x]) => ({ id, ...x })),
    web: providers.hasSearch(),
    country: providers.searchBrand() === 'brave',
    ai: providers.hasAi(),
  }),
);
app.post('/search', async (c) => {
  const b = await read(
    c,
    z.object({
      query: z.string().trim().min(1, 'Type what you’re looking for').max(500),
      source: z.string().optional(),
      when: z.enum(['', 'day', 'week', 'month', 'year']).optional(),
      country: z.string().max(2).optional(),
      language: z.string().max(5).optional(),
      only: z.array(z.string()).optional(),
      never: z.array(z.string()).optional(),
    }),
  );
  const { hold } = await import('./credits.ts');
  const free = hold(CREDITS.search);
  try {
    const r = await providers.search(b.query, { ...b, count: 20 });
    spend({ kind: 'search', name: b.query, what: 'Searched', credits: CREDITS.search });
    const id = newId('q');
    insert('searches', {
      id,
      query: b.query,
      filters: JSON.stringify({ ...b, query: undefined }),
      results: JSON.stringify(r.value),
      provider: r.by,
      at: now(),
    });
    return c.json({ id });
  } finally {
    free();
  }
});
app.get('/searches', (c) =>
  c.json(
    all('SELECT id,query,filters,provider,at,json_array_length(results) n FROM searches ORDER BY at DESC LIMIT 100').map((s) => ({
      ...s,
      filters: json(s.filters, {}),
    })),
  ),
);
app.get('/searches/:id', (c) => {
  const s = one('SELECT * FROM searches WHERE id=?', c.req.param('id')!);
  if (!s) return say(c, 'This isn’t here any more', 404);
  const r = json<any[]>(s.results, []);
  return c.json({ ...s, filters: json(s.filters, {}), results: r.map((h) => ({ ...h, page: pages.pageByUrl(h.url)?.id })) });
});
app.delete('/searches/:id', (c) => {
  run('DELETE FROM searches WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.post('/answers', async (c) => {
  const b = await read(
    c,
    z.object({
      question: z.string().trim().min(2, 'Type your question').max(2000),
      mode: z.enum(['quick', 'deep']).optional(),
      collection: z.string().optional(),
      source: z.string().optional(),
      only: z.array(z.string()).optional(),
      parent: z.string().optional(),
      maxPages: z.number().int().min(1).max(60).optional(),
    }),
  );
  if (!b.collection && b.source === 'web' && !providers.hasSearch()) throw new Stop('needs_search');
  return c.json({ id: ask(b) });
});
app.get('/answers', (c) => c.json(answers()));
app.get('/answers/:id', (c) => {
  const a = answer(c.req.param('id')!);
  return a ? c.json(a) : say(c, 'This isn’t here any more', 404);
});
app.post('/answers/:id/stop', (c) => {
  stopAnswer(c.req.param('id')!);
  return c.json({ ok: true });
});
app.delete('/answers/:id', (c) => {
  stopAnswer(c.req.param('id')!);
  run('DELETE FROM answers WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.get('/answers/:id/export', (c) => {
  const a = answer(c.req.param('id')!);
  if (!a?.body) return say(c, 'There’s nothing to save yet', 404);
  const b = a.body;
  const cell = (x: string) =>
    String(x ?? '')
      .replace(/\|/g, '\\|')
      .replace(/\s+/g, ' ');
  const side = b.compare?.rows?.length
    ? `## Side by side\n\n| ${b.compare.columns.map(cell).join(' | ')} |\n|${b.compare.columns.map(() => ' --- |').join('')}\n${b.compare.rows.map((r: any) => `| ${r.cells.map(cell).join(' | ')} [${r.source}] |`).join('\n')}\n\n`
    : '';
  // Without an AI model the closest parts of the pages are the answer, so they go in the file too.
  const bits = (s: any) => (b.kind === 'closest' && !s.quote ? (s.bits ?? []).map((x: any) => `\n   > ${cell(x.text)}`).join('\n') : '');
  return file(
    c,
    `${a.question.slice(0, 50)}.md`,
    EXPORTS.md[0],
    `# ${a.question}\n\n${b.answer ?? 'The closest parts of the pages, without an AI model.'}\n\n${(b.sections ?? []).map((s: any) => `## ${s.title}\n\n${s.text} ${s.sources.map((n: number) => `[${n}]`).join('')}`).join('\n\n')}\n\n${side}${b.disagree?.length ? `## Where the pages disagree\n\n${b.disagree.map((d: any) => `- ${d.about}: ${d.sides.map((s: any) => `${s.says} [${s.source}]`).join('; ')}. ${d.note}`).join('\n')}\n\n` : ''}${b.missing?.length ? `## What we couldn’t find\n\n${b.missing.map((m: string) => `- ${m}`).join('\n')}\n\n` : ''}## Pages\n\n${a.sources.map((s: any) => `${s.n}. [${s.title}](${s.url})${s.quote ? `\n   > ${s.quote}` : ''}${bits(s)}`).join('\n')}\n`,
  );
});

// ---- brands
app.post('/brands', async (c) => {
  const b = await read(c, z.object({ url: z.string().trim().min(1, 'Paste a link first'), fresh: z.boolean().optional() }));
  return c.json({ id: await makeKit(b.url, { fresh: b.fresh }) });
});
app.get('/brands', (c) => c.json(kits()));
app.get('/brands/:id', (c) => {
  const k = kit(c.req.param('id')!);
  return k
    ? c.json({
        ...k,
        formats: DESIGN_FORMATS.map(({ id, name, file, about }) => ({ id, name, file, about })),
        checks: k.design.contrast.length
          ? k.design.contrast
          : k.design.colors.slice(1, 4).map((x) => ({
              text: x.hex,
              on: k.design.colors[0].hex,
              ratio: contrast(x.hex, k.design.colors[0].hex),
              ok: contrast(x.hex, k.design.colors[0].hex) >= 4.5,
              where: x.role,
            })),
      })
    : say(c, 'This isn’t here any more', 404);
});
app.delete('/brands/:id', (c) => {
  removeKit(c.req.param('id')!);
  return c.json({ ok: true });
});
/** The guide with its logos inside it, so it opens anywhere. */
const guideOf = async (k: NonNullable<ReturnType<typeof kit>>, day: string) => {
  const logos: { src: string; kind: string }[] = [];
  for (const l of k.brand.logos.slice(0, 4)) {
    if (l.svg) logos.push({ src: `data:image/svg+xml;base64,${Buffer.from(l.svg).toString('base64')}`, kind: l.kind });
    else if (l.url) {
      const r = await asset(l.url);
      const type = r.headers.get('content-type') ?? '';
      if (r.ok && type.startsWith('image/'))
        logos.push({ src: `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`, kind: l.kind });
    }
  }
  return brandGuide(k.brand, k.design, k.host, day, logos);
};
app.get('/brands/:id/export', async (c) => {
  const k = kit(c.req.param('id')!);
  if (!k) return say(c, 'This isn’t here any more', 404);
  const day = new Date(k.at).toISOString().slice(0, 10);
  const as = c.req.query('as') ?? 'design-md';
  if (as === 'guide') return file(c, `${k.name} brand guide.html`, 'text/html; charset=utf-8', await guideOf(k, day));
  if (as === 'zip')
    return file(
      c,
      `${k.name}-design.zip`,
      'application/zip',
      zip({
        'Brand guide.html': await guideOf(k, day),
        ...Object.fromEntries(DESIGN_FORMATS.map((f) => [f.file, f.make(k.design, k.host, day)])),
        'brand.json': JSON.stringify(k.brand, null, 2),
      }),
    );
  const f = DESIGN_FORMATS.find((x) => x.id === as);
  if (!f) return say(c, 'We don’t have that format');
  const t = f.make(k.design, k.host, day);
  return c.req.query('save') ? file(c, f.file, 'text/plain; charset=utf-8', t) : c.json({ file: f.file, text: t });
});

// ---- watching
app.get('/watching', (c) =>
  c.json({
    watches: watch.watches().map((w: any) => ({ ...w, image: face(one('SELECT version_id v FROM pages WHERE id=?', w.page_id)?.v) })),
    changes: all(
      'SELECT c.id,c.at,c.title,c.seen,c.page_id,c.detail,c.after_id,p.title page,p.icon,p.host,p.kind FROM changes c JOIN pages p ON p.id=c.page_id ORDER BY c.at DESC LIMIT 100',
    ).map((x) => ({ ...x, image: face(x.after_id), detail: json<any[]>(x.detail, []).slice(0, 4) })),
    // Everything else worth knowing: work that finished or failed, automations with something new, limits.
    news: all("SELECT id,at,kind,title,body,link,seen FROM notices WHERE link NOT LIKE '/watching/changes/%' ORDER BY at DESC LIMIT 60"),
    every: watch.EVERY,
    rules: watch.RULES,
    look: CREDITS.look,
  }),
);
const RULE = z
  .object({
    when: z.enum(['any', 'price_drop', 'price_below', 'price_any', 'restock', 'word', 'new_items', 'field', 'look']),
    value: z.string().max(200).optional(),
    field: z.string().max(80).optional(),
  })
  .refine((r) => r.when !== 'price_below' || Number(r.value?.replace(/[^\d.]/g, '')) > 0, 'Add a price')
  .refine((r) => r.when !== 'word' || !!r.value?.trim(), 'Add a word to look for');
app.post('/watching', async (c) => {
  const b = await read(
    c,
    z.object({
      urls: z.array(z.string().trim().min(1)).max(50).optional(),
      pages: z.array(z.string()).max(50).optional(),
      rule: RULE,
      every: z.number().int().min(15).max(43_200),
      name: z.string().max(120).optional(),
      days: z.number().int().optional(),
    }),
  );
  const ids: string[] = [];
  for (const p of b.pages ?? [])
    ids.push(await watch.startWatch({ page: p, rule: b.rule as Rule, every: b.every, name: b.name, days: b.days }));
  for (const u of b.urls ?? [])
    ids.push(await watch.startWatch({ url: u, rule: b.rule as Rule, every: b.every, name: b.name, days: b.days }));
  if (!ids.length) return say(c, 'Choose a page to watch');
  return c.json({ ids });
});
app.get('/watching/:id', (c) => {
  const w = one(
    'SELECT w.*, p.url, p.host, p.icon, p.title page_title, p.kind FROM watches w JOIN pages p ON p.id=w.page_id WHERE w.id=?',
    c.req.param('id')!,
  );
  if (!w) return say(c, 'This isn’t here any more', 404);
  const d = pages.dataOf(w.base_version);
  return c.json({
    ...watch.watchRow(w),
    image: d?.image ?? null,
    copy: one('SELECT copy FROM versions WHERE id=?', w.base_version)?.copy ? w.base_version : null,
    mark: /price/.test(json(w.rule, { when: '' }).when) ? (d?.details.find((x) => x.key === 'price')?.source.el ?? null) : null,
    changes: all('SELECT id,at,title,detail FROM changes WHERE watch_id=? ORDER BY at DESC LIMIT 60', w.id).map((x) => ({
      ...x,
      detail: json(x.detail, []),
    })),
    looks: all("SELECT at,credits,ok,how FROM usage WHERE page_id=? AND kind='watch' ORDER BY at DESC LIMIT 60", w.page_id),
    every_: watch.EVERY,
    rules: watch.RULES,
    labels: d?.details.map((x) => x.label) ?? [],
    prices: w.kind === 'product' ? pages.prices(w.page_id) : [],
  });
});
app.patch('/watching/:id', async (c) => {
  const b = await read(
    c,
    z.object({
      state: z.enum(['on', 'paused']).optional(),
      every: z.number().int().min(15).max(43_200).optional(),
      rule: RULE.optional(),
      name: z.string().trim().min(1).max(120).optional(),
    }),
  );
  const id = c.req.param('id')!;
  const w = one('SELECT * FROM watches WHERE id=?', id);
  if (!w) return say(c, 'This isn’t here any more', 404);
  patch('watches', id, {
    ...(b.name ? { name: b.name } : {}),
    ...(b.rule ? { rule: JSON.stringify(b.rule) } : {}),
    ...(b.every ? { every: b.every, next_at: now() + b.every * 60_000 } : {}),
    ...(b.state ? { state: b.state, why: null, next_at: now() + (b.every ?? w.every) * 60_000 } : {}),
    id,
  });
  return c.json({ ok: true });
});
app.delete('/watching/:id', (c) => {
  run('DELETE FROM watches WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.post('/watching/:id/look', async (c) => c.json(await watch.look(c.req.param('id')!)));
app.get('/changes/:id', (c) => {
  const x = one(
    'SELECT c.*, p.title page, p.url, p.icon, p.host, p.kind FROM changes c JOIN pages p ON p.id=c.page_id WHERE c.id=?',
    c.req.param('id')!,
  );
  if (!x) return say(c, 'This isn’t here any more', 404);
  run('UPDATE changes SET seen=1 WHERE id=?', x.id);
  if (one('SELECT version_id v FROM pages WHERE id=?', x.page_id)?.v === x.after_id)
    patch('pages', x.page_id, { note: null, note_level: null });
  const A = pages.dataOf(x.before_id),
    B = pages.dataOf(x.after_id);
  const t = (v: string) => one('SELECT at, copy FROM versions WHERE id=?', v);
  const w = x.watch_id ? one('SELECT * FROM watches WHERE id=?', x.watch_id) : undefined;
  return c.json({
    ...x,
    detail: json(x.detail, []),
    image: B?.image ?? A?.image ?? null,
    before: A && { id: x.before_id, ...t(x.before_id) },
    after: B && { id: x.after_id, ...t(x.after_id) },
    prices: x.kind === 'product' ? pages.prices(x.page_id) : [],
    watch: w ? watch.watchRow(w) : null,
    more: all('SELECT id,at,title FROM changes WHERE page_id=? AND id!=? ORDER BY at DESC LIMIT 8', x.page_id, x.id),
  });
});
app.post('/changes/seen', (c) => {
  run('UPDATE changes SET seen=1');
  run('UPDATE notices SET seen=1');
  run("UPDATE pages SET note=NULL, note_level=NULL WHERE note_level='change'");
  return c.json({ ok: true });
});

// ---- automations
const FLOW = z.object({
  name: z.string().trim().min(1, 'Give it a name').max(120),
  state: z.enum(['on', 'off']).optional(),
  body: z.object({
    every: z.number().int().min(0).max(43_200),
    cap: z.number().int().min(1).max(2000),
    steps: z
      .array(z.object({ do: z.enum(Object.keys(STEP_NAMES) as [string, ...string[]]) }).loose())
      .min(1, 'Add at least one step')
      .max(20),
  }),
});
const checkFlow = (b: Flow): string | null => {
  for (const [i, s] of b.steps.entries()) {
    const n = `Step ${i + 1}: `;
    if (i === 0 && !['read', 'site', 'search', 'collection'].includes(s.do)) return 'Start with something to read';
    if (s.do === 'read' && !s.urls?.filter(Boolean).length) return `${n}add at least one link`;
    if (s.do === 'site' && !s.url) return `${n}add the site’s address`;
    if (s.do === 'search' && !s.query?.trim()) return `${n}say what to search for`;
    if ((s.do === 'collection' || s.do === 'save') && !one('SELECT 1 x FROM collections WHERE id=?', s.id))
      return `${n}choose a collection`;
    if (s.do === 'pick' && !s.fields?.filter((f) => f.name).length) return `${n}name at least one detail`;
    if (s.do === 'keep' && (!s.field || !String(s.value ?? '').trim())) return `${n}say what to keep`;
  }
  return null;
};
app.get('/automations', (c) => c.json({ flows: flows(), names: STEP_NAMES }));
app.post('/automations', async (c) => {
  const b = await read(c, FLOW);
  const e = checkFlow(b.body as Flow);
  return e ? say(c, e) : c.json({ id: saveFlow({ name: b.name, body: b.body as Flow, state: b.state }) });
});
app.get('/automations/:id', (c) => {
  const w = one('SELECT * FROM workflows WHERE id=?', c.req.param('id')!);
  return w
    ? c.json({
        ...flowRow(w),
        runs: flowRuns(w.id),
        versions: all('SELECT version,at,body FROM workflow_versions WHERE workflow_id=? ORDER BY version DESC LIMIT 30', w.id).map(
          (v) => ({ ...v, body: json(v.body, null) }),
        ),
      })
    : say(c, 'This isn’t here any more', 404);
});
app.put('/automations/:id', async (c) => {
  const b = await read(c, FLOW);
  const e = checkFlow(b.body as Flow);
  return e ? say(c, e) : c.json({ id: saveFlow({ id: c.req.param('id')!, name: b.name, body: b.body as Flow, state: b.state }) });
});
app.delete('/automations/:id', (c) => {
  run('DELETE FROM jobs WHERE parent=?', c.req.param('id')!);
  run('DELETE FROM workflows WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.post('/automations/:id/run', async (c) => {
  const b = await read(c, z.object({ trial: z.boolean().optional() }));
  if (!one('SELECT 1 x FROM workflows WHERE id=?', c.req.param('id')!)) return say(c, 'This isn’t here any more', 404);
  return c.json({ id: await runFlow(c.req.param('id')!, { trial: b.trial }) });
});
app.get('/runs/:id', (c) => {
  const r = one("SELECT * FROM jobs WHERE id=? AND type='workflow'", c.req.param('id')!);
  return r
    ? c.json({ ...r, input: json(r.input, {}), result: { ...json<any>(r.result, {}), seen: undefined } })
    : say(c, 'This isn’t here any more', 404);
});
app.get('/runs/:id/export', (c) => {
  const r = one("SELECT * FROM jobs WHERE id=? AND type='workflow'", c.req.param('id')!);
  if (!r) return say(c, 'This isn’t here any more', 404);
  const rows = json<any>(r.result, {}).rows ?? [];
  const head = [...new Set<string>(rows.flatMap((x: any) => Object.keys(x.values)))];
  const t = rows.map((x: any) => [...head.map((h) => x.values[h] ?? ''), x.title, x.url]);
  return c.req.query('as') === 'xlsx'
    ? file(c, `${r.title}.xlsx`, EXPORTS.xlsx[0], toXlsx([{ name: 'Results', head: [...head, 'Page', 'Link'], rows: t }]))
    : file(c, `${r.title}.csv`, EXPORTS.csv[0], `\ufeff${toCsv([...head, 'Page', 'Link'], t)}`);
});

// ---- collections
const COLORS = ['#D0573A', '#5B7FA6', '#C39A3B', '#7C828C', '#5E8C61', '#8E6BA8', '#B0647A', '#4A8F97'];
app.get('/collections', (c) =>
  c.json(
    all(
      'SELECT c.id,c.name,c.color,COUNT(i.page_id) n FROM collections c LEFT JOIN collection_items i ON i.collection_id=c.id GROUP BY c.id ORDER BY c.created',
    ).map((x) => ({
      ...x,
      faces: all(
        'SELECT p.title,p.host,p.icon,p.version_id FROM collection_items i JOIN pages p ON p.id=i.page_id WHERE i.collection_id=? ORDER BY i.added DESC LIMIT 4',
        x.id,
      ).map((p) => ({ title: p.title, host: p.host, icon: p.icon, image: face(p.version_id), version: p.version_id })),
    })),
  ),
);
app.post('/collections', async (c) => {
  const b = await read(
    c,
    z.object({
      name: z.string().trim().min(1, 'Give it a name').max(80),
      color: z
        .string()
        .regex(/^#[0-9a-f]{6}$/i)
        .optional(),
    }),
  );
  if (one('SELECT 1 x FROM collections WHERE lower(name)=lower(?)', b.name)) return say(c, 'You already have one with that name');
  const id = newId('col');
  insert('collections', {
    id,
    name: b.name,
    color: b.color ?? COLORS[one('SELECT COUNT(*) n FROM collections')!.n % COLORS.length],
    created: now(),
  });
  return c.json({ id });
});
app.get('/collections/:id', (c) => {
  const x = one('SELECT * FROM collections WHERE id=?', c.req.param('id')!);
  if (!x) return say(c, 'This isn’t here any more', 404);
  const q = c.req.query('q')?.trim();
  return c.json({
    ...x,
    colors: COLORS,
    pages: all(
      `SELECT ${page_
        .split(',')
        .map((k) => `p.${k}`)
        .join(
          ',',
        )}, i.added FROM collection_items i JOIN pages p ON p.id=i.page_id WHERE i.collection_id=? ORDER BY i.added DESC LIMIT 500`,
      x.id,
    ).map(pageRow),
    passages: q ? pages.findPassages(q, { collection: x.id, count: 30 }) : [],
    words: one('SELECT COUNT(*) n FROM passages p JOIN collection_items i ON i.page_id=p.page_id WHERE i.collection_id=?', x.id)!.n,
  });
});
app.patch('/collections/:id', async (c) => {
  const b = await read(
    c,
    z.object({
      name: z.string().trim().min(1).max(80).optional(),
      color: z
        .string()
        .regex(/^#[0-9a-f]{6}$/i)
        .optional(),
      refresh: z.number().int().min(0).optional(),
    }),
  );
  patch('collections', c.req.param('id')!, { ...b, id: c.req.param('id')! });
  return c.json({ ok: true });
});
app.delete('/collections/:id', (c) => {
  run('DELETE FROM collections WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.post('/collections/:id/pages', async (c) => {
  const b = await read(c, z.object({ pages: z.array(z.string()).optional(), urls: z.array(z.string()).optional() }));
  for (const p of b.pages ?? [])
    run('INSERT OR IGNORE INTO collection_items(collection_id,page_id,added) VALUES(?,?,?)', c.req.param('id')!, p, now());
  const urls = (b.urls ?? []).map((u) => u.trim()).filter(Boolean);
  if (urls.length === 1) {
    const g = await pages.get(urls[0]);
    run('INSERT OR IGNORE INTO collection_items(collection_id,page_id,added) VALUES(?,?,?)', c.req.param('id')!, g.id, now());
  }
  return c.json({ ok: true, job: urls.length > 1 ? jobs.startMany({ urls, collection: c.req.param('id') }) : undefined });
});
app.delete('/collections/:id/pages/:p', (c) => {
  run('DELETE FROM collection_items WHERE collection_id=? AND page_id=?', c.req.param('id')!, c.req.param('p'));
  return c.json({ ok: true });
});
app.post('/collections/:id/again', (c) => {
  const u = all(
    "SELECT p.url FROM collection_items i JOIN pages p ON p.id=i.page_id WHERE i.collection_id=? AND p.type!='file'",
    c.req.param('id')!,
  ).map((x) => x.url);
  patch('collections', c.req.param('id')!, { refreshed: now() });
  return c.json({
    job: u.length
      ? jobs.startMany({ urls: u, fresh: true }, { title: one('SELECT name FROM collections WHERE id=?', c.req.param('id')!)?.name })
      : null,
  });
});

// ---- messages to you
app.get('/notices', (c) => c.json(all('SELECT * FROM notices ORDER BY at DESC LIMIT 60')));
app.post('/notices/seen', async (c) => {
  const { id } = (await c.req.json().catch(() => ({}))) as { id?: string };
  if (id) run('UPDATE notices SET seen=1 WHERE id=?', String(id));
  else run('UPDATE notices SET seen=1');
  return c.json({ ok: true });
});
app.get('/channels', (c) =>
  c.json({
    list: all('SELECT id,kind,name,events,state,created FROM hooks ORDER BY created DESC').map((h) => ({
      ...h,
      events: json(h.events, []),
      last: one('SELECT state,at,error FROM deliveries WHERE hook_id=? ORDER BY at DESC LIMIT 1', h.id),
    })),
    kinds: CHANNELS,
    events: EVENTS,
    sent: all(
      'SELECT d.id,d.event,d.state,d.status,d.tries,d.at,d.error,d.body,h.name,h.kind FROM deliveries d JOIN hooks h ON h.id=d.hook_id ORDER BY d.at DESC LIMIT 60',
    ).map((d) => ({ ...d, body: json(d.body, null) })),
  }),
);
app.post('/channels', own, async (c) => {
  const b = await read(
    c,
    z.object({
      kind: z.string(),
      name: z.string().max(80).optional(),
      conf: z.record(z.string(), z.string()),
      events: z.array(z.string()),
    }),
  );
  const k = CHANNELS[b.kind];
  if (!k) return say(c, 'We don’t know that one');
  for (const f of k.fields)
    if (!b.conf[f.key]?.trim() && !(b.kind === 'email' && ['user', 'pass'].includes(f.key))) return say(c, `Add: ${f.label.toLowerCase()}`);
  if (b.conf.url && !/^https?:\/\//.test(b.conf.url)) return say(c, 'The address should start with https://');
  log(c, `Connected ${k.name}`);
  return c.json(saveChannel(b.kind, b.name ?? '', b.conf, b.events));
});
app.patch('/channels/:id', own, async (c) => {
  const b = await read(c, z.object({ state: z.enum(['on', 'off']).optional(), events: z.array(z.string()).optional() }));
  patch('hooks', c.req.param('id')!, {
    id: c.req.param('id')!,
    ...(b.state ? { state: b.state } : {}),
    ...(b.events ? { events: JSON.stringify(b.events) } : {}),
  });
  return c.json({ ok: true });
});
app.delete('/channels/:id', own, (c) => {
  run('DELETE FROM hooks WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.post('/channels/:id/test', own, async (c) => c.json(await testChannel(c.req.param('id')!)));
app.post('/sent/:id/again', own, async (c) => c.json(await resend(c.req.param('id')!)));

// ---- connecting other tools
app.get('/keys', own, (c) =>
  c.json({
    keys: all('SELECT id,name,start,can,sites,month_limit,state,created,last_used FROM keys ORDER BY created DESC').map((k) => ({
      ...k,
      can: json(k.can, []),
      sites: json(k.sites, []),
      used: one('SELECT COALESCE(SUM(credits),0) n FROM usage WHERE key_id=? AND at>=?', k.id, spending().month)!.n,
    })),
    can: auth.CAN,
  }),
);
const KEY = z.object({
  name: z.string().trim().min(1, 'Give it a name').max(80),
  can: z.array(z.string()).min(1, 'Allow at least one thing'),
  sites: z.array(z.string()).max(50).default([]),
  limit: z.number().int().min(1).nullish(),
});
const hosts = (l: string[]) =>
  l
    .map((s) =>
      s
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
        .replace(/\/.*$/, ''),
    )
    .filter(Boolean);
app.post('/keys', own, async (c) => {
  const b = await read(c, KEY);
  log(c, `Made the key ${b.name}`);
  return c.json(auth.makeKey({ ...b, sites: hosts(b.sites) }));
});
app.patch('/keys/:id', own, async (c) => {
  const b = await read(c, KEY);
  patch('keys', c.req.param('id')!, {
    name: b.name,
    can: JSON.stringify(b.can),
    sites: JSON.stringify(hosts(b.sites)),
    month_limit: b.limit ?? null,
  });
  return c.json({ ok: true });
});
app.delete('/keys/:id', own, (c) => {
  log(c, `Turned off the key ${one('SELECT name FROM keys WHERE id=?', c.req.param('id')!)?.name}`);
  run('DELETE FROM keys WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.get('/requests', own, (c) => {
  const f = c.req.query('only');
  return c.json(
    all(
      `SELECT r.id,r.at,r.via,r.method,r.path,r.status,r.ms,r.credits,r.body,k.name key FROM requests r LEFT JOIN keys k ON k.id=r.key_id ${f === 'failed' ? 'WHERE r.status>=400' : f === 'tool' || f === 'api' ? `WHERE r.via='${f}'` : ''} ORDER BY r.at DESC LIMIT 100`,
    ).map((r) => ({ ...r, body: json(r.body, null), title: actionFor(r)?.title })),
  );
});
const actionFor = (r: Row) =>
  ACTIONS.find((a) => a.method === r.method && new RegExp(`^/v1${a.path.replace(/\{\w+\}/g, '[^/]+')}$`).test(r.path));
app.get('/requests/:id', own, (c) => {
  const r = one('SELECT r.*, k.name key FROM requests r LEFT JOIN keys k ON k.id=r.key_id WHERE r.id=?', c.req.param('id')!);
  return r
    ? c.json({ ...r, title: actionFor(r)?.title, body: json(r.body, null), answer: json(r.answer, r.answer) })
    : say(c, 'This isn’t here any more', 404);
});
app.post('/requests/:id/again', own, async (c) => {
  const r = one('SELECT * FROM requests WHERE id=?', c.req.param('id')!);
  const a = r && actionFor(r);
  if (!a) return say(c, 'This can’t be run again', 404);
  const x = await perform(a, json(r!.body, {}), null, r!.via);
  return c.json({ id: x.id });
});
app.get('/docs', (c) =>
  c.json({
    actions: ACTIONS.map((a) => {
      const s = openapi().paths[a.path][a.method.toLowerCase()];
      return {
        tool: a.tool,
        method: a.method,
        path: a.path,
        title: a.title,
        about: a.about,
        group: a.group,
        answers: a.answers,
        example: a.example,
        inputs: [
          ...(s.parameters ?? []).map((p: any) => ({
            name: p.name,
            type: (p.schema.type ?? p.schema.enum) ? 'text' : 'text',
            needed: !!p.required,
            about: p.description ?? '',
          })),
          ...Object.entries<any>(s.requestBody?.content['application/json'].schema.properties ?? {}).map(([n, v]) => ({
            name: n,
            type: v.enum
              ? v.enum.join(' | ')
              : v.type === 'array'
                ? 'list'
                : v.type === 'boolean'
                  ? 'yes or no'
                  : v.type === 'integer' || v.type === 'number'
                    ? 'number'
                    : v.type === 'object'
                      ? 'object'
                      : 'text',
            needed: (s.requestBody.content['application/json'].schema.required ?? []).includes(n),
            about: v.description ?? '',
          })),
        ],
      };
    }),
    base: `${PUBLIC_URL}/v1`,
    mcp: `${PUBLIC_URL}/mcp`,
  }),
);
app.post('/docs/run', own, async (c) => {
  const b = await read(c, z.object({ tool: z.string(), input: z.any() }));
  const a = ACTIONS.find((x) => x.tool === b.tool);
  if (!a) return say(c, 'We don’t know that one', 404);
  const r = await perform(a, b.input, null, 'api');
  return c.json({ status: r.status, body: r.body });
});
app.get('/services', (c) => c.json({ list: providers.list(), ai: AI_BRANDS, search: SEARCH_BRANDS }));
const SERVICE = z.object({
  kind: z.enum(['ai', 'search']),
  brand: z.string(),
  secret: z.string().trim().max(500).optional(),
  url: z.string().trim().max(500).optional(),
  model: z.string().max(200).optional(),
});
app.post('/services/models', own, async (c) =>
  c.json({
    models: await providers.models(
      await read(c, z.object({ brand: z.string(), secret: z.string().optional(), url: z.string().optional(), id: z.string().optional() })),
    ),
  }),
);
app.post('/services', own, async (c) => {
  const b = await read(c, SERVICE);
  const k = (b.kind === 'ai' ? AI_BRANDS : SEARCH_BRANDS)[b.brand];
  if (!k) return say(c, 'We don’t know that one');
  if (k.needs.includes('secret') && b.brand !== 'other' && !b.secret) return say(c, 'Paste your key');
  if (k.needs.includes('url') && !b.url) return say(c, 'Add its address');
  if (b.kind === 'ai' && !b.model) return say(c, 'Choose a model');
  const id = providers.add(b);
  log(c, `Connected ${k.name}`);
  return c.json({ id, ...(await providers.test(id)) });
});
app.patch('/services/:id', own, async (c) => {
  const b = await read(c, z.object({ state: z.enum(['on', 'off']).optional(), model: z.string().optional(), up: z.boolean().optional() }));
  const id = c.req.param('id')!;
  if (b.up) {
    const r = one('SELECT kind FROM providers WHERE id=?', id);
    const l = all('SELECT id FROM providers WHERE kind=? ORDER BY rank, created', r?.kind).map((x) => x.id as string);
    const i = l.indexOf(id);
    if (i > 0) {
      [l[i - 1], l[i]] = [l[i], l[i - 1]];
      l.forEach((x, n) => patch('providers', x, { rank: n }));
    }
  }
  patch('providers', id, { id, ...(b.state ? { state: b.state } : {}), ...(b.model ? { model: b.model } : {}) });
  return c.json({ ok: true });
});
app.post('/services/:id/test', own, async (c) => c.json(await providers.test(c.req.param('id')!)));
app.delete('/services/:id', own, (c) => {
  log(c, `Removed ${one('SELECT name FROM providers WHERE id=?', c.req.param('id')!)?.name}`);
  run('DELETE FROM providers WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});

// ---- spending and settings
app.get('/spending', (c) => {
  const s = spending();
  return c.json({
    ...s,
    recent: all('SELECT id,at,kind,name,what,credits,page_id,ok,saved FROM usage WHERE at>=? ORDER BY at DESC, id DESC LIMIT 60', s.month),
    keys: all(
      'SELECT k.id,k.name,k.month_limit,COALESCE(SUM(u.credits),0) used FROM keys k LEFT JOIN usage u ON u.key_id=k.id AND u.at>=? GROUP BY k.id ORDER BY used DESC',
      s.month,
    ),
    watching: all("SELECT every FROM watches WHERE state='on'").reduce((a, w) => a + Math.round((30 * 1440) / w.every), 0),
    prices: CREDITS,
  });
});
app.get('/spending/export', (c) => {
  const s = spending();
  return file(
    c,
    `credits-${new Date(s.month).toISOString().slice(0, 7)}.csv`,
    EXPORTS.csv[0],
    `\ufeff${toCsv(
      ['When', 'What', 'For', 'Credits', 'Worked'],
      all('SELECT at,what,name,credits,ok FROM usage WHERE at>=? ORDER BY at', s.month).map((u) => [
        new Date(u.at).toISOString(),
        u.what,
        u.name ?? '',
        String(u.credits),
        u.ok ? 'Yes' : 'No',
      ]),
    )}`,
  );
});
app.get('/settings', (c) => c.json({ ...settings(), monthlyDefault: CREDITS.monthly }));
app.patch('/settings', own, async (c) => {
  const b = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  for (const [k, v] of Object.entries(b)) {
    if (!(k in DEFAULTS) || typeof v !== typeof (DEFAULTS as any)[k]) return say(c, 'That setting doesn’t look right');
    if (typeof v === 'number' && (!Number.isInteger(v) || v < 0 || v > 10_000_000)) return say(c, 'Use a whole number');
    if (k === 'limit' && (v as number) < 1) return say(c, 'The limit has to be at least 1');
  }
  const old = settings();
  for (const [k, v] of Object.entries(b)) setSetting(k, v);
  if ('limit' in b || 'limitOn' in b || 'monthly' in b) {
    log(c, `Changed the credit limit to ${settings().limitOn ? settings().limit : 'none'}`);
    jobs.resumeLimited();
  }
  if ('paused' in b) {
    log(c, b.paused ? 'Paused everything' : 'Started everything again');
    if (old.paused && !b.paused) jobs.kick();
  }
  if ('followRobots' in b) log(c, `${b.followRobots ? 'Turned on' : 'Turned off'} following site rules`);
  return c.json(settings());
});
app.get('/people', (c) => c.json({ ...auth.people(), roles: auth.ROLES, me: c.get('user').id, locked: auth.locked() }));
app.post('/people/invite', own, async (c) => {
  if (!auth.locked()) return say(c, 'Set your own password first', 400, 'Other people will be able to open this app, so it needs one.');
  const b = await read(c, z.object({ role: z.enum(['editor', 'viewer', 'owner']), note: z.string().max(120).default('') }));
  log(c, `Invited ${b.note || 'someone'}`);
  return c.json(auth.invite(b.role, b.note));
});
app.delete('/people/invite/:id', own, (c) => {
  run('DELETE FROM invites WHERE id=?', c.req.param('id')!);
  return c.json({ ok: true });
});
app.patch('/people/:id', own, async (c) => {
  const b = await read(c, z.object({ role: z.enum(['owner', 'editor', 'viewer']) }));
  const id = c.req.param('id')!;
  if (b.role !== 'owner' && one("SELECT COUNT(*) n FROM users WHERE role='owner' AND id!=?", id)!.n === 0)
    return say(c, 'Someone has to be the owner');
  patch('users', id, { role: b.role });
  log(c, `Changed what ${one('SELECT name FROM users WHERE id=?', id)?.name} can do`);
  return c.json({ ok: true });
});
app.delete('/people/:id', own, (c) => {
  const id = c.req.param('id')!;
  if (id === c.get('user').id) return say(c, 'You can’t remove yourself');
  log(c, `Removed ${one('SELECT name FROM users WHERE id=?', id)?.name}`);
  run('DELETE FROM users WHERE id=?', id);
  return c.json({ ok: true });
});
app.get('/audit', own, (c) => c.json(all('SELECT * FROM audit ORDER BY at DESC, id DESC LIMIT 200')));
app.get('/health', own, async (c) => c.json(await health()));
app.get('/backups', own, (c) => c.json(backups()));
app.post('/backups', own, async (c) => {
  const b = await backup();
  log(c, 'Made a backup');
  return c.json(b);
});
app.get('/backups/:n', own, (c) => {
  const n = path.basename(c.req.param('n')!);
  const b = backups().find((x) => x.name === n);
  return b ? file(c, n, 'application/octet-stream', fs.readFileSync(b.path)) : say(c, 'It’s not here any more', 404);
});
app.get('/everything', own, (c) => file(c, `everything-${new Date().toISOString().slice(0, 10)}.zip`, 'application/zip', exportAll()));
app.delete('/everything', own, async (c) => {
  const b = await read(c, z.object({ sure: z.literal('delete', 'Type delete to confirm') }));
  void b;
  dropAll();
  log(c, 'Deleted everything saved');
  return c.json({ ok: true });
});
app.post('/hello', async (c) => {
  setSetting('welcomed', true);
  return c.json({ ok: true });
});
app.all('*', (c) => say(c, 'There’s nothing here', 404));

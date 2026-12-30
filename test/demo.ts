// Fills an empty app with a month of ordinary use, so every screen has something on it.
// Everything comes from the sample websites. The answers come from the stand-in model in standins.ts.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { world, type World } from './world.ts';
import { PRICES_2026, PRICES_2027, receiptPng, wordFile } from './files.ts';

const MIN = 60_000,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR;
const O = 'https://ostrahome.example',
  LAMP = `${O}/lamps/pebble`,
  B = 'https://brightdesk.example/pricing',
  T = 'https://tallyroom.example/pricing',
  F = 'https://fieldnest.example/plans',
  J = 'https://norrvik.example/careers',
  NEWS = 'https://dailyharbor.example/tools-for-small-teams';
export const QUESTION = 'Which help desk tool is cheapest for a team of ten?';
export const seed = async (w: World) => {
  const { changeSite, readSample } = await import('../server/engine/sites.ts');
  const { setClock, resetClock } = await import('../server/config.ts');
  const { spend } = await import('../server/credits.ts');
  const { run, one } = await import('../server/db.ts');
  const { get } = await import('../server/pages.ts');
  const { look } = await import('../server/watch.ts');
  const { runFlow } = await import('../server/workflows.ts');
  const id: Record<string, string> = {};
  const base = Date.now();
  const at = (ms: number) => setClock(base - ms);
  const src = (u: string) => readSample(new URL(u)).body.toString();
  const original = Object.fromEntries([LAMP, B, J].map((u) => [u, src(u)]));
  const api = async (m: string, p: string, b?: unknown) => {
    const r = await w.api(m, p, b);
    if (r?.error) throw new Error(`${m} ${p}: ${JSON.stringify(r.error)}`);
    return r;
  };
  const read = async (url: string) => (await api('POST', '/read', { url, fresh: true })).id as string;
  const jobDone = (j: string) => w.until(async () => ['done', 'failed'].includes((await api('GET', `/jobs/${j}`)).job.state), 60_000);
  const send = async (name: string, b: Uint8Array | Buffer) => {
    const f = new FormData();
    f.set('file', new File([b as any], name));
    return (await api('POST', '/files', f)).id as string;
  };
  await api('PATCH', '/me', { name: 'Nora Field' });
  await api('PATCH', '/settings', { limitOn: true, limit: 1000 });

  // Services and alerts
  id.ai = (
    await api('POST', '/services', { kind: 'ai', brand: 'other', url: `${w.out.url}/v1`, secret: 'demo', model: 'stand-in-large' })
  ).id;
  id.search = (await api('POST', '/services', { kind: 'search', brand: 'searxng', url: w.out.url })).id;
  run("UPDATE providers SET name='Stand-in model' WHERE id=?", id.ai);
  run("UPDATE providers SET name='Stand-in search' WHERE id=?", id.search);
  id.hook = (
    await api('POST', '/channels', {
      kind: 'webhook',
      name: 'Our stock app',
      conf: { url: `${w.out.url}/hook/stock` },
      events: ['price', 'stock'],
    })
  ).id;
  id.chat = (
    await api('POST', '/channels', {
      kind: 'discord',
      name: 'Team chat',
      conf: { url: `${w.out.url}/hook/chat` },
      events: ['change', 'done', 'failed'],
    })
  ).id;

  // A lamp whose price moved over two months
  const price = (n: number) => changeSite(LAMP, original[LAMP].replaceAll('$148', `$${n}`).replace('"price":148', `"price":${n}`));
  price(185);
  at(58 * DAY);
  id.lamp = await read(LAMP);
  id.lampWatch = (
    await api('POST', '/watching', { pages: [id.lamp], rule: { when: 'price_any' }, every: 1440, name: 'Pebble table lamp' })
  ).ids[0];
  for (let d = 56; d >= 1; d -= 2) {
    price(d > 41 ? 185 : d > 26 ? 172 : d > 20 ? 165 : d > 6 ? 179 : 148);
    at(d * DAY - 3 * HOUR);
    await look(id.lampWatch);
  }
  // A plan that got more expensive, and new jobs
  changeSite(B, original[B].replaceAll('$29', '$24'));
  at(12 * DAY);
  id.brightdesk = await read(B);
  id.planWatch = (
    await api('POST', '/watching', { pages: [id.brightdesk], rule: { when: 'any' }, every: 1440, name: 'Brightdesk plans' })
  ).ids[0];
  changeSite(J, original[J].replace(/<li class="job">[\s\S]*?<\/li>/, '').replace(/<li class="job">[\s\S]*?<\/li>/, ''));
  id.jobs = await read(J);
  id.jobWatch = (
    await api('POST', '/watching', { pages: [id.jobs], rule: { when: 'new_items' }, every: 1440, name: 'New jobs at Norrvik' })
  ).ids[0];
  for (let d = 10; d >= 2; d -= 2) {
    at(d * DAY);
    await look(id.planWatch);
    await look(id.jobWatch);
  }
  // Everyday use, spread over the month
  const start = new Date(base);
  const into = start.getDate();
  const day = [4, 9, 0, 14, 22, 11, 6, 0, 18, 31, 12, 9, 3, 26, 15, 8, 0, 21, 12, 17, 34, 9, 5, 28, 14, 11, 19, 7, 10, 6];
  const kinds = [
    ['site', 'Whole site'],
    ['page', 'Single page'],
    ['watch', 'Looked'],
    ['search', 'Searched'],
  ] as const;
  for (let d = 1; d < into; d++) {
    at((into - d) * DAY);
    const n = day[(d * 7) % day.length];
    for (let i = 0; i < n; i++) {
      const k = kinds[i % 9 < 5 ? 0 : i % 9 < 7 ? 1 : i % 9 < 8 ? 2 : 3];
      spend({ kind: k[0], name: 'Earlier work', what: 'Read the page', credits: 1 });
    }
  }
  at(6 * DAY);
  id.kitchen = await read('https://lapalmakitchen.example/dinner');
  id.ferry = await read('https://northpier.example/timetable');
  id.article = await read(NEWS);
  at(5 * DAY);
  id.tallyroom = await read(T);
  id.fieldnest = await read(F);
  await w.api('POST', '/read', { url: 'https://closed.example/forbidden' });
  at(4 * DAY);
  id.pdf26 = await send('Workshop price list 2026.pdf', PRICES_2026);
  id.pdf27 = await send('Workshop price list 2027.pdf', PRICES_2027);
  id.receipt = await send('Receipt from Harbor Hardware.png', receiptPng());
  id.word = await send('Moving checklist.docx', await wordFile());
  id.lumen = await read('https://lumenlane.example/pebble-lamp');
  id.beam = await read('https://homeandbeam.example/ostra-pebble');
  // Collections
  id.tools = (await api('POST', '/collections', { name: 'Help desk tools' })).id;
  await api('POST', `/collections/${id.tools}/pages`, { urls: [], pages: [id.brightdesk, id.tallyroom, id.fieldnest, id.article] });
  id.room = (await api('POST', '/collections', { name: 'Living room' })).id;
  id.stool = await read(`${O}/furniture/round-stool`);
  await api('POST', `/collections/${id.room}/pages`, { urls: [], pages: [id.lamp, id.lumen, id.beam, id.stool] });
  id.work = (await api('POST', '/collections', { name: 'Design jobs' })).id;
  // Sites, links, brands
  at(3 * DAY);
  id.site = (await api('POST', '/sites', { url: 'ostrahome.example', max: 100 })).id;
  await jobDone(id.site);
  id.bulk = (
    await api('POST', '/bulk', {
      title: 'Lamps to compare',
      urls: [
        LAMP,
        `${O}/lamps/linen-drum-lamp`,
        `${O}/lamps/globe-lamp-smoke`,
        'https://lumenlane.example/pebble-lamp',
        'https://homeandbeam.example/ostra-pebble',
        'https://closed.example/forbidden',
        'https://closed.example/members',
      ],
      fields: [{ name: 'Name' }, { name: 'Price', type: 'price' }, { name: 'In stock', type: 'yes_no' }],
    })
  ).id;
  await jobDone(id.bulk);
  id.brand = (await api('POST', '/brands', { url: O })).id;
  id.brand2 = (await api('POST', '/brands', { url: 'https://norrvik.example' })).id;
  // Automations
  const flow = {
    every: 1440,
    cap: 40,
    steps: [
      { do: 'read', urls: [J] },
      { do: 'pick', fields: [{ name: 'Title' }, { name: 'Team' }, { name: 'Place' }] },
      { do: 'keep', field: 'Place', is: 'has', value: 'remote' },
      { do: 'new' },
      { do: 'save', id: id.work },
      { do: 'tell', title: 'New remote jobs' },
    ],
  };
  id.flow = (await api('POST', '/automations', { name: 'New remote jobs', body: flow })).id;
  at(2 * DAY + 2 * HOUR);
  await runFlow(id.flow, { by: 'schedule' });
  id.flow2 = (
    await api('POST', '/automations', {
      name: 'Lamp prices to a table',
      body: {
        every: 10080,
        cap: 30,
        steps: [
          { do: 'collection', id: id.room },
          { do: 'pick', fields: [{ name: 'Name' }, { name: 'Price', type: 'price' }] },
          { do: 'tell' },
        ],
      },
    })
  ).id;
  await runFlow(id.flow2, { by: 'schedule' });
  // Yesterday and today
  changeSite(B, original[B]);
  changeSite(J, original[J]);
  at(DAY + 2 * HOUR);
  await look(id.jobWatch);
  await runFlow(id.flow, { by: 'schedule' });
  at(3 * HOUR);
  await look(id.planWatch);
  at(2 * HOUR);
  await get(LAMP, { fresh: true, use: 'watch' });
  id.searchId = (await api('POST', '/search', { query: 'table lamp', source: 'web' })).id;
  at(70 * MIN);
  id.answer = (await api('POST', '/answers', { question: QUESTION, source: 'web' })).id;
  await w.until(async () => (await api('GET', `/answers/${id.answer}`)).state !== 'running');
  at(50 * MIN);
  id.saved = (await api('POST', '/answers', { question: 'Which plans are billed yearly?', collection: id.tools })).id;
  await w.until(async () => (await api('GET', `/answers/${id.saved}`)).state !== 'running');
  // Another app and an assistant using their keys
  const k1 = await api('POST', '/keys', { name: 'Claude Code', can: ['read', 'search', 'watch', 'save', 'answer'], sites: [], limit: 500 }),
    k2 = await api('POST', '/keys', { name: 'Stock app', can: ['read'], sites: ['ostrahome.example'], limit: 200 });
  id.key = k1.id;
  // The pictures show the start of a key, so make it plain that these are not real.
  run("UPDATE keys SET start='wk_demo' WHERE id IN (?,?)", k1.id, k2.id);
  const v1 = (k: string, m: string, p: string, b?: unknown) => w.call(m, `/v1${p}`, b, { authorization: `Bearer ${k}` });
  at(40 * MIN);
  await w.call(
    'POST',
    '/mcp',
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'read_page', arguments: { url: 'https://quillkit.example/docs/start' } },
    },
    { authorization: `Bearer ${k1.key}`, accept: 'application/json, text/event-stream' },
  );
  at(34 * MIN);
  await v1(k2.key, 'POST', '/pick', {
    url: LAMP,
    fields: [
      { name: 'Price', type: 'price' },
      { name: 'In stock', type: 'yes_no' },
    ],
  });
  at(30 * MIN);
  await v1(k2.key, 'POST', '/read', { url: 'https://norrvik.example' });
  at(20 * MIN);
  await v1(k1.key, 'POST', '/map', { url: O, max: 100 });
  id.request = one("SELECT id FROM requests WHERE path='/v1/pick'")!.id;
  id.plan = one('SELECT id FROM changes WHERE watch_id=? ORDER BY at DESC LIMIT 1', id.planWatch)!.id;
  id.drop = one('SELECT id FROM changes WHERE watch_id=? ORDER BY at DESC LIMIT 1', id.lampWatch)!.id;
  id.jobsNew = one('SELECT id FROM changes WHERE watch_id=? ORDER BY at DESC LIMIT 1', id.jobWatch)?.id ?? '';
  id.run = one("SELECT id FROM jobs WHERE parent=? AND type='workflow' ORDER BY created DESC LIMIT 1", id.flow)!.id;
  id.refused = one("SELECT id FROM pages WHERE url LIKE '%closed.example/forbidden'")!.id;
  id.v26 = one('SELECT version_id v FROM pages WHERE id=?', id.pdf26)!.v;
  id.v27 = one('SELECT version_id v FROM pages WHERE id=?', id.pdf27)!.v;
  const { driver } = await import('../server/engine/browser.ts');
  if (await driver.ready()) {
    at(15 * MIN);
    id.plants = (await api('POST', '/read', { url: 'https://fernmarket.example/' })).id;
    await api('POST', `/pages/${id.plants}/again`, {
      network: true,
      steps: [{ do: 'more', target: 'Show more', times: 5 }, { do: 'picture' }],
    });
    await api('POST', '/recipes', {
      name: 'Show every plant',
      host: 'fernmarket.example',
      steps: [{ do: 'more', target: 'Show more', times: 5 }],
    });
    at(34 * MIN);
    await api('POST', `/pages/${id.lamp}/again`, { pictures: ['desktop', 'phone'], network: true });
  }
  run('UPDATE changes SET seen=1 WHERE at<?', base - 3 * DAY);
  run('UPDATE notices SET seen=1 WHERE at<?', base - DAY);
  run('UPDATE watches SET next_at=? WHERE next_at<?', base + 20 * HOUR, base + HOUR);
  run('UPDATE workflows SET next_at=? WHERE next_at<?', base + 20 * HOUR, base + HOUR);
  await api('POST', '/hello');
  resetClock();
  return id;
};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4310);
  const empty = process.argv.includes('--empty'),
    server = process.argv.includes('--server');
  let slow = 0;
  const w = await world(
    {
      ...(server ? { HOST: '0.0.0.0', SETUP_CODE: 'letmein' } : {}),
      DATA_DIR: process.env.DATA_DIR ?? path.resolve('.scratch', empty ? 'empty' : server ? 'server' : 'demo'),
      PUBLIC_URL: `http://localhost:${port}`,
    },
    { port, slow: () => slow },
  );
  const id = empty || server ? {} : await seed(w);
  slow = 6000;
  if (process.env.IDS) fs.writeFileSync(process.env.IDS, JSON.stringify(id));
  const { SAMPLE_GAP } = await import('../server/config.ts');
  if (process.env.SLOW_SITES) SAMPLE_GAP.ms = Number(process.env.SLOW_SITES);
  for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => void w.close().finally(() => process.exit(0)));
  console.log(`Ready at http://localhost:${port}`);
}

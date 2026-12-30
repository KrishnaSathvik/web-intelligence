// Reads a small handful of real public pages through the running app, one at a time, and says in plain text what came back.
// Runs only when someone asks for it: a commit message with "read real websites". Nothing it reads is kept in the repo.
// books.toscrape.com and quotes.toscrape.com are practice sites made for this.
const APP = process.env.APP ?? 'http://localhost:4310';
const api = async (m: string, p: string, body?: unknown): Promise<any> => {
  const r = await fetch(`${APP}/api${p}`, {
    method: m,
    headers: { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
};
const cut = (s: unknown, n = 160) => {
  const t = String(s ?? '').replace(/\s+/g, ' ');
  return t.length > n ? `${t.slice(0, n)}…` : t;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const say = (...x: unknown[]) => console.log(...x);
const part = async (name: string, f: () => Promise<unknown>) => {
  say(`\n=== ${name}`);
  try {
    await f();
  } catch (e: any) {
    say('BROKE', e?.stack ?? e);
  }
  await wait(1500);
};
const look = async (id: string, o: { rows?: number; text?: number } = {}) => {
  const p = await api('GET', `/pages/${id}`);
  const d = p.data;
  if (!d) return say('no data', cut(JSON.stringify(p), 600));
  say(`title: ${d.title} | host: ${d.host} | kind: ${d.kind} | inside: ${d.inside} | words: ${d.words}`);
  say(
    `how: ${d.how.way}, ${d.how.why}, ${d.how.status}, ${d.how.ms} ms, robots ${d.how.robots}, steps: ${d.how.steps.map((s: any) => `${s.what} ${s.ms}`).join('; ')}`,
  );
  say(
    `author: ${d.author} | published: ${d.published} | changed: ${d.updated ?? ''} | language: ${d.language} | about: ${cut(d.description)}`,
  );
  say(
    `pictures: ${d.images.length} | links: ${d.links.length} (${d.links.filter((l: any) => l.inside).length} inside) | tables: ${d.tables.length} | headings: ${d.headings.length} | main picture: ${d.image}`,
  );
  for (const x of d.details ?? []) say(`  - ${x.label}: ${cut(x.value)}`);
  if (d.records) {
    say(`  list of ${d.records.rows.length} ${d.records.noun}: ${d.records.columns.map((c: any) => c.label).join(' | ')}`);
    for (const r of d.records.rows.slice(0, o.rows ?? 4)) say(`    ${cut(JSON.stringify(r.v ?? r.values ?? r), 420)}`);
  }
  for (const t of d.tables.slice(0, 3))
    say(`  table "${t.title}" ${t.rows.length} rows: ${cut(t.head.join(' | '))} // ${cut(t.rows[0].join(' | '))}`);
  if (d.missing?.length) say(`  missing: ${JSON.stringify(d.missing)}`);
  if (d.notes?.length) say(`  notes: ${d.notes.join(' / ')}`);
  say(`  text: ${cut(d.text, o.text ?? 700)}`);
  return d;
};
const copyOf = async (id: string) => {
  const p = await api('GET', `/pages/${id}`);
  const v = p.version ?? p.page?.version_id ?? p.version_id;
  const h = String(await api('GET', `/copies/${typeof v === 'object' ? v.id : v}`));
  const pics = [...h.matchAll(/src="(\/asset\?[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  const css = [...h.matchAll(/url\(["']?(\/asset\?[^"')]+)/g)].length;
  let ok = 0;
  for (const u of pics.slice(0, 5)) {
    const r = await fetch(APP + u, { headers: { 'sec-fetch-site': 'same-origin' } });
    if (r.ok) ok++;
    else say('  picture failed', r.status, cut(u, 200));
    await wait(300);
  }
  say(
    `  saved copy: ${h.length} letters, ${pics.length} pictures (${ok} of ${Math.min(5, pics.length)} tried came through), ${css} style pictures`,
  );
};
const page = async (url: string, o: object = {}) => {
  const r = await api('POST', '/read', { url });
  if (r.error) return (say('STOPPED', JSON.stringify(r.error)), '');
  await look(r.id, o);
  await copyOf(r.id);
  return r.id as string;
};
const done = async (id: string) => {
  for (let i = 0; i < 90; i++) {
    const j = await api('GET', `/jobs/${id}`);
    if (['done', 'failed', 'stopped'].includes(j.job.state)) return j;
    await wait(1000);
  }
  return api('GET', `/jobs/${id}`);
};

let book = '';
await part('A shop page with 20 books', () => page('https://books.toscrape.com/', { rows: 5 }));
await part('One book', async () => {
  book = (await page('https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html')) as string;
});
await part('Pick your own details from the book', async () => {
  const s = await api('GET', `/pages/${book}/fields`);
  say('offered:', cut(JSON.stringify(s), 900));
  const r = await api('POST', `/pages/${book}/pick`, {
    fields: [
      { name: 'Price', type: 'price' },
      { name: 'Availability', type: 'yes_no' },
      { name: 'UPC', type: 'text' },
      { name: 'Number of reviews', type: 'number' },
      { name: 'Publisher', type: 'text' },
    ],
  });
  say('picked:', cut(JSON.stringify(r), 1500));
});
await part('Watch that book’s price', async () => {
  const r = await api('POST', '/watching', { pages: [book], rule: { when: 'price_drop' }, every: 1440 });
  say(JSON.stringify(r).slice(0, 300));
  say('look:', cut(JSON.stringify(await api('POST', `/watching/${r.ids?.[0]}/look`)), 500));
  say('prices:', cut(JSON.stringify(await api('GET', `/pages/${book}/prices`)), 400));
});
await part('See a site’s pages, then read ten of them', async () => {
  const m = await api('POST', '/map', { url: 'https://books.toscrape.com/' });
  if (m.error) return say('STOPPED', JSON.stringify(m.error));
  say(`found ${m.pages?.length ?? m.urls?.length} pages; ${cut(JSON.stringify({ ...m, pages: undefined, urls: undefined }), 900)}`);
  say(cut(JSON.stringify((m.pages ?? m.urls)?.slice(0, 6)), 900));
  const j = await api('POST', '/sites', { url: 'https://books.toscrape.com/', max: 10 });
  if (j.error) return say('STOPPED', JSON.stringify(j.error));
  const r = await done(j.id);
  say('site:', cut(JSON.stringify(r.job), 700));
  for (const i of (r.items ?? []).slice(0, 12)) say('  ', cut(JSON.stringify(i), 260));
});
await part('Quotes', () => page('https://quotes.toscrape.com/', { rows: 4 }));
await part('Quotes that only show up in a browser', () => page('https://quotes.toscrape.com/js/', { rows: 4 }));
await part('Quotes that load as you scroll, and the data behind them', async () => {
  const id = await page('https://quotes.toscrape.com/scroll', { rows: 2 });
  if (!id) return;
  // How the page is built, for when the list on it isn't seen as one. Tags and classes only.
  const code = String(await api('GET', `/pages/${id}/export?as=html`));
  say(
    '  built from:',
    cut(
      code
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
        .replace(/>[^<]+</g, '><')
        .replace(/[\s\S]*<body/i, '<body'),
      2600,
    ),
  );
  const r = await api('POST', `/pages/${id}/again`, { steps: [{ do: 'scroll', times: 3 }], network: true, pictures: ['desktop'] });
  say('again:', cut(JSON.stringify(r), 500));
  await look(id as string, { rows: 2, text: 200 });
  const n = await api('GET', `/pages/${id}/network`);
  for (const x of (n.items ?? []).slice(0, 6)) say('  behind:', cut(JSON.stringify(x), 360));
  const s = await fetch(`${APP}/api/pages/${id}/picture/desktop`);
  say('  picture:', s.status, s.headers.get('content-type'), (await s.arrayBuffer()).byteLength);
});
await part('A Wikipedia article', () => page('https://en.wikipedia.org/wiki/Lighthouse', { text: 1500 }));
await part('Search Wikipedia', async () => {
  const s = await api('POST', '/search', { query: 'how tall is the Eiffel Tower', source: 'wikipedia' });
  const r = await api('GET', `/searches/${s.id}`);
  for (const x of (r.results ?? r.search?.results ?? []).slice(0, 5)) say('  ', cut(JSON.stringify(x), 300));
});
await part('Ask Wikipedia, with no AI model', async () => {
  const a = await api('POST', '/answers', { question: 'How tall is the Eiffel Tower?', source: 'wikipedia', mode: 'quick' });
  if (a.error) return say('STOPPED', JSON.stringify(a.error));
  let r: any;
  for (let i = 0; i < 60; i++) {
    r = await api('GET', `/answers/${a.id}`);
    if (!['working', 'running', 'queued'].includes(r.state ?? r.answer?.state)) break;
    await wait(1000);
  }
  say(cut(JSON.stringify(r), 3000));
});
await part('A company’s brand', async () => {
  const b = await api('POST', '/brands', { url: 'https://www.python.org/' });
  if (b.error) return say('STOPPED', JSON.stringify(b.error));
  const k = await api('GET', `/brands/${b.id}`);
  say(cut(JSON.stringify(k.brand ?? k), 3500));
});
await part('A PDF on the web', () => page('https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', { text: 300 }));
await part('A page that isn’t there', () => page('https://books.toscrape.com/no-such-page.html'));
await part('What it cost', async () => {
  const s = await api('GET', '/spending');
  say(cut(JSON.stringify({ used: s.used, by: s.by ?? s.kinds }), 600));
});
export {};

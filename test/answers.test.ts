import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { world, type World } from './world.ts';
let w: World;
let site: typeof import('../server/engine/sites.ts');
beforeAll(async () => {
  w = await world();
  site = await import('../server/engine/sites.ts');
});
afterAll(() => w.close());
const Q = 'Which help desk tool is cheapest for a team of ten?';
const done = (id: string) =>
  w.until(async () => {
    const a = await w.api('GET', `/answers/${id}`);
    return a.state !== 'running' && a;
  });

describe('without any service', () => {
  it('says plainly that whole-web search needs one', async () =>
    expect((await w.api('POST', '/search', { query: 'lamps', source: 'web' })).error.reason).toBe('needs_search'));
  it('shows the closest parts instead of making up an answer', async () => {
    const c = await w.api('POST', '/collections', { name: 'Tools' });
    const j = await w.api('POST', `/collections/${c.id}/pages`, {
      urls: ['https://brightdesk.example/pricing', 'https://tallyroom.example/pricing'],
      pages: [],
    });
    await w.until(async () => (await w.api('GET', `/jobs/${j.job}`)).job.state === 'done');
    const a = await done((await w.api('POST', '/answers', { question: 'Team plan price', collection: c.id })).id);
    expect(a.body.kind).toBe('closest');
    expect(a.sources[0].bits[0].text).toMatch(/\$/);
  });
});
describe('with stand-in services', () => {
  it('connects a model and a search service, and says why when a key is wrong', async () => {
    const m = await w.api('POST', '/services/models', { brand: 'other', url: `${w.out.url}/v1`, secret: 'right' });
    expect(m.models).toContain('stand-in-large');
    const bad = await w.api('POST', '/services', { kind: 'ai', brand: 'other', url: `${w.out.url}/v1`, secret: 'wrong', model: 'x' });
    expect(bad.ok).toBe(false);
    expect(bad.why).toMatch(/didn’t accept the key/);
    await w.api('DELETE', `/services/${bad.id}`);
    expect(
      (await w.api('POST', '/services', { kind: 'ai', brand: 'other', url: `${w.out.url}/v1`, secret: 'right', model: 'stand-in-large' }))
        .ok,
    ).toBe(true);
    expect((await w.api('POST', '/services', { kind: 'search', brand: 'searxng', url: w.out.url })).ok).toBe(true);
  });
  it('answers with checked quotes, and says where pages disagree', async () => {
    const u = 'https://brightdesk.example/pricing';
    site.changeSite(u, site.readSample(new URL(u)).body.toString().replace('$29', '$35'));
    const p = await w.api('POST', '/read', { url: u, fresh: true });
    expect(p.changed).toMatch(/35/);
    const a = await done((await w.api('POST', '/answers', { question: Q })).id);
    expect(a.state).toBe('done');
    expect(a.body.kind).toBe('answer');
    expect(a.body.answer).toMatch(/Brightdesk/);
    expect(a.body.checked).toBe(true);
    expect(a.body.disagree[0].sides.length).toBe(2);
    expect(a.sources.filter((s: any) => s.state === 'read').length).toBeGreaterThan(2);
    expect(a.sources.find((s: any) => s.quote)?.el).toBeTruthy();
    expect(a.credits).toBeGreaterThan(2);
    const f = await done((await w.api('POST', '/answers', { question: 'And for which plan is it billed yearly?', parent: a.id })).id);
    expect(f.thread[0].question).toBe(Q);
    for (const as of ['md', 'csv', 'json']) expect((await w.call('GET', `/api/answers/${a.id}/export?as=${as}`)).status).toBeLessThan(500);
  });
  it('drops a quote the page doesn’t say', async () => {
    const { quoted } = await import('../server/engine/ai.ts');
    expect(quoted('The Team plan is $29 a month.', 'the team plan is $29')).toBe(true);
    expect(quoted('The Team plan is $29 a month.', 'the team plan is $19')).toBe(false);
  });
  it('moves to the next model when the first one fails, and tells the person', async () => {
    w.out.down.add('/v1');
    const a = await done((await w.api('POST', '/answers', { question: Q })).id);
    expect(a.state).toBe('failed');
    expect(a.words.title).toMatch(/didn’t answer/);
    w.out.down.clear();
    expect(JSON.stringify(await w.api('GET', '/notices'))).toMatch(/stopped working/);
  });
  it('searches with filters and remembers it', async () => {
    const r = await w.api('POST', '/search', { query: 'table lamp', source: 'web', never: ['ostrahome.example'] });
    const s = await w.api('GET', `/searches/${r.id}`);
    expect(s.results.length).toBeGreaterThan(0);
    expect(s.results.every((x: any) => x.host !== 'ostrahome.example')).toBe(true);
  });
  it('sums up a page only when asked', async () => {
    const before = w.out.got.length;
    await w.api('POST', '/read', { url: 'https://dailyharbor.example/night-buses' });
    expect(w.out.got.length).toBe(before);
  });
});

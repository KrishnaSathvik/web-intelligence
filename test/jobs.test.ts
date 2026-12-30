import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { world, type World } from './world.ts';
let w: World;
let site: typeof import('../server/engine/sites.ts');
let clock: typeof import('../server/config.ts');
beforeAll(async () => {
  w = await world();
  site = await import('../server/engine/sites.ts');
  clock = await import('../server/config.ts');
});
afterAll(() => w.close());
const job = (id: string) => w.api('GET', `/jobs/${id}`);
const ended = (id: string, s = ['done', 'failed', 'stopped', 'cancelled']) =>
  w.until(async () => {
    const j = await job(id);
    return s.includes(j.job.state) && j;
  });
const html = (u: string) => site.readSample(new URL(u)).body.toString();

describe('many pages', () => {
  it('reads a whole site and makes one table', async () => {
    const { id } = await w.api('POST', '/sites', { url: 'ostrahome.example', max: 100 });
    const j = await ended(id);
    expect(j.job.state).toBe('done');
    expect(j.job.done).toBeGreaterThan(18);
    const r = await w.api('GET', `/jobs/${id}/rows`);
    expect(r.head).toContain('Price');
    for (const as of ['csv', 'xlsx', 'json', 'zip']) expect((await w.call('GET', `/api/jobs/${id}/export?as=${as}`)).status).toBe(200);
  });
  it('stops at the number of pages someone chose', async () => {
    const { id } = await w.api('POST', '/sites', { url: 'norrvik.example', max: 5 });
    expect((await ended(id)).job.done).toBe(5);
  });
  it('says why some links failed, and tries them again', async () => {
    const u = 'https://closed.example/broken';
    const { id } = await w.api('POST', '/bulk', {
      urls: ['https://ostrahome.example/lamps/pebble', u, 'https://closed.example/forbidden', 'not a link'],
    });
    const j = await ended(id);
    expect(j.job).toMatchObject({ done: 4, failed: 3 });
    expect(j.items.find((i: any) => i.url === u).words.title).toMatch(/isn’t working/);
    site.changeSite(u, '<title>Back</title><main><h1>Back again</h1><p>The page works now and has some words on it.</p></main>');
    await w.api('POST', `/jobs/${id}/retry`);
    const k = await w.until(async () => {
      const x = await job(id);
      return x.job.state === 'done' && x.job.failed < 3 && x;
    });
    expect(k.items.find((i: any) => i.url === u).state).toBe('done');
  });
  it('pauses, carries on and stops', async () => {
    clock.SAMPLE_GAP.ms = 150;
    const urls = Array.from({ length: 30 }, (_, i) => `https://norrvik.example/careers?n=${i}`);
    const { id } = await w.api('POST', '/bulk', { urls });
    await w.api('POST', `/jobs/${id}/pause`);
    await w.until(async () => (await job(id)).job.state === 'paused');
    await new Promise((r) => setTimeout(r, 400));
    const at = (await job(id)).job.done;
    await new Promise((r) => setTimeout(r, 300));
    expect((await job(id)).job.done).toBe(at);
    await w.api('POST', `/jobs/${id}/resume`);
    await w.until(async () => (await job(id)).job.done > at || (await job(id)).job.state === 'done');
    await w.api('POST', `/jobs/${id}/stop`);
    expect((await job(id)).job.state).toBe('stopped');
    clock.SAMPLE_GAP.ms = 0;
  });
  it('never goes past the limit, and carries on when it’s raised', async () => {
    const used = (await w.api('GET', '/spending')).used;
    await w.api('PATCH', '/settings', { limitOn: true, limit: used + 4 });
    const { id } = await w.api('POST', '/bulk', { urls: Array.from({ length: 12 }, (_, i) => `https://norrvik.example/careers?l=${i}`) });
    await w.until(async () => (await job(id)).job.state === 'paused');
    expect((await job(id)).job.why).toBe('over_limit');
    await w.until(async () => (await w.api('GET', '/spending')).used === used + 4);
    expect((await w.api('POST', '/read', { url: 'https://norrvik.example/careers?more' })).error.reason).toBe('over_limit');
    await w.api('PATCH', '/settings', { limit: 1500 });
    await ended(id);
    expect((await job(id)).job.done).toBe(12);
  });
});

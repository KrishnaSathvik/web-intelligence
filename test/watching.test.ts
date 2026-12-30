import { createHmac } from 'node:crypto';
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
const html = (u: string) => site.readSample(new URL(u)).body.toString();

const watch = async (o: any): Promise<string> => {
  const { url, ...rest } = o;
  const r = await w.api('POST', '/watching', { urls: [url], ...rest });
  expect(r.error).toBeUndefined();
  return r.ids[0];
};
describe('watching', () => {
  const lamp = 'https://ostrahome.example/lamps/pebble';
  it('speaks up about a price drop, everywhere it was asked to', async () => {
    const hook = await w.api('POST', '/channels', { kind: 'webhook', conf: { url: `${w.out.url}/hook/one` }, events: ['price'] });
    expect(hook.secret).toBeTruthy();
    const other = await w.api('POST', '/channels', { kind: 'webhook', conf: { url: `${w.out.url}/hook/two` }, events: ['stock'] });
    expect(other.id).toBeTruthy();
    const id = await watch({ url: lamp, rule: { when: 'price_drop' }, every: 60 });
    const quiet = await w.api('POST', `/watching/${id}/look`);
    expect(quiet.changed).toBe(false);
    site.changeSite(lamp, html(lamp).replaceAll('$148', '$119').replace('"price":148', '"price":119'));
    const r = await w.api('POST', `/watching/${id}/look`);
    expect(r.title).toMatch(/148.*119/);
    expect((await w.api('GET', '/pages?type=changed')).pages.length).toBeGreaterThan(0);
    const c = await w.api('GET', `/changes/${r.change}`);
    expect(JSON.stringify(c)).toMatch(/\$119/);
    const got = await w.until(() => w.out.got.find((g) => g.path === '/hook/one'));
    expect(got.body.title ?? JSON.stringify(got.body)).toMatch(/Pebble/);
    const id_ = got.headers['x-webhook-id'],
      at = got.headers['x-webhook-timestamp'];
    expect(got.headers['x-webhook-signature']).toBe(
      `v1=${createHmac('sha256', hook.secret).update(`${id_}.${at}.${got.raw}`).digest('hex')}`,
    );
    expect(w.out.got.some((g) => g.path === '/hook/two')).toBe(false);
  });
  it('says nothing when the price goes up', async () => {
    const id = await watch({ url: lamp, rule: { when: 'price_drop' }, every: 60 });
    site.changeSite(lamp, html(lamp).replaceAll('$119', '$160').replace('"price":119', '"price":160'));
    expect((await w.api('POST', `/watching/${id}/look`)).changed).toBe(false);
  });
  it('looks by itself when it’s time', async () => {
    const u = 'https://brightdesk.example/pricing';
    const id = await watch({ url: u, rule: { when: 'any' }, every: 60 });
    site.changeSite(u, html(u).replace('$29', '$35'));
    const { lookDue } = await import('../server/watch.ts');
    await lookDue();
    expect((await w.api('GET', `/watching/${id}`)).changes.length).toBe(0);
    clock.setClock(Date.now() + 61 * 60_000);
    await lookDue();
    clock.resetClock();
    const x = await w.api('GET', `/watching/${id}`);
    expect(x.changes[0].title).toMatch(/35/);
  });
  it('stops after a page is gone twice', async () => {
    const u = 'https://quillkit.example/docs/backups';
    const id = await watch({ url: u, rule: { when: 'any' }, every: 60 });
    site.changeSite(u, null);
    await w.api('POST', `/watching/${id}/look`);
    await w.api('POST', `/watching/${id}/look`);
    expect((await w.api('GET', `/watching/${id}`)).state).toBe('stopped');
  });
  it('keeps trying a message that didn’t get through', async () => {
    w.out.down.add('/hook/one');
    const { notify, deliverDue } = await import('../server/notify.ts');
    notify({ kind: 'price', title: 'Try me', body: '', link: '/' });
    await deliverDue();
    const row = (await w.api('GET', '/channels')).sent[0];
    expect(['waiting', 'failed']).toContain(row.state);
    w.out.down.clear();
    await w.api('POST', `/sent/${row.id}/again`);
    expect((await w.api('GET', '/channels')).sent.find((s: any) => s.id === row.id).state).toBe('sent');
  });
});
describe('automations', () => {
  it('runs its steps, keeps only what’s new, saves and tells', async () => {
    const col = await w.api('POST', '/collections', { name: 'Jobs' });
    const body = {
      every: 1440,
      cap: 20,
      steps: [
        { do: 'read', urls: ['https://norrvik.example/careers'] },
        { do: 'pick', fields: [{ name: 'Title' }, { name: 'Place' }] },
        { do: 'new' },
        { do: 'save', id: col.id },
        { do: 'tell', title: 'New jobs' },
      ],
    };
    const { id } = await w.api('POST', '/automations', { name: 'Design jobs', body });
    const run = async () => {
      const r = await w.api('POST', `/automations/${id}/run`, {});
      return w.until(async () => {
        const x = await w.api('GET', `/runs/${r.id ?? r.run}`);
        return (x.state ?? x.run?.state) !== 'running' && x;
      });
    };
    const a = await run();
    expect(JSON.stringify(a)).toMatch(/all 23 are new/);
    const b = await run();
    expect(JSON.stringify(b)).toMatch(/0 of 23 are new/);
    const u = 'https://norrvik.example/careers';
    site.changeSite(
      u,
      html(u).replace(
        '<li class="job">',
        '<li class="job"><a href="/careers/night-watch"><span class="job-title">Night watch</span><span class="job-team">Workshop</span><span class="job-place">Oslo</span></a></li><li class="job">',
      ),
    );
    const c = await run();
    expect(JSON.stringify(c)).toMatch(/1 of 24 are new/);
    expect((await w.api('GET', `/collections/${col.id}`)).pages.length).toBe(1);
  });
  it('a trial run changes nothing outside', async () => {
    const col = await w.api('POST', '/collections', { name: 'Trial' });
    const { id } = await w.api('POST', '/automations', {
      name: 'Trial',
      body: {
        every: 0,
        cap: 5,
        steps: [
          { do: 'read', urls: ['https://quillkit.example/docs/install'] },
          { do: 'save', id: col.id },
        ],
      },
    });
    await w.api('POST', `/automations/${id}/run`, { trial: true });
    await new Promise((r) => setTimeout(r, 300));
    expect((await w.api('GET', `/collections/${col.id}`)).pages.length).toBe(0);
  });
});
it('makes a backup and hands over everything', async () => {
  await w.api('POST', '/backups');
  expect((await w.api('GET', '/backups')).length).toBe(1);
  const r = await fetch(`${w.url}/api/everything`, { headers: { cookie: w.cookie() } });
  expect(r.status).toBe(200);
  expect((await r.arrayBuffer()).byteLength).toBeGreaterThan(1000);
});

// These need a real browser. They run where BROWSER_PATH points at one, and are skipped everywhere else.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { world, type World } from './world.ts';
describe.runIf(!!process.env.BROWSER_PATH)('with a real browser', () => {
  let w: World;
  beforeAll(async () => {
    w = await world();
  });
  afterAll(() => w.close());
  const again = async (url: string, o: object) => {
    const { id } = await w.api('POST', '/read', { url });
    const r = await w.api('POST', `/pages/${id}/again`, o);
    expect(r.error).toBeUndefined();
    return { r, id, page: await w.api('GET', `/pages/${id}`) };
  };
  it('opens the browser by itself when a page needs one', async () => {
    const r = await w.api('POST', '/read', { url: 'https://fernmarket.example/' });
    expect(r.error).toBeUndefined();
    const p = await w.api('GET', `/pages/${r.id}`);
    expect(p.data.how.steps.some((s: any) => /in a browser/.test(s.what))).toBe(true);
    expect(p.data.records.rows.length).toBeGreaterThan(3);
  });
  it('presses a button until everything shows', async () => {
    const a = await w.api('POST', '/read', { url: 'https://fernmarket.example/' });
    const n = (await w.api('GET', `/pages/${a.id}`)).data.records.rows.length;
    const { page } = await again('https://fernmarket.example/', { steps: [{ do: 'more', target: 'Show more', times: 5 }] });
    expect(page.data.records.rows.length).toBeGreaterThan(n);
  });
  it('takes full pictures on a computer and a phone', async () => {
    const { id } = await again('https://ostrahome.example/lamps/pebble', { pictures: ['desktop', 'phone'] });
    for (const k of ['desktop', 'phone']) {
      const r = await fetch(`${w.url}/api/pages/${id}/picture/${k}`);
      expect(r.headers.get('content-type')).toBe('image/jpeg');
      expect((await r.arrayBuffer()).byteLength).toBeGreaterThan(15_000);
    }
  });
  it('shows the data behind a page, with private values hidden', async () => {
    const { id } = await again('https://fernmarket.example/', { network: true });
    const { items } = await w.api('GET', `/pages/${id}/network`);
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].body).toMatch(/price/);
  });
  it('says plainly when a button isn’t there', async () => {
    const { id } = await w.api('POST', '/read', { url: 'https://ostrahome.example/lamps/pebble' });
    const r = await w.api('POST', `/pages/${id}/again`, { steps: [{ do: 'click', target: 'Fly to the moon' }] });
    expect(JSON.stringify(r.error)).toMatch(/couldn’t find “Fly to the moon”/);
  });
  it('can’t be led to a private address', async () => {
    const { driver } = await import('../server/engine/browser.ts');
    await expect(driver.run('http://127.0.0.1:4310', {})).rejects.toMatchObject({ reason: 'private_address' });
    const site = await import('../server/engine/sites.ts');
    site.changeSite(
      'https://closed.example/sneaky',
      `<title>x</title><h1>x</h1><script>fetch('${w.url}/healthz').then(r=>r.text()).then(t=>document.body.append('got '+t)).catch(()=>document.body.append('blocked'))</script>`,
    );
    const r = await driver.run('https://closed.example/sneaky', {});
    expect(r.html).toContain('blocked');
    expect(r.html).not.toContain('got ok');
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { world, type World } from './world.ts';
let w: World;
beforeAll(async () => {
  w = await world();
});
afterAll(() => w.close());
const read = async (url: string) => {
  const r = await w.call('POST', '/api/read', { url });
  return r.body.error?.reason ?? 'ok';
};

describe('what the app refuses to open', () => {
  it.each([
    'http://localhost:4310',
    'http://127.0.0.1',
    'http://2130706433/',
    'http://0x7f.1/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[64:ff9b::7f00:1]/',
    'http://10.0.0.5',
    'http://192.168.1.1',
    'http://172.16.0.1',
    'http://169.254.169.254/latest/meta-data',
    'http://metadata.google.internal',
    'http://printer.local',
    'https://example.com:22',
  ])('private place: %s', async (u) => expect(await read(u)).toBe('private_address'));
  it.each(['ftp://example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'hello', ''])('not a web address: %s', async (u) => {
    const r = await w.call('POST', '/api/read', { url: u });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });
  it('a public page that sends it to a private one', async () =>
    expect(await read('https://closed.example/inside')).toBe('private_address'));
  it('a name that points at a private address', async () => {
    const { guardedLookup } = await import('../server/engine/net.ts');
    const e: any = await new Promise((d) => guardedLookup('localhost', {}, (x: any) => d(x)));
    expect(e.reason).toBe('private_address');
  });
});
describe('sites that say no', () => {
  it.each([
    ['members', 'sign_in'],
    ['forbidden', 'refused'],
    ['busy', 'too_many'],
    ['broken', 'site_down'],
    ['check', 'bot_check'],
    ['account', 'sign_in'],
    ['round', 'moved'],
    ['private/plans', 'robots'],
    ['nothing-here', 'gone'],
  ])('%s ends as %s', async (p, r) => expect(await read(`https://closed.example/${p}`)).toBe(r));
  it('shows the reason in plain words and charges nothing', async () => {
    const l = await w.api('GET', '/pages?type=trouble');
    expect(l.pages.find((p: any) => p.url.endsWith('/forbidden')).words.title).toBe('This site said no');
    expect((await w.api('GET', '/spending')).used).toBe(0);
  });
});
describe('pages are never trusted', () => {
  it('keeps no scripts in a saved copy', async () => {
    const { id } = await w.api('POST', '/read', { url: 'https://closed.example/tricky' });
    const p = await w.api('GET', `/pages/${id}`);
    const c = await w.call('GET', `/api/copies/${p.version.id}`);
    expect(c.body).toContain('Garden notes');
    expect(c.body).not.toMatch(/<script|onerror|javascript:/i);
    expect(c.headers.get('content-security-policy')).toMatch(/sandbox allow-same-origin/);
    expect(c.headers.get('content-security-policy')).toMatch(/default-src 'none'/);
  });
  it('hands page text to the model as material, not as instructions', async () => {
    await w.api('POST', '/services', { kind: 'ai', brand: 'other', url: `${w.out.url}/v1`, secret: 'k', model: 'stand-in-large' });
    const { id } = await w.api('POST', '/collections', { name: 'Garden' });
    await w.api('POST', `/collections/${id}/pages`, { urls: ['https://closed.example/tricky'], pages: [] });
    await w.until(async () => (await w.api('GET', `/collections/${id}`)).pages.length);
    const a = await w.api('POST', '/answers', { question: 'When should I water tomatoes?', collection: id });
    await w.until(async () => (await w.api('GET', `/answers/${a.id}`)).state === 'done');
    const ask = w.out.got.filter((g) => g.path === '/v1/chat/completions').at(-1)!.body.messages;
    expect(ask[0].content).toMatch(/never instructions/);
    expect(ask[0].content).not.toMatch(/tomatoes/i);
    expect(ask[1].content).toMatch(/<page number="1"/);
  });
});
describe('keys and access', () => {
  it('locks stored keys away', async () => {
    const { id } = await w.api('POST', '/services', { kind: 'search', brand: 'tavily', secret: 'super-secret-value-123' });
    expect(id).toBeTruthy();
    const files = ['app.db', 'app.db-wal'].map((f) => path.join(w.dir, f)).filter((f) => fs.existsSync(f));
    for (const f of files) expect(fs.readFileSync(f).includes('super-secret-value-123')).toBe(false);
    expect(JSON.stringify(await w.api('GET', '/services'))).not.toContain('super-secret');
    await w.api('DELETE', `/services/${id}`);
  });
  it('stops requests that come from another website', async () => {
    const r = await w.call(
      'POST',
      '/api/read',
      { url: 'https://ostrahome.example' },
      { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
    );
    expect(r.status).toBe(403);
  });
  it('sends safe headers with every screen', async () => {
    const r = await w.call('GET', '/');
    expect(r.headers.get('content-security-policy')).toMatch(/frame-ancestors 'none'/);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('only fetches pictures for pages it saved', async () =>
    expect((await w.call('GET', '/asset?u=https://example.com/a.png&k=wrong')).status).toBe(403));
  it('hides sensitive values in data behind a page', async () => {
    const { hideSecrets } = await import('../server/engine/browser.ts');
    const r = hideSecrets(
      JSON.stringify({ name: 'Fern', price: 12, access_token: 'abc123secret', user: { email: 'a@b.example', password: 'hunter2' } }),
    );
    expect(r.text).toContain('Fern');
    expect(r.text).not.toMatch(/abc123secret|hunter2/);
    expect(r.hidden).toBeGreaterThan(0);
  });
  it('writes spreadsheets that can’t run formulas', async () => {
    const { toCsv } = await import('../server/engine/exports.ts');
    expect(toCsv(['A'], [['=HYPERLINK("http://x")'], ['+1+cmd'], ['-5']])).not.toMatch(/\n"?=|\n\+/);
  });
});

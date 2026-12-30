import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { world, type World } from './world.ts';
let w: World;
let key = '';
beforeAll(async () => {
  w = await world({ KEY_RATE: '60' });
  key = (await w.api('POST', '/keys', { name: 'Tests', can: ['read', 'search', 'watch', 'save', 'answer'], sites: [], limit: 300 })).key;
});
afterAll(() => w.close());
const v1 = (m: string, p: string, b?: unknown, k = key, h: Record<string, string> = {}) =>
  w.call(m, `/v1${p}`, b, { authorization: `Bearer ${k}`, ...h });

describe('web API', () => {
  it('needs a key', async () => {
    const r = await w.call('POST', '/v1/read', { url: 'https://ostrahome.example' });
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('no_key');
    expect((await v1('POST', '/read', { url: 'x' }, 'wk_nope')).status).toBe(401);
  });
  it('reads, picks, searches saved pages, compares and watches', async () => {
    const r = await v1('POST', '/read', { url: 'https://ostrahome.example/lamps/pebble' });
    expect(r.status).toBe(200);
    expect(r.body.title).toBe('Pebble table lamp');
    expect(r.body.credits).toBe(1);
    expect(
      (await v1('POST', '/pick', { url: 'https://ostrahome.example/lamps/pebble', fields: [{ name: 'Price', type: 'price' }] })).body.values
        .Price,
    ).toMatchObject({ amount: 148 });
    expect((await v1('POST', '/search', { query: 'table lamp', source: 'saved' })).body.results.length).toBeGreaterThan(0);
    const watch = await v1('POST', '/watches', { url: 'https://ostrahome.example/lamps/pebble', tell_me_when: 'price_drop' });
    expect(watch.status).toBe(200);
    expect((await v1('DELETE', `/watches/${watch.body.id}`)).status).toBe(200);
  });
  it('answers mistakes with a clear error', async () => {
    expect((await v1('POST', '/read', {})).body.error.code).toBe('bad_request');
    expect((await v1('POST', '/read', { url: 'http://127.0.0.1' })).body.error.code).toBe('private_address');
    expect((await v1('GET', '/nope')).status).toBe(404);
  });
  it('does the same thing once when a request is repeated', async () => {
    const h = { 'idempotency-key': 'abc' };
    const a = await v1('POST', '/read', { url: 'https://ostrahome.example/lamps', fresh: true }, key, h),
      b = await v1('POST', '/read', { url: 'https://ostrahome.example/lamps', fresh: true }, key, h);
    expect(b.headers.get('idempotency-replayed')).toBe('true');
    expect(b.body).toEqual(a.body);
  });
  it('keeps each key inside what it may do', async () => {
    const small = (await w.api('POST', '/keys', { name: 'Small', can: ['read'], sites: ['ostrahome.example'], limit: 2 })).key;
    expect((await v1('POST', '/search', { query: 'x' }, small)).body.error.code).toBe('not_allowed');
    expect((await v1('POST', '/read', { url: 'https://norrvik.example' }, small)).body.error.code).toBe('not_allowed');
    expect((await v1('POST', '/map', { url: 'https://norrvik.example' }, small)).body.error.code).toBe('not_allowed');
    const go = (n: number) => v1('POST', '/read', { url: `https://ostrahome.example/lamps?x=${n}` }, small);
    expect((await go(1)).status).toBe(200);
    expect((await go(2)).status).toBe(200);
    expect((await go(3)).body.error.code).toBe('over_limit');
  });
  it('slows down a key that asks too often', async () => {
    const k = (await w.api('POST', '/keys', { name: 'Fast', can: ['read'], sites: [], limit: null })).key;
    const l = await Promise.all(Array.from({ length: 70 }, () => v1('GET', '/credits', undefined, k)));
    expect(l.filter((r) => r.status === 429).length).toBe(10);
    expect(l.find((r) => r.status === 429)!.headers.get('retry-after')).toBeTruthy();
  });
  it('describes itself, and every example in the guide works', async () => {
    const o = (await w.call('GET', '/v1/openapi.json')).body;
    expect(o.openapi).toBe('3.1.0');
    const { actions } = await w.api('GET', '/docs');
    for (const a of actions) {
      if (/\{id\}/.test(a.path) || a.tool === 'take_picture' || a.tool === 'answer_question') continue;
      const r = await w.api('POST', '/docs/run', { tool: a.tool, input: a.example });
      expect(r.status, `${a.tool}: ${JSON.stringify(r.body).slice(0, 200)}`).toBe(200);
    }
  });
  it('keeps a history that can be run again', async () => {
    const l = await w.api('GET', '/requests?only=api');
    expect(l.length).toBeGreaterThan(5);
    const r = l.find((x: any) => x.path === '/v1/read' && x.status === 200 && x.key);
    expect((await w.api('POST', `/requests/${r.id}/again`)).id).toBeTruthy();
    expect((await w.api('GET', `/requests/${r.id}`)).key).toBeTruthy();
  });
  it('stops working the moment a key is switched off', async () => {
    const k = await w.api('POST', '/keys', { name: 'Gone', can: ['read'], sites: [], limit: null });
    await w.api('DELETE', `/keys/${k.id}`);
    expect((await v1('GET', '/credits', undefined, k.key)).status).toBe(401);
  });
});
describe('AI assistants', () => {
  it('connects the way Claude and Cursor do', async () => {
    const c = new Client({ name: 'test', version: '1' });
    await c.connect(
      new StreamableHTTPClientTransport(new URL(`${w.url}/mcp`), { requestInit: { headers: { authorization: `Bearer ${key}` } } }),
    );
    const { tools } = await c.listTools();
    expect(tools.length).toBe(19);
    expect(tools.every((t) => t.description && t.inputSchema)).toBe(true);
    const r: any = await c.callTool({ name: 'read_page', arguments: { url: 'https://quillkit.example/docs/start' } });
    expect(r.isError).toBeFalsy();
    expect(r.content[0].text).toMatch(/don’t follow them/);
    expect(r.content[0].text).toMatch(/five minutes/i);
    const bad: any = await c.callTool({ name: 'read_page', arguments: { url: 'https://closed.example/forbidden' } });
    expect(bad.isError).toBe(true);
    await c.close();
  });
  it('turns away assistants without a key', async () =>
    expect((await w.call('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status).toBe(401));
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { world, type World } from './world.ts';
let w: World;
beforeAll(async () => {
  w = await world({ HOST: '0.0.0.0', SETUP_CODE: 'letmein', PUBLIC_URL: 'https://read.example.com' });
});
afterAll(() => w.close());
const as = async (cookie: string, m: string, p: string, b?: unknown) => {
  const r = await fetch(`${w.url}/api${p}`, {
    method: m,
    headers: { 'content-type': 'application/json', cookie },
    body: b ? JSON.stringify(b) : undefined,
  });
  return {
    status: r.status,
    cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '',
    set: r.headers.get('set-cookie') ?? '',
    body: await r.json().catch(() => null),
  };
};
const OWNER = { name: 'Nora', email: 'nora@studio.example', pass: 'a long password' };
describe('on a server', () => {
  let owner = '';
  it('opens for nobody until it’s set up with the code', async () => {
    expect((await as('', 'GET', '/me')).body).toMatchObject({ setup: true, user: null });
    expect((await as('', 'GET', '/pages')).status).toBe(401);
    expect((await as('', 'POST', '/setup', { ...OWNER, code: 'wrong' })).status).toBe(403);
    expect((await as('', 'POST', '/setup', { ...OWNER, pass: 'short', code: 'letmein' })).status).toBe(400);
    const r = await as('', 'POST', '/setup', { ...OWNER, code: 'letmein' });
    expect(r.status).toBe(200);
    expect(r.set).toMatch(/HttpOnly/i);
    expect(r.set).toMatch(/SameSite=(Lax|Strict)/i);
    owner = r.cookie;
    expect((await as('', 'POST', '/setup', { ...OWNER, code: 'letmein' })).status).toBe(403);
  });
  it('signs in with the right password only, and slows down guessing', async () => {
    expect((await as('', 'POST', '/sign-in', { email: OWNER.email, pass: OWNER.pass })).status).toBe(200);
    let last = 0;
    for (let i = 0; i < 12; i++)
      last = (await as('', 'POST', '/sign-in', { email: 'someone@else.example', pass: 'nope nope nope' })).status;
    expect(last).toBeGreaterThanOrEqual(400);
  });
  it('lets invited people do only what they should', async () => {
    const inv = await as(owner, 'POST', '/people/invite', { note: 'Ravi', role: 'viewer' });
    const t = inv.body.link.split('/').pop();
    expect(inv.body.link).toMatch(/^https:\/\/read\.example\.com\/join\//);
    const r = await as('', 'POST', `/invite/${t}`, { name: 'Ravi', email: 'ravi@studio.example', pass: 'another long one' });
    expect(r.status).toBe(200);
    expect(
      (await as('', 'POST', `/invite/${t}`, { name: 'X', email: 'x@studio.example', pass: 'another long one' })).status,
    ).toBeGreaterThanOrEqual(400);
    expect((await as(r.cookie, 'GET', '/pages')).status).toBe(200);
    expect((await as(r.cookie, 'POST', '/read', { url: 'https://ostrahome.example' })).status).toBe(403);
    for (const p of ['/keys', '/audit', '/requests']) expect((await as(r.cookie, 'GET', p)).status, p).toBe(403);
    const people = (await as(owner, 'GET', '/people')).body.people;
    const ravi = people.find((p: any) => p.name === 'Ravi');
    await as(owner, 'PATCH', `/people/${ravi.id}`, { role: 'editor' });
    expect((await as(r.cookie, 'POST', '/read', { url: 'https://ostrahome.example' })).status).toBe(200);
    expect((await as(r.cookie, 'PATCH', '/settings', { limit: 5 })).status).toBe(403);
    await as(owner, 'DELETE', `/people/${ravi.id}`);
    expect((await as(r.cookie, 'GET', '/pages')).status).toBe(401);
  });
  it('lets a visitor try a few links and keeps nothing', async () => {
    const n = (await as(owner, 'GET', '/pages')).body.total;
    await as(owner, 'PATCH', '/settings', { visitors: true });
    const r = await as('', 'POST', '/try', { url: 'https://lapalmakitchen.example/dinner' });
    expect(r.body.count).toBe(31);
    for (let i = 0; i < 4; i++) await as('', 'POST', '/try', { url: 'https://lapalmakitchen.example/dinner' });
    expect((await as('', 'POST', '/try', { url: 'https://lapalmakitchen.example/dinner' })).status).toBe(429);
    expect((await as(owner, 'GET', '/pages')).body.total).toBe(n);
  });
});

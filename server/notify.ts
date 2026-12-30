// Tells people about things: in the app always, and anywhere else they connected.
import nodemailer from 'nodemailer';
import { APP_NAME, now, PUBLIC_URL } from './config.ts';
import { all, insert, json, newId, one, patch, run } from './db.ts';
import { fetchUrl } from './engine/net.ts';
import { asStop } from './engine/stop.ts';
import { seal, sign, unseal } from './secrets.ts';

export type Notice = {
  kind: 'change' | 'price' | 'stock' | 'done' | 'failed' | 'limit' | 'service';
  title: string;
  body?: string;
  link?: string;
  data?: unknown;
};
export const EVENTS: Record<string, string> = {
  change: 'A page changes',
  price: 'A price changes',
  stock: 'Something sells out or comes back',
  done: 'Work finishes',
  failed: 'Work fails',
  limit: 'You’re close to your credit limit',
  service: 'A connected service stops working',
};
export const CHANNELS: Record<
  string,
  { name: string; about: string; fields: { key: string; label: string; hint: string; secret?: boolean }[] }
> = {
  webhook: {
    name: 'Your own app',
    about: 'We send a signed message to an address you give',
    fields: [{ key: 'url', label: 'Address', hint: 'https://your-app.com/hook' }],
  },
  slack: {
    name: 'Slack',
    about: 'Posts in a channel',
    fields: [{ key: 'url', label: 'Slack webhook address', hint: 'https://hooks.slack.com/services/…', secret: true }],
  },
  discord: {
    name: 'Discord',
    about: 'Posts in a channel',
    fields: [{ key: 'url', label: 'Discord webhook address', hint: 'https://discord.com/api/webhooks/…', secret: true }],
  },
  telegram: {
    name: 'Telegram',
    about: 'Sends you a message from your bot',
    fields: [
      { key: 'token', label: 'Bot token', hint: '123456:ABC…', secret: true },
      { key: 'chat', label: 'Chat number', hint: '987654321' },
    ],
  },
  email: {
    name: 'Email',
    about: 'Sends through your own mail server',
    fields: [
      { key: 'host', label: 'Mail server', hint: 'smtp.example.com' },
      { key: 'port', label: 'Port', hint: '587' },
      { key: 'user', label: 'User name', hint: 'you@example.com' },
      { key: 'pass', label: 'Password', hint: '', secret: true },
      { key: 'from', label: 'From', hint: 'alerts@example.com' },
      { key: 'to', label: 'To', hint: 'you@example.com' },
    ],
  },
};
/** Where messages go is checked like any other address. Tests and home setups can allow local ones. */
const LOCAL_OK = process.env.ALLOW_LOCAL_HOOKS === '1';
const send = async (url: string, body: string, headers: Record<string, string> = {}): Promise<number> => {
  if (LOCAL_OK && /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) {
    const r = await fetch(url, {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/json', ...headers },
      signal: AbortSignal.timeout(10_000),
    });
    return r.status;
  }
  return (
    await fetchUrl(url, {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/json', ...headers },
      timeout: 10_000,
      maxBytes: 200_000,
    })
  ).status;
};

export const notify = (n: Notice) => {
  insert('notices', { id: newId('n'), at: now(), kind: n.kind, title: n.title, body: n.body ?? '', link: n.link ?? '' });
  for (const h of all("SELECT * FROM hooks WHERE state='on'")) {
    const ev = json<string[]>(h.events, []);
    if (ev.length && !ev.includes(n.kind)) continue;
    insert('deliveries', {
      id: newId('d'),
      hook_id: h.id,
      event: n.kind,
      body: JSON.stringify({
        event: n.kind,
        title: n.title,
        body: n.body ?? '',
        link: n.link ? PUBLIC_URL + n.link : '',
        at: new Date(now()).toISOString(),
        data: n.data ?? null,
      }),
      state: 'waiting',
      next_at: 0,
      at: now(),
    });
  }
};
const deliver = async (d: any) => {
  const h = one('SELECT * FROM hooks WHERE id=?', d.hook_id);
  if (!h) return;
  const c = json<any>(unseal(h.url), {});
  const m = json<any>(d.body, {});
  const text = [m.title, m.body, m.link].filter(Boolean).join('\n');
  let status = 0;
  try {
    if (h.kind === 'webhook') {
      const t = Math.floor(Date.now() / 1000);
      status = await send(c.url, d.body, {
        'x-webhook-id': d.id,
        'x-webhook-timestamp': String(t),
        'x-webhook-signature': `v1=${sign(`${d.id}.${t}.${d.body}`, unseal(h.secret))}`,
      });
    } else if (h.kind === 'slack') status = await send(c.url, JSON.stringify({ text }));
    else if (h.kind === 'discord')
      status = await send(c.url, JSON.stringify({ content: text.slice(0, 1900), allowed_mentions: { parse: [] } }));
    else if (h.kind === 'telegram')
      status = await send(
        `${process.env.TELEGRAM_API ?? 'https://api.telegram.org'}/bot${c.token}/sendMessage`,
        JSON.stringify({ chat_id: c.chat, text }),
      );
    else if (h.kind === 'email') {
      const port = Number(c.port) || 587;
      await nodemailer
        .createTransport({
          host: c.host,
          port,
          secure: port === 465,
          auth: c.user ? { user: c.user, pass: c.pass } : undefined,
          connectionTimeout: 10_000,
        })
        .sendMail({ from: `${APP_NAME} <${c.from}>`, to: c.to, subject: m.title, text });
      status = 200;
    }
    if (status >= 200 && status < 300) {
      patch('deliveries', d.id, { state: 'sent', status, tries: d.tries + 1, error: null });
      return;
    }
    throw new Error(`It answered with ${status}`);
  } catch (e) {
    const tries = d.tries + 1;
    const why = e.message?.startsWith('It answered') ? e.message : asStop(e).message;
    patch(
      'deliveries',
      d.id,
      tries >= 6
        ? { state: 'failed', status: status || null, tries, error: why }
        : { state: 'waiting', status: status || null, tries, next_at: Date.now() + 5000 * 4 ** (tries - 1), error: why },
    );
  }
};
let busy = false;
export const deliverDue = async () => {
  if (busy) return;
  busy = true;
  try {
    for (const d of all("SELECT * FROM deliveries WHERE state='waiting' AND next_at<=? ORDER BY at LIMIT 20", Date.now())) await deliver(d);
  } finally {
    busy = false;
  }
};
export const saveChannel = (kind: string, name: string, conf: Record<string, string>, events: string[]) => {
  const id = newId('hook'),
    secret = `whsec_${sign(id + Math.random()).slice(0, 40)}`;
  insert('hooks', {
    id,
    kind,
    name: name || CHANNELS[kind].name,
    url: seal(JSON.stringify(conf)),
    secret: seal(secret),
    events: JSON.stringify(events),
    state: 'on',
    created: now(),
  });
  return { id, secret: kind === 'webhook' ? secret : undefined };
};
export const testChannel = async (id: string) => {
  const d = {
    id: newId('d'),
    hook_id: id,
    event: 'test',
    body: JSON.stringify({
      event: 'test',
      title: `Test message from ${APP_NAME}`,
      body: 'If you can read this, it works.',
      link: '',
      at: new Date().toISOString(),
      data: null,
    }),
    state: 'waiting',
    next_at: Number.MAX_SAFE_INTEGER,
    at: now(),
  };
  insert('deliveries', d);
  await deliver({ ...d, tries: 5 });
  return one('SELECT state,status,error FROM deliveries WHERE id=?', d.id);
};
export const resend = async (id: string) => {
  const d = one('SELECT * FROM deliveries WHERE id=?', id);
  if (d) {
    run("UPDATE deliveries SET state='waiting' WHERE id=?", id);
    await deliver({ ...d, tries: 0 });
  }
  return one('SELECT state,status,error FROM deliveries WHERE id=?', id);
};

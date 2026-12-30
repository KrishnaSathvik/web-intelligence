// The only door to the outside. Every request the app makes to a website goes through here.
import dns from 'node:dns';
import net from 'node:net';
import ipaddr from 'ipaddr.js';
import { Agent, ProxyAgent, request, type Dispatcher } from 'undici';
import { LIMITS, OUTBOUND_PROXY, USER_AGENT } from '../config.ts';
import { Stop } from './stop.ts';
import { isSample, readSample } from './sites.ts';

/** Only ordinary public addresses pass. Everything else (home, office, cloud metadata, this computer) is refused. */
export const isPublicIp = (ip: string) => {
  try {
    let a = ipaddr.parse(ip);
    if (a.kind() === 'ipv6') {
      const v6 = a as ipaddr.IPv6;
      if (v6.isIPv4MappedAddress()) a = v6.toIPv4Address();
      else {
        const p = v6.parts;
        // NAT64 and 6to4 carry an IPv4 address inside; judge that one.
        if (p[0] === 0x64 && p[1] === 0xff9b) a = new ipaddr.IPv4([p[6] >> 8, p[6] & 255, p[7] >> 8, p[7] & 255]);
        else if (p[0] === 0x2002) a = new ipaddr.IPv4([p[1] >> 8, p[1] & 255, p[2] >> 8, p[2] & 255]);
      }
    }
    return a.range() === 'unicast';
  } catch {
    return false;
  }
};
const BLOCKED = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|private|localdomain|onion|home\.arpa)$/i;
const PORTS = new Set(['', '80', '443', '8080', '8443']);

export const checkUrl = (raw: string, base?: string): URL => {
  let u: URL;
  const t = String(raw ?? '').trim();
  if (!t || t.length > 4000) throw new Stop('bad_address');
  try {
    u = base ? new URL(t, base) : new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[\w.-]+:\d+(\/|$)/.test(t) ? t : `https://${t}`);
  } catch {
    throw new Stop('bad_address');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Stop('bad_address');
  if (u.username || u.password) {
    u.username = '';
    u.password = '';
  }
  const h = u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (net.isIP(h)) {
    if (!isPublicIp(h)) throw new Stop('private_address');
  } else {
    if (BLOCKED.test(h)) throw new Stop('private_address');
    if (!/\./.test(h) || /\s/.test(h)) throw new Stop('bad_address');
  }
  if (!PORTS.has(u.port)) throw new Stop('private_address');
  u.hash = '';
  return u;
};

/** Looks up a name and refuses it when any answer is private. Runs when the socket opens, so the answer can't change in between. */
export const guardedLookup = (host: string, opts: any, cb: any) => {
  dns.lookup(host, { ...opts, all: true }, (err, list: any) => {
    if (err) return cb(err);
    if (!list.length || list.some((x: any) => !isPublicIp(x.address))) return cb(new Stop('private_address'));
    if (opts?.all) cb(null, list);
    else cb(null, list[0].address, list[0].family);
  });
};
const direct = new Agent({
  connect: { lookup: guardedLookup as any, timeout: 10_000 },
  connections: 6,
  keepAliveTimeout: 8000,
  bodyTimeout: LIMITS.requestMs,
  headersTimeout: LIMITS.requestMs,
});
const proxied = OUTBOUND_PROXY ? new ProxyAgent({ uri: OUTBOUND_PROXY }) : null;

export type Fetched = {
  url: string;
  status: number;
  headers: Record<string, string>;
  type: string;
  body: Buffer;
  ms: number;
  hops: string[];
};
export type FetchOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  maxBytes?: number;
  timeout?: number;
  accept?: string;
  language?: string;
  signal?: AbortSignal;
  onHop?: (u: URL) => void | Promise<void>;
};

const flat = (h: Record<string, string | string[] | undefined>) =>
  Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v.join(', ') : (v ?? '')]));

export async function fetchUrl(raw: string, o: FetchOptions = {}): Promise<Fetched> {
  let u = checkUrl(raw);
  const t0 = performance.now();
  const hops: string[] = [];
  const max = o.maxBytes ?? LIMITS.pageBytes;
  const seen = new Set<string>();
  const deadline = AbortSignal.timeout(o.timeout ?? LIMITS.requestMs);
  const signal = o.signal ? AbortSignal.any([o.signal, deadline]) : deadline;
  for (let i = 0; i <= LIMITS.redirects; i++) {
    await o.onHop?.(u);
    let status: number, headers: Record<string, string>, body: Buffer;
    if (isSample(u.hostname)) {
      const a = readSample(u);
      status = a.status;
      headers = { 'content-type': a.type, ...a.headers };
      body = a.body;
    } else {
      // Behind a company proxy the proxy looks names up; check here too whenever this computer can.
      if (proxied && !net.isIP(u.hostname))
        await new Promise<void>((ok, no) =>
          dns.lookup(u.hostname, { all: true }, (e, l) =>
            !e && l.some((x) => !isPublicIp(x.address)) ? no(new Stop('private_address')) : ok(),
          ),
        );
      const r: Dispatcher.ResponseData = await request(u, {
        method: (o.method ?? 'GET') as any,
        body: o.body,
        dispatcher: proxied ?? direct,
        signal,
        headers: {
          'user-agent': USER_AGENT,
          accept: o.accept ?? 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': o.language || 'en-US,en;q=0.8',
          'accept-encoding': 'gzip, deflate, br',
          ...o.headers,
        },
      });
      status = r.statusCode;
      headers = flat(r.headers);
      if (status >= 300 && status < 400 && status !== 304 && headers.location) {
        r.body.destroy();
        body = Buffer.alloc(0);
      } else {
        if (Number(headers['content-length'] ?? 0) > max) {
          r.body.destroy();
          throw new Stop('too_big');
        }
        body = await unpack(r.body as any, headers['content-encoding'] ?? '', max);
      }
    }
    if (status >= 300 && status < 400 && status !== 304 && headers.location) {
      const next = checkUrl(headers.location, u.href);
      if (seen.has(next.href)) throw new Stop('moved');
      seen.add(next.href);
      hops.push(u.href);
      u = next;
      continue;
    }
    return {
      url: u.href,
      status,
      headers,
      type: (headers['content-type'] ?? '').split(';')[0].trim().toLowerCase(),
      body,
      ms: Math.round(performance.now() - t0),
      hops,
    };
  }
  throw new Stop('moved');
}

import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Writable } from 'node:stream';
/** Unpacks as it arrives and stops at the size limit, so a small packed page can't fill the memory. */
async function unpack(src: NodeJS.ReadableStream, enc: string, max: number) {
  const parts: Buffer[] = [];
  let n = 0;
  const sink = new Writable({
    write(c, _e, cb) {
      n += c.length;
      if (n > max) return cb(new Stop('too_big'));
      parts.push(c);
      cb();
    },
  });
  const mid = enc.includes('br')
    ? zlib.createBrotliDecompress()
    : enc.includes('gzip')
      ? zlib.createGunzip()
      : enc.includes('deflate')
        ? zlib.createInflate()
        : enc.includes('zstd')
          ? (zlib as any).createZstdDecompress()
          : null;
  if (mid) await pipeline(src, mid, sink);
  else await pipeline(src, sink);
  return Buffer.concat(parts);
}

export const decode = (b: Buffer, contentType = '') => {
  let cs = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (!cs) cs = /<meta[^>]+charset=["']?\s*([\w-]+)/i.exec(b.subarray(0, 4096).toString('latin1'))?.[1];
  try {
    return new TextDecoder(cs ?? 'utf-8').decode(b);
  } catch {
    return new TextDecoder().decode(b);
  }
};

/** Turns a site's answer into a clear stop, or lets it through. */
export const judge = (r: Fetched, asked: string, html = '') => {
  const s = r.status;
  const head = html.slice(0, 6000).toLowerCase();
  const wait = Number(r.headers['retry-after']);
  const retryAfter = Number.isFinite(wait) ? Math.min(wait, 3600) : undefined;
  if (
    r.headers['cf-mitigated'] === 'challenge' ||
    (html.length < 60_000 &&
      /<title>\s*(just a moment|attention required|access denied|are you a robot|robot check|verify you are human|pardon our interruption)/.test(
        head,
      )) ||
    (html.length < 15_000 && /(g-recaptcha|h-captcha|cf-turnstile|px-captcha|captcha-delivery)/.test(head))
  )
    throw new Stop('bot_check', { status: s });
  if (s === 401 || s === 407) throw new Stop('sign_in', { status: s });
  if (s === 403 || s === 451) throw new Stop('refused', { status: s });
  if (s === 404 || s === 410) throw new Stop('gone', { status: s });
  if (s === 429) throw new Stop('too_many', { status: s, retryAfter });
  if (s === 503 || s >= 500) throw new Stop('site_down', { status: s, retryAfter });
  if (s >= 400) throw new Stop('refused', { status: s });
  const login = /\/(log-?in|sign-?in|sso|auth|account\/login)(\/|\?|$)/i;
  if (r.hops.length && login.test(new URL(r.url).pathname) && !login.test(asked) && /type=["']?password/.test(html.toLowerCase()))
    throw new Stop('sign_in', { status: s });
};

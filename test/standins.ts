// Stand-ins for the outside services, so the tests can check how the app talks to them without any account.
// The model here only copies sentences out of the pages it's given. It isn't a real one.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';

export type Got = { path: string; headers: http.IncomingHttpHeaders; body: any; raw: string };
type Page = { n: number; site: string; text: string };
const pagesIn = (t: string): Page[] =>
  [...t.matchAll(/<page number="(\d+)" site="([^"]*)"[^>]*>\n([\s\S]*?)\n<\/page>/g)].map((m) => ({ n: +m[1], site: m[2], text: m[3] }));
const line = (p: Page | undefined, re: RegExp) =>
  p?.text
    .split('\n')
    .map((l) => l.replace(/^[#*\-\s|]+|[*|\s]+$/g, '').trim())
    .find((l) => re.test(l) && l.length < 260) ?? '';
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);
const best = (p: Page, q: string) => {
  const w = words(q);
  let top = '',
    score = -1;
  for (const l of p.text.split(/\n+/).map((x) => x.replace(/^[#*\-\s]+/, '').trim())) {
    if (l.length < 25 || l.length > 260 || l.includes('|')) continue;
    const n = [...words(l)].filter((x) => w.has(x)).length;
    if (n > score) {
      score = n;
      top = l;
    }
  }
  return top || p.text.slice(0, 120);
};

const answer = (prompt: string) => {
  const ps = pagesIn(prompt);
  const q = /\nQuestion: ([^\n]+)\n\nHow to answer/.exec(prompt)?.[1] ?? '';
  const at = (s: string) => ps.find((p) => p.site.includes(s) && /\$\d/.test(p.text)) ?? ps.find((p) => p.site.includes(s));
  const n = (s: string) => at(s)?.n ?? 0;
  if (/cheapest|team of (ten|10)/i.test(q) && at('brightdesk')) {
    const price = /\$(\d+)/.exec(/Team[\s\S]{0,60}/.exec(at('brightdesk')!.text)?.[0] ?? '')?.[1] ?? '29';
    const quotes = [
      ['brightdesk', /up to 20 people/i],
      ['tallyroom', /\$3/],
      ['fieldnest', /billed yearly/i],
      ['dailyharbor', /\$24 a month/],
    ]
      .map(([s, re]) => ({ source: n(s as string), quote: line(at(s as string), re as RegExp) }))
      .filter((x) => x.source && x.quote);
    return {
      answer: `Brightdesk costs the least for ten people: $${price} a month on its Team plan. Tallyroom comes to $30 a month.`,
      sections: [
        {
          title: 'What ten people would pay',
          text: `Brightdesk charges one price for the whole team, up to 20 people. Tallyroom and Fieldnest charge for each person, so the bill grows as you hire.`,
          sources: [n('brightdesk'), n('tallyroom')].filter(Boolean),
        },
        {
          title: 'Check how they bill',
          text: 'Fieldnest only bills yearly, so you would pay for all twelve months at once.',
          sources: [n('fieldnest')].filter(Boolean),
        },
      ],
      compare: {
        columns: ['Tool', 'Plan', 'Ten people, a month'],
        rows: [
          { cells: ['Brightdesk', 'Team', `$${price}`], source: n('brightdesk') },
          { cells: ['Tallyroom', 'Group', '$30'], source: n('tallyroom') },
          { cells: ['Fieldnest', 'Crew', '$40, billed yearly'], source: n('fieldnest') },
        ].filter((r) => r.source),
      },
      disagree:
        at('dailyharbor') && price !== '24'
          ? [
              {
                about: 'Brightdesk’s Team plan',
                sides: [
                  { says: `$${price} a month`, source: n('brightdesk') },
                  { says: '$24 a month', source: n('dailyharbor') },
                ],
                note: 'Go by Brightdesk’s own page. The article is from November, before the price went up.',
              },
            ]
          : [],
      missing: ['Whether any of them gives a discount for paying yearly', 'What happens to your data if you leave'],
      next: ['What would it cost for 25 people?', 'Which of them has a free trial?'],
      quotes,
      main_source: n('brightdesk'),
    };
  }
  const use = ps.slice(0, 4).map((p) => ({ p, s: best(p, q) }));
  return {
    answer: use[0].s,
    sections: use.slice(1).map((u) => ({ title: `From ${u.p.site}`, text: u.s, sources: [u.p.n] })),
    compare: null,
    disagree: [],
    missing: [],
    next: [],
    quotes: use.map((u) => ({ source: u.p.n, quote: u.s })),
    main_source: use[0].p.n,
  };
};
const reply = (sys: string, prompt: string) => {
  if (/"main_source"/.test(sys)) return answer(prompt);
  if (/"searches"/.test(sys)) {
    const q = /Someone asked: ([^\n]+)/.exec(prompt)?.[1] ?? '';
    return { searches: [q, `${q} official page`] };
  }
  if (/"points"/.test(sys))
    return {
      points: prompt
        .split('\n')
        .map((l) => l.replace(/^[#*\-\s]+/, '').trim())
        .filter((l) => l.length > 30 && l.length < 200 && !l.startsWith('<') && !/^Sum this up/.test(l))
        .slice(0, 4),
    };
  if (/"fields"/.test(sys)) {
    const text = /<page>\n([\s\S]*?)\n<\/page>/.exec(prompt)?.[1] ?? '';
    return {
      fields: [...(/Find these on the page: ([^\n]+)/.exec(prompt)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => {
        const l = text.split('\n').find((x) => x.toLowerCase().includes(m[1].toLowerCase().split(' ')[0])) ?? '';
        return { name: m[1], value: l.slice(0, 120), quote: l.slice(0, 120) };
      }),
    };
  }
  return { ok: true };
};
/** A small index over the sample pages, answering the way a SearXNG server does. */
const index = (roots: string[]) => {
  const out: { url: string; title: string; content: string; all: string }[] = [];
  const walk = (host: string, dir: string, base: string) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(host, p, base);
      else if (f.name.endsWith('.html')) {
        const h = fs.readFileSync(p, 'utf8');
        const rel = path
          .relative(base, p)
          .replace(/(^|\/)index\.html$/, '')
          .replace(/\.html$/, '');
        const text = h
          .replace(/<(script|style|head|nav|footer)[\s\S]*?<\/\1>/g, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&\w+;/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const title = (/<title>([^<]+)/.exec(h)?.[1] ?? rel).trim();
        out.push({ url: `https://${host}/${rel}`, title, content: text.slice(0, 220), all: `${title} ${text}`.toLowerCase() });
      }
    }
  };
  for (const r of roots)
    for (const h of fs.readdirSync(r)) if (fs.statSync(path.join(r, h)).isDirectory()) walk(h, path.join(r, h), path.join(r, h));
  return out;
};

export const standins = async (o: { slow?: () => number } = {}) => {
  const got: Got[] = [];
  const down = new Set<string>();
  const here = path.dirname(new URL(import.meta.url).pathname);
  const pages = index([path.join(here, '../server/samples'), path.join(here, 'sites')]);
  const server = http.createServer(async (q, r) => {
    let raw = '';
    for await (const c of q) raw += c;
    let body: any = raw;
    try {
      body = JSON.parse(raw);
    } catch {
      /* not JSON */
    }
    const u = new URL(q.url!, 'http://x');
    got.push({ path: u.pathname + u.search, headers: q.headers, body, raw });
    const send = (v: unknown, s = 200) => {
      r.writeHead(s, { 'content-type': 'application/json' });
      r.end(JSON.stringify(v));
    };
    if ([...down].some((d) => u.pathname.startsWith(d))) return send({ error: 'down' }, 500);
    if (u.pathname === '/v1/models')
      return q.headers.authorization === 'Bearer wrong'
        ? send({}, 401)
        : send({ data: [{ id: 'stand-in-large' }, { id: 'stand-in-small' }] });
    if (u.pathname === '/v1/chat/completions') {
      if (q.headers.authorization === 'Bearer wrong') return send({}, 401);
      const ms = o.slow?.() ?? 0;
      if (ms) await new Promise((d) => setTimeout(d, ms));
      const m = body.messages;
      return send({
        choices: [{ message: { content: JSON.stringify(reply(m[0].content, m[1].content)) } }],
        usage: { prompt_tokens: Math.round(raw.length / 4), completion_tokens: 220 },
      });
    }
    if (u.pathname === '/search') {
      const s = (u.searchParams.get('q') ?? '').toLowerCase();
      const w = [...new Set(s.replace(/-?site:\S+|[()]|\bor\b/g, ' ').match(/[a-z]{3,}/g) ?? [])].filter(
        (x) => !['which', 'these', 'what', 'the', 'for', 'and', 'with', 'official', 'page', 'does', 'much', 'how'].includes(x),
      );
      const hit = pages
        .map((p) => ({
          p,
          n:
            w.filter((x) => p.all.includes(x.replace(/s$/, ''))).length +
            w.filter((x) => p.title.toLowerCase().includes(x)).length +
            (/cheap|price|plan/.test(s) && /\$\d+ (\/|a )(month|person)|plans and pricing|tools for/.test(p.all) ? 6 : 0),
        }))
        .filter((x) => x.n > 0)
        .sort((a, b) => b.n - a.n)
        .slice(0, 24);
      return send({ results: hit.map(({ p }) => ({ url: p.url, title: p.title, content: p.content })) });
    }
    if (u.pathname.startsWith('/telegram/')) return send({ ok: true, result: {} });
    if (u.pathname.startsWith('/hook')) return send({ ok: true });
    send({}, 404);
  });
  await new Promise<void>((d) => server.listen(0, '127.0.0.1', d));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, got, down, close: () => server.close() };
};

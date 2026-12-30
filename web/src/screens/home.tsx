import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Copy,
  FileText,
  Globe,
  Layers,
  Link2,
  MessageCircle,
  Palette,
  Plug,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import {
  ago,
  bigOf,
  changed,
  fresh,
  get,
  go,
  looksLikeLink,
  many,
  num,
  picture,
  post,
  setQuery,
  troubleOf,
  useData,
  usePath,
  useQuery,
  type Problem,
} from '../lib.ts';
import { A, Bar, Bit, Btn, copy, Dot, Empty, Fav, Icon, Reading, say, Seg, Sorry, Tabs, Thumb, Tile, useMe, Wait, Wrong } from '../ui.tsx';
import { Head, Mark, Screen, sideNow, typeOf, useTitle, type Side } from '../shell.tsx';
import { Dial, Fan, Globe as World, InOut, Many, Ring, type FanCard, type From, type Point } from '../visuals.tsx';
import { Details, Rows } from './page.tsx';

const MODES = [
  { id: 'page', name: 'One page', i: FileText, hint: 'Paste any web address', do: 'Read page', icon: Link2, cost: '1 credit' },
  {
    id: 'site',
    name: 'Whole site',
    i: Layers,
    hint: 'Paste a site’s address, like example.com',
    do: 'See its pages',
    icon: Layers,
    cost: '1 credit',
  },
  { id: 'search', name: 'Search the web', i: Globe, hint: 'What are you looking for?', do: 'Search', icon: Globe, cost: '1 credit' },
  { id: 'ask', name: 'Ask a question', i: MessageCircle, hint: 'Ask anything', do: 'Ask', icon: MessageCircle, cost: 'Up to 8 credits' },
  {
    id: 'watch',
    name: 'Watch for changes',
    i: Bell,
    hint: 'Paste the page you want to keep an eye on',
    do: 'Choose what to watch',
    icon: Bell,
    cost: '',
  },
  {
    id: 'brand',
    name: 'Brand and colors',
    i: Palette,
    hint: 'Paste a company’s website',
    do: 'Look it up',
    icon: Palette,
    cost: 'Up to 3 credits',
  },
];
const DOING: Record<string, string> = {
  page: 'Opening the page and working out what’s on it…',
  search: 'Searching…',
  ask: 'Getting started…',
  brand: 'Reading the home page and a few others…',
};
/** Says what's missing before anyone types a question, not after. */
const Before = ({ mode, side }: { mode: string; side: Side | null }) =>
  mode === 'ask' && side && !side.ai ? (
    <p className="m s">
      You’ll get the closest parts of each page. To get a written answer,{' '}
      <A to="/settings/services" className="link">
        connect an AI model
      </A>
      .
    </p>
  ) : mode === 'search' && side && !side.search ? (
    <p className="m s">
      This looks in Wikipedia for now. To search the whole web,{' '}
      <A to="/settings/services" className="link">
        connect a search service
      </A>
      .
    </p>
  ) : null;
export const AskBox = ({ start = 'page', first, text = '' }: { start?: string; first?: string; text?: string }) => {
  const [mode, set] = useState(start);
  const [v, put] = useState(first || text);
  const [busy, wait] = useState(false);
  const [bad, fail] = useState<Problem | null>(null);
  const { data: side } = useData<Side>('/side');
  const m = MODES.find((x) => x.id === mode)!;
  const stop = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const run = async (t = v.trim()) => {
    fail(null);
    if (!t) {
      field.current?.focus();
      return fail({
        reason: '',
        title: mode === 'search' ? 'Type what you’re looking for' : mode === 'ask' ? 'Type your question' : 'Paste a link first',
        body: '',
      });
    }
    const links = t.split(/[\s,]+/).filter(looksLikeLink);
    if (mode === 'page' && links.length > 1 && links.length === t.split(/[\s,]+/).filter(Boolean).length)
      return go(`/bulk?urls=${encodeURIComponent(links.join('\n'))}`);
    if (mode === 'site') return go(`/sites/map?url=${encodeURIComponent(t)}`);
    if (mode === 'watch') return go(`/watching/new?url=${encodeURIComponent(t)}`);
    wait(true);
    stop.current = new AbortController();
    try {
      if (mode === 'search') {
        const s = sideNow();
        const r = await post('/search', { query: t, source: s?.search ? 'web' : 'wikipedia' }, stop.current.signal);
        changed();
        go(`/searches/${r.id}`);
      } else if (mode === 'ask') {
        const r = await post(
          '/answers',
          { question: t, mode: 'quick', source: sideNow()?.search ? 'web' : 'wikipedia' },
          stop.current.signal,
        );
        changed();
        fresh.id = r.id;
        go(`/answers/${r.id}`);
      } else if (mode === 'brand') {
        const r = await post('/brands', { url: t }, stop.current.signal);
        changed();
        go(`/brands/${r.id}`);
      } else {
        const r = await post('/read', { url: t }, stop.current.signal);
        changed();
        fresh.id = r.id;
        go(`/pages/${r.id}`);
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      const p = troubleOf(e);
      if (p.page) {
        changed();
        go(`/pages/${p.page}`);
      } else fail(p);
    } finally {
      wait(false);
    }
  };
  useEffect(() => {
    if (first) void run(first);
  }, []); // eslint-disable-line
  const add = async (l: FileList | null) => {
    if (!l?.length) return;
    wait(true);
    fail(null);
    try {
      let id = '';
      for (const f of l) {
        const b = new FormData();
        b.append('file', f);
        id = (await post('/files', b)).id;
      }
      changed();
      go(l.length > 1 ? '/pages?type=files' : `/pages/${id}`);
    } catch (e) {
      fail(troubleOf(e));
    } finally {
      wait(false);
      if (file.current) file.current.value = '';
    }
  };
  return (
    <div
      className="askbox"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) void add(e.dataTransfer.files);
      }}
    >
      <Seg
        label="What to do"
        list={MODES}
        on={mode}
        set={(x) => {
          set(x);
          fail(null);
          field.current?.focus();
        }}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <Icon i={m.icon} s={22} />
        <input
          ref={field}
          value={v}
          onChange={(e) => put(e.target.value)}
          placeholder={m.hint}
          aria-label={m.hint}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={mode === 'ask' || mode === 'search'}
        />
        <span className="brk only-phone" />
        {mode === 'page' && (
          <>
            <input ref={file} type="file" hidden multiple onChange={(e) => void add(e.target.files)} aria-label="Add a file" />
            <Btn i={Upload} label="Read a file from your computer" onClick={() => file.current?.click()} />
          </>
        )}
        <span className="m nw cost">{m.cost}</span>
        {busy ? (
          <Btn kind="line" onClick={() => stop.current?.abort()}>
            <span className="row">
              <span className="spin" /> Stop
            </span>
          </Btn>
        ) : (
          <Btn kind="main" type="submit" after={ArrowRight}>
            {m.do}
          </Btn>
        )}
      </form>
      {bad || busy || (mode === 'ask' && side && !side.ai) || (mode === 'search' && side && !side.search) ? (
        <div className="more">
          {bad ? <Wrong p={bad} /> : busy ? <p className="m s">{DOING[mode]}</p> : <Before mode={mode} side={side ?? null} />}
        </div>
      ) : null}
    </div>
  );
};
const TO: Record<string, (id: string) => string> = {
  page: (id) => `/pages/${id}`,
  site: (id) => `/jobs/${id}`,
  search: (id) => `/searches/${id}`,
  answer: (id) => `/answers/${id}`,
};
export const COLS = 'minmax(0, 2.3fr) minmax(0, .9fr) minmax(0, 1.35fr) 104px';
export const Recent = ({ items }: { items: any[] }) => (
  <div className="table">
    <div className="tr th" style={{ gridTemplateColumns: COLS }}>
      <span>Name</span>
      <span>What’s inside</span>
      <span>Needs a look</span>
      <span className="end">Last read</span>
    </div>
    {items.map((x) => (
      <a
        key={x.type + x.id}
        className="tr"
        style={{ gridTemplateColumns: COLS }}
        href={TO[x.type](x.id)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey) return;
          e.preventDefault();
          go(TO[x.type](x.id));
        }}
      >
        <span className="name">
          <Thumb
            image={x.image}
            host={x.host}
            icon={x.icon}
            i={x.type === 'page' ? undefined : x.type === 'site' ? Layers : x.type === 'search' ? Globe : MessageCircle}
          />
          <div>
            <div className="b cut">{x.name}</div>
            <div className="m cut">{x.sub}</div>
          </div>
        </span>
        <span className="under cut m">{x.inside}</span>
        <span className="under">
          {x.level === 'progress' ? (
            <span className="status">
              <Bar share={x.share} />
              {x.note}
            </span>
          ) : x.level && x.note ? (
            <Dot level={x.level}>
              <span className="cut">{x.note}</span>
            </Dot>
          ) : null}
        </span>
        <span className="end">
          {x.type === 'page' && x.level !== 'bad' && (
            <span className="over">
              <Btn
                small
                i={Copy}
                label="Copy its data"
                onClick={async () => {
                  const d = await get(`/pages/${x.id}`);
                  await copy(JSON.stringify(d.plain, null, 2), 'Data copied');
                }}
              />
              {x.url?.startsWith('http') && (
                <Btn
                  small
                  i={RefreshCw}
                  label="Read it again"
                  onClick={async () => {
                    const r = await post(`/pages/${x.id}/again`);
                    changed();
                    say(r.changed || 'Nothing has changed');
                  }}
                />
              )}
            </span>
          )}
          <span className="m time nw">{ago(x.at)}</span>
        </span>
      </a>
    ))}
  </div>
);

/** Opens one of the made-up sites, which cost nothing to try. */
const sample = async (url: string) => {
  try {
    const r = await post('/read', { url });
    changed();
    fresh.id = r.id;
    go(`/pages/${r.id}`);
  } catch (e) {
    say(troubleOf(e).title, 'bad');
  }
};
const SHOW: [string, string, string, string][] = [
  ['clay', 'Made of clay', '46 objects in the show', ''],
  ['norrvik', 'Norrvik', '23 open jobs, each with its place', 'https://norrvik.example/careers'],
  ['bright', 'Brightdesk', '3 plans and what’s in them', 'https://brightdesk.example/pricing'],
  ['ostra', 'Pebble table lamp', 'The price and 13 other details', 'https://ostrahome.example/lamps/pebble'],
  ['palma', 'La Palma Kitchen', '31 dishes, each with its price', 'https://lapalmakitchen.example/dinner'],
  ['fern', 'Fernmarket', '18 plants with prices', 'https://fernmarket.example/'],
  ['harbor', 'The Daily Harbor', 'The article, without the clutter', 'https://dailyharbor.example/tools-for-small-teams'],
];
const FIRST: FanCard[] = SHOW.filter((x) => x[3]).map(([k, name, sub, url]) => ({
  id: k,
  name,
  sub,
  img: `/front/s-${k}.webp`,
  open: () => sample(url),
}));
const fanOf = (items: any[]): FanCard[] =>
  items
    .filter((x) => x.type === 'page' && x.level !== 'bad' && (x.image || x.version))
    .slice(0, 7)
    .map((x) => ({
      id: x.id,
      name: x.name,
      sub: x.inside || x.sub,
      img: x.image,
      src: x.image ? undefined : `/api/copies/${x.version}`,
      open: () => go(`/pages/${x.id}`),
    }));

/** The three things most worth a second look, each as one picture. */
const Lately = ({ d }: { d: any }) => {
  const c = d.change,
    a = d.answer,
    j = d.site;
  const x = c?.detail?.[0];
  const price = x?.kind === 'price' && x.after;
  const big = a && bigOf(a.answer);
  if (!c && !a && !j) return null;
  return (
    <div className="arts">
      {c && (
        <A to={`/watching/changes/${c.id}`} className="art photo">
          {c.image && <img className="bg" src={picture(c.image)} alt="" />}
          <span className="tag">{c.seen ? 'Changed' : 'New change'}</span>
          <span>
            <b className={`h ${price ? 'num' : ''}`}>{price || c.title}</b>
            <small>
              {price ? `${c.page}, ${x.way === 'down' ? 'down' : 'up'} from ${x.before}` : c.page}. {ago(c.at)}
            </small>
          </span>
        </A>
      )}
      {a && (
        <A to={`/answers/${a.id}`} className="art">
          <svg viewBox="0 0 330 250" aria-hidden style={{ opacity: 0.9 }}>
            {Array.from({ length: 8 }, (_, i) => {
              const y = 22 + i * 24,
                on = i < Math.min(8, Math.max(1, a.read ?? 4)) && i % 3 !== 1;
              return (
                <g key={i} opacity={on ? 0.8 : 0.2}>
                  <path d={`M150 ${y} C220 ${y},226 106,280 106`} fill="none" stroke="var(--ink)" strokeWidth={1.4} />
                  <circle cx={150} cy={y} r={on ? 4.5 : 3} fill="var(--ink)" />
                </g>
              );
            })}
            <circle cx={296} cy={106} r={18} fill="var(--coral)" />
          </svg>
          <span className="tag">Answer</span>
          <span>
            <b className={`h ${big ? 'num' : ''}`}>{big ? big.n : a.question}</b>
            <small>{big ? a.question : a.answer ? `${a.answer.slice(0, 110)}${a.answer.length > 110 ? '…' : ''}` : ''}</small>
          </span>
        </A>
      )}
      {j && (
        <A to={`/jobs/${j.id}`} className="art dark">
          <span aria-hidden style={{ position: 'absolute', left: '62%', top: '37%', zIndex: 0, width: 0, height: 0 }}>
            {[0, 1].map((r) => (
              <i
                key={r}
                style={{
                  position: 'absolute',
                  width: [140, 236][r],
                  height: [140, 236][r],
                  left: [-70, -118][r],
                  top: [-70, -118][r],
                  borderRadius: '50%',
                  border: '1px dashed #ffffff40',
                }}
              />
            ))}
            {j.images.slice(0, 8).map((u: string, i: number) => {
              const r = i < 3 ? 70 : 118,
                n = i < 3 ? Math.min(3, j.images.length) : Math.max(1, j.images.length - 3),
                t = ((i < 3 ? i : i - 3) / n) * Math.PI * 2 + (i < 3 ? 0.4 : 1);
              return (
                <img
                  key={u}
                  src={picture(u)}
                  alt=""
                  style={{
                    position: 'absolute',
                    width: 50,
                    height: 50,
                    borderRadius: 13,
                    objectFit: 'cover',
                    left: Math.cos(t) * r - 25,
                    top: Math.sin(t) * r - 25,
                  }}
                />
              );
            })}
            <b
              style={{
                position: 'absolute',
                width: 56,
                height: 56,
                left: -28,
                top: -28,
                borderRadius: '50%',
                background: '#a5ddd2',
                color: '#063a40',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 400,
                fontSize: 19,
              }}
            >
              {num(j.ok)}
            </b>
          </span>
          <span className="tag">Whole site</span>
          <span>
            <b className="h">{j.title}</b>
            <small>{many(j.ok, 'page')} read</small>
          </span>
        </A>
      )}
    </div>
  );
};

export const Home = () => {
  const { data: d, problem, reload } = useData('/home', (x) => (x.items.some((i: any) => i.level === 'progress') ? 2000 : false));
  const q = useQuery();
  const [first] = useState(q.get('read') ?? '');
  const me = useMe();
  useEffect(() => {
    if (first) go('/', { replace: true });
  }, []); // eslint-disable-line
  const none = !!d && !d.items.length;
  const fan = d ? (none ? FIRST : fanOf(d.items)) : [];
  const viewer = me.user?.role === 'viewer';
  return (
    <Screen as="bare" title="Home">
      {problem && !d ? (
        <div className="panel pad">
          <Sorry p={problem} retry={reload} />
        </div>
      ) : (
        <>
          {!viewer && (
            <section className={`hero ${none ? 'first' : 'day'}`}>
              {fan.length > 2 && <Fan key={none ? 'first' : 'day'} list={fan} small={!none} />}
              <h1 className={none ? 'xl' : 'lg'}>
                {none ? (
                  <>
                    Paste a link <em>to read your first page</em>
                  </>
                ) : (
                  <>
                    What do you need <em>from the web?</em>
                  </>
                )}
              </h1>
              <AskBox
                key={`${first} ${q.get('do')}`}
                first={first}
                start={MODES.some((m) => m.id === q.get('do')) ? q.get('do')! : 'page'}
                text={q.get('text') ?? ''}
              />
              {none && (
                <p className="only-desk" style={{ position: 'relative', zIndex: 5, marginTop: 20, maxWidth: 420, color: '#d8f1ec' }}>
                  You have {num(d.credits.monthly)} free credits every month. Reading one page takes 1.
                </p>
              )}
            </section>
          )}
          {!d ? (
            <div className="dayrow">
              <div className="panel">
                <Wait tall rows={7} />
              </div>
            </div>
          ) : none ? (
            <>
              <div className="between" style={{ padding: '34px 12px 16px', flexWrap: 'wrap', gap: '4px 20px' }}>
                <h2 className="md onfade">
                  Or open a sample <em>to see what you get</em>
                </h2>
                <p>Samples are free. They’re websites we made up.</p>
              </div>
              <div className="samples">
                {d.samples.map((s: any, i: number) => (
                  <button key={s.url} type="button" className="sample" onClick={() => sample(s.url)}>
                    <div className="pic">
                      <img
                        src={`/front/s-${['bright', 'norrvik', 'palma'][i]}.webp`}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 0' }}
                      />
                    </div>
                    <div className="txt">
                      <b>{s.title}</b>
                      <Icon i={ArrowRight} />
                      <span className="m">{s.about}</span>
                    </div>
                  </button>
                ))}
              </div>
              <div className="panel strip" style={{ marginTop: 12 }}>
                <Icon i={Plug} s={24} />
                <span className="grow">
                  Using an AI assistant, or building your own app? <span className="m">Connect it, and it can read pages for you.</span>
                </span>
                <Btn to="/connect">Connect apps</Btn>
              </div>
              <p className="only-phone" style={{ justifyContent: 'center', textAlign: 'center', padding: '20px 24px 8px' }}>
                You have {num(d.credits.monthly)} free credits every month. Reading one page takes 1.
              </p>
            </>
          ) : (
            <div className="dayrow" style={viewer ? { marginTop: 0 } : undefined}>
              <section className="panel">
                <div className="sechead">
                  <h2 className="title">Recent</h2>
                  <A to="/pages" className="btn small">
                    See all
                  </A>
                </div>
                <Recent items={d.items} />
              </section>
              <Lately d={d.latest} />
            </div>
          )}
        </>
      )}
    </Screen>
  );
};

/* ---------- the front page: what this does, before anyone signs in ---------- */
const RING: [string, string, string, number][] = [
  ['ostra', 'Pebble table lamp', '14 details', 3 / 4],
  ['night', 'When to look up', '9 dates and times', 4 / 3],
  ['fern', 'Fernmarket', '18 plants with prices', 3 / 4],
  ['bright', 'Brightdesk', '3 plans and what’s in them', 1],
  ['clay', 'Made of clay', '46 objects in the show', 3 / 4],
  ['quill', 'Quillkit guide', '5 steps', 4 / 3],
  ['palma', 'La Palma Kitchen', '31 dishes, each with a price', 3 / 4],
  ['sideb', 'Side B Sundays', '12 dates and ticket prices', 1],
  ['harbor', 'The Daily Harbor', 'The article, without the clutter', 3 / 4],
  ['tally', 'Tallyroom', 'One price, no plans', 4 / 3],
  ['arco', 'Casa Arco', 'Rent, rooms and rules', 3 / 4],
  ['norrvik', 'Norrvik', '23 open jobs', 1],
  ['petal', 'Petal & Stem', 'This week’s 8 bunches', 3 / 4],
  ['sky', 'Harbor weather', 'The next 5 days', 1],
  ['library', 'City Library', 'Opening hours for 5 branches', 1],
  ['gelato', 'Berry sorbet', '6 ingredients, 4 steps', 1],
];
const LIST = RING.map(([id, name, gives, shape]) => ({ id, name, gives, shape, img: `/front/s-${id}.webp` }));
const OUT: Record<string, { name: string; facts: [string, string][] }> = {
  ostra: {
    name: 'A lamp',
    facts: [
      ['Price', '$148'],
      ['Before', '$185'],
      ['In stock', '34 left'],
      ['Arrives in', '3 to 5 days'],
      ['Rating', '4.8 of 5'],
      ['Made of', 'Painted steel'],
    ],
  },
  norrvik: {
    name: 'Jobs',
    facts: [
      ['Open now', '23 jobs'],
      ['Product designer', 'Oslo or remote'],
      ['Data analyst', 'Bergen'],
      ['Workshop lead', 'Oslo'],
      ['Remote', '6 jobs'],
      ['Newest', 'Yesterday'],
    ],
  },
  palma: {
    name: 'A menu',
    facts: [
      ['Dishes', '31'],
      ['Grilled peppers', '$9'],
      ['Clams in garlic', '$16'],
      ['Potato omelette', '$11'],
      ['No meat', '14 dishes'],
      ['Open', 'Tue to Sun'],
    ],
  },
  arco: {
    name: 'A home',
    facts: [
      ['Rent', '$1,950'],
      ['Bedrooms', '3'],
      ['Bathrooms', '2'],
      ['Outside', 'Courtyard'],
      ['Pets', 'Cats only'],
      ['Free from', 'February 1'],
    ],
  },
};
const PAID: Point[] = [
  { day: 0, when: 'Nov 1', amount: 185, note: 'first look' },
  { day: 19, when: 'Nov 20', amount: 172, note: '$13 less' },
  { day: 33, when: 'Dec 4', amount: 165, note: '$7 less' },
  { day: 39, when: 'Dec 10', amount: 179, note: '$14 more' },
  { day: 53, when: 'Dec 24', amount: 148, note: '$31 less' },
];
const ASKED: From[] = [
  { id: '1', name: 'Brightdesk plans', host: 'brightdesk.example', used: true },
  { id: '2', name: 'Quillkit guide', host: 'quillkit.example', used: false },
  { id: '3', name: 'Tallyroom prices', host: 'tallyroom.example', used: true },
  { id: '4', name: 'Nine tools for small teams', host: 'dailyharbor.example', used: true },
  { id: '5', name: 'Brightdesk help', host: 'brightdesk.example', used: false },
  { id: '6', name: 'Fieldnest plans', host: 'fieldnest.example', used: true },
  { id: '7', name: 'Fieldnest news', host: 'fieldnest.example', used: false },
  { id: '8', name: 'Tallyroom help', host: 'tallyroom.example', used: false },
];
const TRIES: [string, string][] = [
  ['Plans and prices', 'https://brightdesk.example/pricing'],
  ['Open jobs', 'https://norrvik.example/careers'],
  ['A dinner menu', 'https://lapalmakitchen.example/dinner'],
  ['A lamp', 'https://ostrahome.example/lamps/pebble'],
];
/** One link, no sign-in, nothing kept. */
export const Try = () => {
  const me = useMe();
  const [v, set] = useState('');
  const [d, put] = useState<any>(null);
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  const [tab, view] = useState('data');
  const [pick, setPick] = useState(0);
  const [out, setOut] = useState('ostra');
  const got = useRef<HTMLDivElement>(null);
  useTitle('Start');
  const run = async (u: string) => {
    set(u);
    wait(true);
    fail(null);
    put(null);
    setTimeout(() => got.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 60);
    try {
      put(await post('/try', { url: u }));
    } catch (e) {
      fail(troubleOf(e));
    } finally {
      wait(false);
    }
  };
  const ask = (id: string) => (
    <form
      className="askline"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) void run(v.trim());
      }}
    >
      <input
        id={id}
        value={v}
        onChange={(e) => set(e.target.value)}
        placeholder="Paste any web address"
        aria-label="Paste any web address"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      <Btn kind="main" type="submit" after={ArrowRight} busy={busy}>
        Read page
      </Btn>
    </form>
  );
  const chips = (
    <div className="row wrap" style={{ gap: 6 }}>
      {TRIES.map(([n, u]) => (
        <button key={u} type="button" className="chip" onClick={() => void run(u)}>
          {n}
        </button>
      ))}
    </div>
  );
  return (
    <div className="gatepage front">
      <header className="frontbar">
        <span className="brand">
          <Mark />
          <span className="cut">{me.app}</span>
        </span>
        {me.user ? <Btn to="/">Open the app</Btn> : <Btn to="/sign-in">Sign in</Btn>}
      </header>
      <main>
        <Ring list={LIST} pick={pick} onPick={setPick}>
          <div className="ringmid">
            <h1 className="xl">
              Paste a link.
              <br />
              <em>See what’s inside.</em>
            </h1>
            {ask('top')}
          </div>
          <div className="corner l">
            No sign-up
            <span>Nothing is kept</span>
          </div>
          <div className="corner r" aria-live="off">
            {LIST[pick].name}
            <span>{LIST[pick].gives}</span>
          </div>
        </Ring>
        <div ref={got} style={{ scrollMarginTop: 12 }}>
          {bad ? (
            <section className="panel pad">
              <Sorry p={bad}>
                {bad.title.includes('Sign in') && (
                  <Btn kind="main" to="/sign-in">
                    Sign in
                  </Btn>
                )}
              </Sorry>
            </section>
          ) : busy ? (
            <section className="panel pad">
              <p className="title" style={{ marginBottom: 12 }}>
                Reading the page…
              </p>
              <Wait tall />
            </section>
          ) : d ? (
            <section className="panel pad pane" style={{ minHeight: 0 }}>
              <div className="row" style={{ gap: 16, marginBottom: 20 }}>
                <Fav host={d.host} icon={d.icon} s={52} />
                <div className="grow">
                  <h2 className="md">{d.title}</h2>
                  <div className="m cut">{d.host}</div>
                </div>
              </div>
              <Tabs
                list={[
                  { id: 'data', name: 'Data' },
                  { id: 'text', name: 'Text' },
                ]}
                on={tab}
                set={view}
                right={d.inside}
              />
              {tab === 'text' ? (
                <div style={{ maxWidth: 760, paddingTop: 12 }}>
                  <Reading text={d.text} />
                </div>
              ) : d.records && !d.details.length ? (
                <>
                  <Rows r={d.records} />
                  {d.count > d.records.rows.length && (
                    <p className="m s" style={{ padding: '14px 0' }}>
                      Showing the first {d.records.rows.length} of {d.count}.
                    </p>
                  )}
                </>
              ) : (
                <Details d={d.details} />
              )}
              <div className="foot between wraps">
                <span className="m">Nothing here is kept. Open the app to save pages and watch them.</span>
                <Btn to={me.user ? `/?read=${encodeURIComponent(d.url)}` : '/sign-in'}>{me.user ? 'Keep this page' : 'Sign in'}</Btn>
              </div>
            </section>
          ) : (
            <section className="panel pad between wraps" style={{ paddingTop: 26, paddingBottom: 26 }}>
              <p>
                No link at hand? <span className="m">Try one of these samples we made up.</span>
              </p>
              {chips}
            </section>
          )}
        </div>
        <section className="panel frontsec">
          <Head
            most="xl"
            title="A page goes in."
            soft="The useful part comes out."
            acts={
              <Seg label="What kind of page" list={Object.entries(OUT).map(([id, x]) => ({ id, name: x.name }))} on={out} set={setOut} />
            }
          />
          <InOut key={out} img={`/front/s-${out}.webp`} name={OUT[out].name} facts={OUT[out].facts} />
        </section>
        <section className="watchbox">
          <img src="/front/s-ostra.webp" alt="" />
          <div className="in">
            <h2 className="xl">
              Know the day
              <br />
              <em>it changes.</em>
            </h2>
            <p className="lead" style={{ marginTop: 22, maxWidth: 400 }}>
              Pick a price, a job list or a sentence. We look every day and tell you when it moves.
            </p>
          </div>
          <Dial
            list={PAID}
            days={59}
            start={new Date(new Date().getFullYear() - (new Date().getMonth() > 9 ? 0 : 1), 10, 1).getTime()}
            img="/front/s-ostra.webp"
          />
        </section>
        <section className="panel frontsec">
          <Head most="xl" title="Ask once." soft="We read all of it." />
          <p className="lead m" style={{ marginTop: 20 }}>
            “Which help desk tool is cheapest for ten people?”
          </p>
          <Many list={ASKED} on="1" count={8} play>
            <div className="said">
              <div className="top">
                <span className="tag">From 4 pages</span>
              </div>
              <div>
                <p className="n">
                  $29
                  <small style={{ fontSize: '.26em', letterSpacing: '-.035em', marginLeft: '.42em' }}>a month</small>
                </p>
                <p>Brightdesk, on its Team plan. Tallyroom is next at $30.</p>
              </div>
            </div>
          </Many>
        </section>
        <section className="panel endbox">
          <World />
          <div>
            <h2 className="xl" style={{ marginBottom: 30 }}>
              Start with
              <br />
              <em>one link.</em>
            </h2>
            {ask('end')}
          </div>
        </section>
      </main>
      <footer className="frontfoot">
        <span>{me.app}</span>
        <span>The websites and prices on this page are made up.</span>
      </footer>
    </div>
  );
};

/** Everything saved, by any word in it. */
export const FindAll = () => {
  usePath();
  const q = useQuery().get('q') ?? '';
  const [v, set] = useState(q);
  const { data: d } = useData(q ? `/find?q=${encodeURIComponent(q)}&n=20` : null);
  useEffect(() => {
    const t = setTimeout(() => v !== q && setQuery({ q: v || null }), 250);
    return () => clearTimeout(t);
  }, [v]); // eslint-disable-line
  const by = new Map<string, any[]>();
  for (const p of d?.passages ?? []) by.set(p.page_id, [...(by.get(p.page_id) ?? []), p]);
  const n = d ? d.pages.length + d.others.length + by.size : 0;
  return (
    <Screen title="Search everything" soft="you’ve saved" label="Search everything">
      <div style={{ maxWidth: 960 }}>
        <div className="find" style={{ marginBottom: 30 }}>
          <Icon i={Search} />
          <input
            className="input"
            style={{ height: 58, fontSize: 19 }}
            value={v}
            onChange={(e) => set(e.target.value)}
            placeholder="Any word in anything you’ve saved"
            aria-label="Search everything"
            autoFocus
          />
        </div>
        {!q ? (
          <Empty i={Search} title="Search everything you’ve read">
            Pages, files, answers, collections and what you’re watching, by any word inside them.
          </Empty>
        ) : !d ? (
          <Wait tall />
        ) : !n ? (
          <Empty
            i={Search}
            title={`Nothing you’ve saved mentions “${q}”`}
            action={
              <>
                <Btn
                  kind="main"
                  onClick={async () => {
                    const s = sideNow();
                    const r = await post('/search', { query: q, source: s?.search ? 'web' : 'wikipedia' });
                    changed();
                    go(`/searches/${r.id}`);
                  }}
                >
                  Search the web for it
                </Btn>
              </>
            }
          >
            Check the spelling, or try fewer words.
          </Empty>
        ) : (
          <div className="stack wide">
            {!!d.pages.length && (
              <section>
                <h2 className="sec" style={{ marginBottom: 8 }}>
                  Pages
                </h2>
                <div className="table">
                  {d.pages.map((p: any) => (
                    <A key={p.id} to={`/pages/${p.id}`} className="tr">
                      <span className="name">
                        <Thumb image={p.image} host={p.host} icon={p.icon} />
                        <div>
                          <div className="b cut">{p.title}</div>
                          <div className="m cut">
                            {p.url?.startsWith('file:') ? 'Your file' : p.host}, {p.inside}
                          </div>
                        </div>
                      </span>
                    </A>
                  ))}
                </div>
              </section>
            )}
            {!!by.size && (
              <section>
                <h2 className="sec" style={{ marginBottom: 8 }}>
                  Inside pages
                </h2>
                <div className="stack tight">
                  {[...by].map(([id, l]) => (
                    <A key={id} to={`/pages/${id}?tab=text`} className="card pad">
                      <div className="row" style={{ marginBottom: 8 }}>
                        <Fav host={l[0].host} icon={l[0].icon} s={28} />
                        <b className="b cut">{l[0].title}</b>
                      </div>
                      {l.slice(0, 2).map((p: any, i: number) => (
                        <p key={i} style={{ marginTop: i ? 8 : 0 }}>
                          <Bit t={p.bit} />
                        </p>
                      ))}
                    </A>
                  ))}
                </div>
              </section>
            )}
            {!!d.others.length && (
              <section>
                <h2 className="sec" style={{ marginBottom: 8 }}>
                  Everything else
                </h2>
                <div className="table">
                  {d.others.map((o: any) => (
                    <A key={o.id} to={typeOf(o.type).to(o.id)} className="tr">
                      <span className="name">
                        {o.color ? (
                          <span className="tile" style={{ width: 52, height: 52, borderRadius: 14 }}>
                            <span className="sq" style={{ background: o.color }} />
                          </span>
                        ) : (
                          <Tile i={typeOf(o.type).i} s={52} />
                        )}
                        <div>
                          <div className="b cut">{o.title}</div>
                          <div className="m">{typeOf(o.type).name}</div>
                        </div>
                      </span>
                    </A>
                  ))}
                </div>
              </section>
            )}
            <p className="m s">{many(n, 'match', 'matches')}</p>
          </div>
        )}
      </div>
    </Screen>
  );
};

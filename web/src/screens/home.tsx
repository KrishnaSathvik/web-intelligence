import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  FileText,
  Globe,
  Layers,
  MessageCircle,
  Plug,
  RefreshCw,
  Copy,
  Search,
  Upload,
  Link2,
  Files,
  Palette,
} from 'lucide-react';
import {
  ago,
  changed,
  get,
  go,
  looksLikeLink,
  many,
  num,
  post,
  setQuery,
  troubleOf,
  useData,
  usePath,
  useQuery,
  type Problem,
} from '../lib.ts';
import { A, Bar, Bit, Btn, Card, copy, Dot, Empty, Fav, Icon, Reading, say, Seg, Sorry, Tabs, Tile, useMe, Wait, Wrong } from '../ui.tsx';
import { Mark, Screen, sideNow, typeOf, type Side } from '../shell.tsx';
import { Frame } from '../frame.tsx';
import { Details, Rows } from './page.tsx';

/** The soft dots on the teal block. */
const Dots = () => {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const e = c.current;
    const x = e?.getContext?.('2d');
    if (!e || !x) return;
    const draw = () => {
      const w = e.clientWidth,
        h = e.clientHeight,
        k = Math.min(3, devicePixelRatio || 1);
      e.width = w * k;
      e.height = h * k;
      x.scale(k, k);
      x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--dot');
      for (let j = 0; j < h / 9; j++)
        for (let i = 0; i < w / 9; i++) {
          const px = i * 9 + 4.5,
            py = j * 9 + 4.5;
          const a = Math.hypot(px - w, (py - h * 0.1) * 1.2);
          const v = 0.5 + 0.5 * Math.sin(a / 30 + 1.2);
          const r = 2.9 * v ** 1.6 * Math.max(0, 1 - a / 430);
          if (r > 0.3) {
            x.beginPath();
            x.arc(px, py, r, 0, 7);
            x.fill();
          }
        }
    };
    draw();
    const o = new ResizeObserver(draw);
    o.observe(e);
    const m = matchMedia('(prefers-color-scheme: dark)');
    m.addEventListener('change', draw);
    window.addEventListener('theme', draw);
    return () => {
      o.disconnect();
      m.removeEventListener('change', draw);
      window.removeEventListener('theme', draw);
    };
  }, []);
  return <canvas ref={c} aria-hidden />;
};

const MODES = [
  { id: 'page', name: 'One page', i: FileText, hint: 'Paste any web address', do: 'Read page', icon: Globe, cost: '1 credit' },
  {
    id: 'site',
    name: 'Whole site',
    i: Layers,
    hint: 'Paste a site’s address, like example.com',
    do: 'See its pages',
    icon: Layers,
    cost: '1 credit',
  },
  { id: 'search', name: 'Search the web', i: Search, hint: 'What are you looking for?', do: 'Search', icon: Search, cost: '1 credit' },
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
        go(`/answers/${r.id}`);
      } else if (mode === 'brand') {
        const r = await post('/brands', { url: t }, stop.current.signal);
        changed();
        go(`/brands/${r.id}`);
      } else {
        const r = await post('/read', { url: t }, stop.current.signal);
        changed();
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
        <Icon i={m.icon} s={19} />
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
export const COLS = 'minmax(0, 2.35fr) minmax(0, 1fr) minmax(0, 1.55fr) 120px';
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
          {x.type === 'page' ? (
            <Fav host={x.host} icon={x.icon} />
          ) : (
            <Tile i={x.type === 'site' ? Layers : x.type === 'search' ? Search : MessageCircle} />
          )}
          <div>
            <div className="b cut">{x.name}</div>
            <div className="m cut">{x.sub}</div>
          </div>
        </span>
        <span className="under cut">{x.inside}</span>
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

export const Home = () => {
  const { data: d, problem, reload } = useData('/home', (x) => (x.items.some((i: any) => i.level === 'progress') ? 2000 : false));
  const q = useQuery();
  const [first] = useState(q.get('read') ?? '');
  const me = useMe();
  useEffect(() => {
    if (first) go('/', { replace: true });
  }, []); // eslint-disable-line
  const none = d && !d.items.length;
  return (
    <Screen title="Home">
      {problem && !d ? (
        <Sorry p={problem} retry={reload} />
      ) : (
        <div className="wrap">
          {me.user?.role !== 'viewer' && (
            <div className="hero">
              <Dots />
              <h1>{none ? 'Paste a link to read your first page' : 'What do you need from the web?'}</h1>
              <AskBox
                key={`${first} ${q.get('do')}`}
                first={first}
                start={MODES.some((m) => m.id === q.get('do')) ? q.get('do')! : 'page'}
                text={q.get('text') ?? ''}
              />
            </div>
          )}
          {!d ? (
            <Wait tall rows={7} />
          ) : none ? (
            <>
              <h2 className="sec">Or open a sample to see what you get</h2>
              <p className="m" style={{ marginBottom: 18 }}>
                Samples are free. They’re websites we made up.
              </p>
              <div className="samples">
                {d.samples.map((s: any) => (
                  <button
                    key={s.url}
                    type="button"
                    className="sample"
                    onClick={async () => {
                      try {
                        const r = await post('/read', { url: s.url });
                        changed();
                        go(`/pages/${r.id}`);
                      } catch (e) {
                        say(troubleOf(e).title, 'bad');
                      }
                    }}
                  >
                    <div className="pic">
                      <Frame src={`/api/preview?u=${encodeURIComponent(s.url)}`} base={760} title={s.title} />
                    </div>
                    <div className="txt">
                      <b>{s.title}</b>
                      <Icon i={ArrowRight} c="m" />
                      <span className="m">{s.about}</span>
                    </div>
                  </button>
                ))}
              </div>
              <Card className="strip" pad={false} style={{ margin: '28px 0 26px' }}>
                <Icon i={Plug} s={20} c="m" />
                <span className="grow">
                  <b className="b">Using an AI assistant, or building your own app?</b>{' '}
                  <span className="m">Connect it, and it can read pages for you.</span>
                </span>
                <Btn kind="line" to="/connect">
                  Connect apps
                </Btn>
              </Card>
              <p className="m" style={{ textAlign: 'center' }}>
                You have {num(d.credits.monthly)} free credits every month. Reading one page takes 1.
              </p>
            </>
          ) : (
            <>
              <div className="sechead">
                <h2 className="sec">Recent</h2>
                <A to="/pages" className="m">
                  See all
                </A>
              </div>
              <Recent items={d.items} />
            </>
          )}
        </div>
      )}
    </Screen>
  );
};

/** One link, no sign-in, nothing kept. */
export const Try = () => {
  const me = useMe();
  const [v, set] = useState('');
  const [d, put] = useState<any>(null);
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  const [tab, view] = useState('data');
  const run = async (u: string) => {
    set(u);
    wait(true);
    fail(null);
    put(null);
    try {
      put(await post('/try', { url: u }));
    } catch (e) {
      fail(troubleOf(e));
    } finally {
      wait(false);
    }
  };
  return (
    <div className="gatepage" style={{ minHeight: '100%', background: 'var(--bg)' }}>
      <header className="head" style={{ height: 56 }}>
        <div className="crumb">
          <Mark />
          <b className="here" style={{ fontWeight: 600, fontSize: 15 }}>
            {me.app}
          </b>
        </div>
        <div className="acts">{me.user ? <Btn to="/">Open the app</Btn> : <Btn to="/sign-in">Sign in</Btn>}</div>
      </header>
      <main className="wrap mid">
        <div className="hero" style={{ marginTop: 8 }}>
          <Dots />
          <h1>Paste a link and see what’s on the page</h1>
          <div className="askbox">
            <form
              style={{ border: 0 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (v.trim()) void run(v.trim());
              }}
            >
              <Icon i={Globe} s={19} />
              <input
                value={v}
                onChange={(e) => set(e.target.value)}
                placeholder="Paste any web address"
                aria-label="Paste any web address"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              <span className="brk only-phone" />
              <Btn kind="main" type="submit" after={ArrowRight} busy={busy}>
                Read page
              </Btn>
            </form>
          </div>
        </div>
        {bad ? (
          <Sorry p={bad}>
            {bad.title.includes('Sign in') && (
              <Btn kind="main" to="/sign-in">
                Sign in
              </Btn>
            )}
          </Sorry>
        ) : busy ? (
          <Wait tall />
        ) : d ? (
          <Card pad={false} className="pane">
            <div className="row" style={{ padding: '16px 18px 0' }}>
              <Fav host={d.host} icon={d.icon} />
              <div className="grow">
                <div className="b cut">{d.title}</div>
                <div className="m s cut">{d.host}</div>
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
              <div className="blk">
                <Reading text={d.text} />
              </div>
            ) : d.records && !d.details.length ? (
              <>
                <Rows r={d.records} />
                {d.count > d.records.rows.length && (
                  <p className="m s" style={{ padding: '12px 18px' }}>
                    Showing the first {d.records.rows.length} of {d.count}.
                  </p>
                )}
              </>
            ) : (
              <Details d={d.details} />
            )}
            <div className="foot between">
              <span className="m">Nothing here is kept. Open the app to save pages and watch them.</span>
              <Btn kind="line" to={me.user ? `/?read=${encodeURIComponent(d.url)}` : '/sign-in'}>
                {me.user ? 'Keep this page' : 'Sign in'}
              </Btn>
            </div>
          </Card>
        ) : (
          <div style={{ textAlign: 'center' }}>
            <p className="m" style={{ marginBottom: 14 }}>
              No sign-up. Nothing is kept.
            </p>
            <div className="row wrap" style={{ justifyContent: 'center' }}>
              {[
                ['Plans and prices', 'https://brightdesk.example/pricing'],
                ['Open jobs', 'https://norrvik.example/careers'],
                ['A dinner menu', 'https://lapalmakitchen.example/dinner'],
                ['A lamp', 'https://ostrahome.example/lamps/pebble'],
              ].map(([n, u]) => (
                <button key={u} type="button" className="chip" onClick={() => void run(u)}>
                  {n}
                </button>
              ))}
            </div>
            <p className="m s" style={{ marginTop: 14 }}>
              These are samples we made up.
            </p>
          </div>
        )}
      </main>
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
    <Screen title="Search everything" label="Search everything">
      <div className="wrap mid">
        <div className="row" style={{ position: 'relative', marginBottom: 24 }}>
          <span style={{ position: 'absolute', left: 14 }}>
            <Icon i={Search} c="m" />
          </span>
          <input
            className="input"
            style={{ height: 46, paddingLeft: 40, fontSize: 16 }}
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
                        <Fav host={p.host} icon={p.icon} />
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
                        <Fav host={l[0].host} icon={l[0].icon} s={20} />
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
                        {o.color ? <span className="sq" style={{ background: o.color, margin: '0 7px' }} /> : <Tile i={typeOf(o.type).i} />}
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
void Link2;
void Files;
void Palette;
void Wrong;

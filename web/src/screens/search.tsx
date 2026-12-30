import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ExternalLink,
  FlaskConical,
  FolderPlus,
  Globe,
  MessageCircle,
  Newspaper,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { ago, api, changed, fresh, go, many, post, troubleOf, useData, useQuery, setQuery, type Problem, mid } from '../lib.ts';
import { A, Btn, Card, Empty, Fav, Field, Halo, Icon, Pick, say, Seg, Sorry, Tick, Tile, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen, sideNow } from '../shell.tsx';
import { AskForm } from './answers.tsx';
import { Collect } from './page.tsx';

export const SOURCES = [
  { id: 'web', name: 'The whole web', i: Globe },
  { id: 'wikipedia', name: 'Wikipedia', i: BookOpen },
  { id: 'papers', name: 'Research papers', i: FlaskConical },
  { id: 'tech', name: 'Tech news', i: Newspaper },
];
const split = (s: string) =>
  s
    .split(/[\s,]+/)
    .map((x) =>
      x
        .trim()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, ''),
    )
    .filter(Boolean);
const Form = ({ start, first, text = '' }: { start?: any; first?: boolean; text?: string }) => {
  const [q, set] = useState(start?.query ?? text);
  const f = start?.filters ?? {};
  const { data: s } = useData('/sources');
  const [src, from] = useState<string>(f.source ?? '');
  const source = src || (s?.web ? 'web' : 'wikipedia');
  // Only what the chosen place really looks at. Wikipedia has no dates, countries or sites to choose from.
  const can = { when: source !== 'wikipedia', country: source === 'web' && !!s?.country, sites: source !== 'wikipedia' };
  const any = can.when || can.country || can.sites;
  const [more, open] = useState(!!(f.when || f.only?.length || f.never?.length));
  const [when, setWhen] = useState(f.when ?? '');
  const [only, setOnly] = useState((f.only ?? []).join(', '));
  const [never, setNever] = useState((f.never ?? []).join(', '));
  const [country, setCountry] = useState(f.country ?? '');
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  useEffect(() => {
    if (start) set(start.query);
  }, [start?.id]); // eslint-disable-line
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!q.trim()) return fail({ reason: '', title: 'Type what you’re looking for', body: '' });
        wait(true);
        fail(null);
        try {
          const r = await post('/search', {
            query: q,
            source,
            when: can.when ? when : '',
            country: can.country ? country : '',
            only: can.sites ? split(only) : [],
            never: can.sites ? split(never) : [],
          });
          changed();
          go(`/searches/${r.id}`);
        } catch (x) {
          fail(troubleOf(x));
        } finally {
          wait(false);
        }
      }}
    >
      <div className="row find">
        <Icon i={Search} />
        <input
          className="input grow"
          style={{ height: 58, fontSize: 19 }}
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder="What are you looking for?"
          aria-label="What are you looking for?"
          autoFocus={first}
        />
        <Btn kind="main" type="submit" after={ArrowRight} busy={busy}>
          Search
        </Btn>
      </div>
      <div className="between" style={{ marginTop: 10, flexWrap: 'wrap' }}>
        <Seg
          label="Where to look"
          list={SOURCES}
          on={source}
          set={(x) => {
            from(x);
            fail(null);
          }}
        />
        {any && (
          <Btn small i={SlidersHorizontal} onClick={() => open(!more)}>
            Narrow it down
          </Btn>
        )}
      </div>
      {source === 'web' && s && !s.web && (
        <p className="m s" style={{ marginTop: 8 }}>
          Searching the whole web needs a search service you connect.{' '}
          <A to="/settings/services" className="link">
            Connect one
          </A>
        </p>
      )}
      {more && any && (
        <Card style={{ marginTop: 14 }}>
          <div className="cols half">
            {can.when && (
              <Field label="How recent">
                {(id) => (
                  <Pick
                    id={id}
                    value={when}
                    set={setWhen}
                    list={[
                      { id: '', name: 'Any time' },
                      { id: 'day', name: 'Last day' },
                      { id: 'week', name: 'Last week' },
                      { id: 'month', name: 'Last month' },
                      { id: 'year', name: 'Last year' },
                    ]}
                  />
                )}
              </Field>
            )}
            {can.country && (
              <Field label="Country">
                {(id) => (
                  <Pick
                    id={id}
                    value={country}
                    set={setCountry}
                    list={[
                      { id: '', name: 'Anywhere' },
                      ...[
                        ['US', 'United States'],
                        ['GB', 'United Kingdom'],
                        ['CA', 'Canada'],
                        ['IN', 'India'],
                        ['AU', 'Australia'],
                        ['DE', 'Germany'],
                        ['FR', 'France'],
                        ['ES', 'Spain'],
                        ['BR', 'Brazil'],
                        ['JP', 'Japan'],
                      ].map(([id2, name]) => ({ id: id2, name })),
                    ]}
                  />
                )}
              </Field>
            )}
            {can.sites && (
              <>
                <Field label="Only these sites">
                  {(id) => (
                    <input
                      id={id}
                      className="input"
                      value={only}
                      onChange={(e) => setOnly(e.target.value)}
                      placeholder="example.com, example.org"
                    />
                  )}
                </Field>
                <Field label="Never these sites">
                  {(id) => <input id={id} className="input" value={never} onChange={(e) => setNever(e.target.value)} />}
                </Field>
              </>
            )}
          </div>
        </Card>
      )}
      <div style={{ marginTop: bad ? 10 : 0 }}>
        <Wrong p={bad} />
      </div>
    </form>
  );
};
/** One place to ask or look something up, with everything from before under it. */
export const SearchHome = () => {
  const q = useQuery();
  const kind = q.get('for') === 'pages' ? 'pages' : 'answer';
  const { data: s, problem, reload } = useData<any[]>('/searches');
  const { data: a } = useData<any[]>('/answers', (l) => (l.some((x) => x.state === 'running') ? 1500 : false));
  const me = useMe();
  const all =
    s && a
      ? [
          ...a.map((x) => ({
            key: x.id,
            to: `/answers/${x.id}`,
            i: MessageCircle,
            name: x.question,
            at: x.at,
            sub:
              x.state === 'running'
                ? 'Working on it…'
                : x.state === 'failed'
                  ? 'Didn’t finish'
                  : x.state === 'stopped'
                    ? 'You stopped it'
                    : x.answer || (x.kind === 'nothing' ? 'Nothing found' : `The closest parts of ${many(x.read, 'page')}`),
          })),
          ...s.map((x) => ({
            key: x.id,
            to: `/searches/${x.id}`,
            i: Globe,
            name: x.query,
            at: x.at,
            sub: `${many(x.n, 'result')} from ${SOURCES.find((y) => y.id === (x.filters.source ?? 'web'))?.name.toLowerCase() ?? 'the web'}`,
          })),
        ].sort((x, y) => y.at - x.at)
      : null;
  return (
    <Screen title="What do you want" soft="to know?" label="Search" most="xl">
      <div>
        {me.user?.role !== 'viewer' && (
          <div style={{ marginBottom: 48 }}>
            <div style={{ marginBottom: 14 }}>
              <Seg
                label="What you want back"
                list={[
                  { id: 'answer', name: 'A written answer', i: MessageCircle },
                  { id: 'pages', name: 'A list of pages', i: Globe },
                ]}
                on={kind}
                set={(x) => setQuery({ for: x === 'pages' ? 'pages' : null })}
              />
            </div>
            {kind === 'pages' ? (
              <Form first text={q.get('q') ?? ''} />
            ) : (
              <AskForm key={q.get('q')} q={q.get('q') ?? ''} source={q.get('source') ?? ''} />
            )}
          </div>
        )}
        {problem ? (
          <Sorry p={problem} retry={reload} />
        ) : !all ? (
          <Wait tall />
        ) : !all.length ? (
          <div className="card pad row wrap" style={{ gap: 28 }}>
            <Halo i={MessageCircle} />
            <div style={{ flex: '1 1 300px' }}>
              <h2 className="title">Ask once. We read all of it.</h2>
              <p className="m" style={{ marginTop: 10, maxWidth: 440 }}>
                We find pages, read them, and show you which page each part of the answer came from.
              </p>
            </div>
          </div>
        ) : (
          <>
            <h2 className="title" style={{ marginBottom: 10 }}>
              Earlier
            </h2>
            <div className="table">
              {all.map((x) => (
                <A key={x.key} to={x.to} className="tr">
                  <span className="name">
                    <Tile i={x.i} s={52} />
                    <div>
                      <div className="b cut">{x.name}</div>
                      <div className="m cut">{x.sub}</div>
                    </div>
                  </span>
                  <span className="m end time nw">{ago(x.at)}</span>
                </A>
              ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  );
};

export const Results = ({ id }: { id: string }) => {
  const { data: d, problem } = useData(`/searches/${id}`);
  const [sel, pick] = useState<Set<number>>(new Set());
  const [col, setCol] = useState<string[] | null>(null);
  const [busy, wait] = useState(false);
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  useEffect(() => pick(new Set()), [id]);
  if (problem)
    return (
      <Screen path={[['Search', '/search']]} title="Not here">
        <Sorry p={problem} />
      </Screen>
    );
  const one = async (h: any) => {
    if (h.page) return go(`/pages/${h.page}`);
    try {
      const g = await post('/read', { url: h.url });
      changed();
      go(`/pages/${g.id}`);
    } catch (e: any) {
      if (e.problem?.page) {
        changed();
        go(`/pages/${e.problem.page}`);
      } else throw e;
    }
  };
  const readAll = async (then: 'read' | 'collect') => {
    const urls = [...sel].map((i) => d.results[i].url);
    if (then === 'read') {
      const r = await post('/bulk', { urls, title: d.query });
      changed();
      go(`/jobs/${r.id}`);
    } else {
      wait(true);
      const ids: string[] = [];
      let no = 0;
      for (const u of urls) {
        try {
          ids.push((await post('/read', { url: u })).id);
        } catch {
          no++;
        }
      }
      wait(false);
      changed();
      if (no) say(`${many(no, 'page')} couldn’t be read`, 'bad');
      if (ids.length) setCol(ids);
    }
  };
  return (
    <Screen
      path={[['Search', '/search']]}
      title={d?.query ?? 'Opening…'}
      acts={
        d &&
        edit && (
          <>
            <Btn
              i={Trash2}
              label="Delete this search"
              onClick={async () => {
                await api('DELETE', `/searches/${id}`);
                changed();
                go('/search');
              }}
            />
            <Btn
              kind={sel.size ? 'plain' : 'main'}
              i={MessageCircle}
              onClick={async () => {
                try {
                  const r = await post('/answers', { question: d.query, mode: 'quick', source: d.filters.source ?? 'web' });
                  changed();
                  fresh.id = r.id;
                  go(`/answers/${r.id}`);
                } catch (e) {
                  say(troubleOf(e).title, 'bad');
                }
              }}
            >
              Answer it for me
            </Btn>
          </>
        )
      }
    >
      <div style={{ maxWidth: 1040 }}>
        {!d ? (
          <Wait tall />
        ) : (
          <>
            {edit && <Form start={d} />}
            <div style={{ height: 22 }} />
            {!d.results.length ? (
              <Empty
                i={Search}
                title="Nothing found"
                action={
                  edit && (
                    <>
                      {(d.filters.source ?? 'web') !== 'web' && (
                        <Btn kind="line" to={sideNow()?.search ? '/search?for=pages' : '/settings/services'}>
                          {sideNow()?.search ? 'Search the whole web' : 'Connect a web search'}
                        </Btn>
                      )}
                    </>
                  )
                }
              >
                {d.filters.when || d.filters.only?.length || d.filters.never?.length
                  ? 'Try taking off a filter, or use fewer words.'
                  : 'Try fewer words, or look somewhere else.'}
              </Empty>
            ) : (
              <>
                <p className="m s" style={{ marginBottom: 4 }}>
                  {many(d.results.length, 'result')} from {d.provider}, {mid(ago(d.at))}
                </p>
                <div>
                  {d.results.map((h: any, i: number) => (
                    <article
                      key={i}
                      className="row"
                      style={{ alignItems: 'flex-start', gap: 16, padding: '22px 0', borderTop: '1px solid var(--line)' }}
                    >
                      {edit && (
                        <span style={{ paddingTop: 2 }}>
                          <Tick
                            label={`Select ${h.title}`}
                            on={sel.has(i)}
                            set={(v) =>
                              pick((s) => {
                                const n = new Set(s);
                                if (v) n.add(i);
                                else n.delete(i);
                                return n;
                              })
                            }
                          />
                        </span>
                      )}
                      <div className="grow">
                        <div className="row s m" style={{ gap: 9, marginBottom: 8 }}>
                          <Fav host={h.host} s={24} />
                          <span className="cut">{h.host}</span>
                          {h.date && (
                            <span className="nw">{h.date.length >= 10 ? ago(+new Date(`${h.date.slice(0, 10)}T12:00:00`)) : h.date}</span>
                          )}
                          {h.also?.length > 0 && <span className="nw">Found {h.also.length + 1} times</span>}
                        </div>
                        <h3 style={{ fontSize: 22, lineHeight: 1.2, letterSpacing: '-.035em' }}>
                          <button type="button" onClick={() => void one(h).catch((e) => say(troubleOf(e).title, 'bad'))}>
                            {h.title}
                          </button>
                        </h3>
                        <p className="m" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>
                          {h.text.slice(0, 320)}
                        </p>
                      </div>
                      <span className="row only-desk" style={{ gap: 0 }}>
                        {edit && (
                          <Btn small onClick={() => one(h)}>
                            {h.page ? 'Open' : 'Read page'}
                          </Btn>
                        )}
                        <Btn small i={ExternalLink} label="Open the site" href={h.url} />
                      </span>
                    </article>
                  ))}
                </div>
              </>
            )}
            {sel.size > 0 && (
              <div
                className="card row stickybar"
                style={{
                  position: 'sticky',
                  bottom: 16,
                  padding: '10px 12px 10px 22px',
                  marginTop: 18,
                  boxShadow: 'var(--float)',
                  zIndex: 20,
                }}
              >
                <b className="b grow">{many(sel.size, 'result')} selected</b>
                <Btn i={FolderPlus} busy={busy} onClick={() => readAll('collect')}>
                  Read and collect
                </Btn>
                <Btn kind="main" onClick={() => readAll('read')}>
                  Read {many(sel.size, 'page')}
                </Btn>
              </div>
            )}
          </>
        )}
      </div>
      {col && (
        <Collect
          pages={col}
          close={() => {
            setCol(null);
            pick(new Set());
          }}
        />
      )}
    </Screen>
  );
};

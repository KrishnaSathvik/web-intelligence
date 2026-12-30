import { useEffect, useState } from 'react';
import {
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
import { ago, api, changed, go, many, post, troubleOf, useData, type Problem, mid } from '../lib.ts';
import { A, Btn, Card, Empty, Fav, Field, Icon, Pick, say, Seg, Sorry, Tick, Tile, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen, sideNow } from '../shell.tsx';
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
const Form = ({ start, first }: { start?: any; first?: boolean }) => {
  const [q, set] = useState(start?.query ?? '');
  const f = start?.filters ?? {};
  const { data: s } = useData('/sources');
  const [src, from] = useState<string>(f.source ?? '');
  const source = src || (s?.web ? 'web' : 'wikipedia');
  const [more, open] = useState(!!(f.when || f.only?.length || f.never?.length));
  const [when, setWhen] = useState(f.when ?? '');
  const [only, setOnly] = useState((f.only ?? []).join(', '));
  const [never, setNever] = useState((f.never ?? []).join(', '));
  const [country, setCountry] = useState(f.country ?? '');
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  useEffect(() => {
    set(start?.query ?? '');
  }, [start?.id]); // eslint-disable-line
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!q.trim()) return fail({ reason: '', title: 'Type what you’re looking for', body: '' });
        wait(true);
        fail(null);
        try {
          const r = await post('/search', { query: q, source, when, country, only: split(only), never: split(never) });
          changed();
          go(`/searches/${r.id}`);
        } catch (x) {
          fail(troubleOf(x));
        } finally {
          wait(false);
        }
      }}
    >
      <div className="row">
        <input
          className="input grow"
          style={{ height: 44, fontSize: 16 }}
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder="What are you looking for?"
          aria-label="What are you looking for?"
          autoFocus={first}
        />
        <Btn kind="main" type="submit" busy={busy}>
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
        <Btn small i={SlidersHorizontal} onClick={() => open(!more)}>
          Narrow it down
        </Btn>
      </div>
      {source === 'web' && s && !s.web && (
        <p className="m s" style={{ marginTop: 8 }}>
          Searching the whole web needs a search service you connect.{' '}
          <A to="/connect/services" className="link">
            Connect one
          </A>
        </p>
      )}
      {more && (
        <Card style={{ marginTop: 14 }}>
          <div className="cols half">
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
          </div>
        </Card>
      )}
      <div style={{ marginTop: bad ? 10 : 0 }}>
        <Wrong p={bad} />
      </div>
    </form>
  );
};
export const Searches = () => {
  const { data: d, problem, reload } = useData<any[]>('/searches');
  const me = useMe();
  return (
    <Screen title="Searches">
      <div className="wrap mid">
        {me.user?.role !== 'viewer' && (
          <div style={{ marginBottom: 28 }}>
            <Form first />
          </div>
        )}
        {problem ? (
          <Sorry p={problem} retry={reload} />
        ) : !d ? (
          <Wait tall />
        ) : !d.length ? (
          <Empty i={Search} title="No searches yet">
            Results stay here, so you can come back to them without searching again.
          </Empty>
        ) : (
          <>
            <h2 className="sec" style={{ marginBottom: 6 }}>
              Earlier
            </h2>
            <div className="table">
              {d.map((s) => (
                <A key={s.id} to={`/searches/${s.id}`} className="tr">
                  <span className="name" style={{ gridColumn: 1 }}>
                    <Tile i={SOURCES.find((x) => x.id === (s.filters.source ?? 'web'))?.i ?? Search} />
                    <div>
                      <div className="b cut">{s.query}</div>
                      <div className="m cut">
                        {s.provider || 'Search'}, {many(s.n, 'result')}
                      </div>
                    </div>
                  </span>
                  <span className="m end time">{ago(s.at)}</span>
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
      <Screen path={[['Searches', '/searches']]} title="Not here">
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
      path={[['Searches', '/searches']]}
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
                go('/searches');
              }}
            />
            <Btn
              kind={sel.size ? 'plain' : 'main'}
              i={MessageCircle}
              to={`/answers/new?q=${encodeURIComponent(d.query)}&source=${d.filters.source ?? ''}`}
            >
              Answer it for me
            </Btn>
          </>
        )
      }
    >
      <div className="wrap mid">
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
                        <Btn kind="line" to={sideNow()?.search ? '/searches' : '/connect/services'}>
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
                      style={{ alignItems: 'flex-start', gap: 14, padding: '18px 0', borderBottom: '1px solid var(--line)' }}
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
                        <div className="row s m" style={{ gap: 8, marginBottom: 3 }}>
                          <Fav host={h.host} s={16} />
                          <span className="cut">{h.host}</span>
                          {h.date && (
                            <span className="nw">{h.date.length >= 10 ? ago(+new Date(`${h.date.slice(0, 10)}T12:00:00`)) : h.date}</span>
                          )}
                          {h.also?.length > 0 && <span className="nw">Found {h.also.length + 1} times</span>}
                        </div>
                        <h3 style={{ fontSize: 16, lineHeight: '24px' }}>
                          <button type="button" className="b" onClick={() => void one(h).catch((e) => say(troubleOf(e).title, 'bad'))}>
                            {h.title}
                          </button>
                        </h3>
                        <p className="m" style={{ marginTop: 3, overflowWrap: 'anywhere' }}>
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
                className="card row"
                style={{ position: 'sticky', bottom: 16, padding: '10px 12px 10px 18px', marginTop: 18, boxShadow: 'var(--float)' }}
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
void Icon;

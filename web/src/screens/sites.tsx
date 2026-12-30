import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FolderPlus,
  Layers,
  ListChecks,
  Pause,
  Play,
  Plus,
  RotateCw,
  Search,
  Settings2,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  api,
  changed,
  go,
  host,
  looksLikeLink,
  many,
  num,
  pathOf,
  post,
  setQuery,
  took,
  troubleOf,
  useData,
  useQuery,
  type Problem,
} from '../lib.ts';
import {
  A,
  Btn,
  Card,
  Empty,
  Field,
  Halo,
  Icon,
  Menu,
  Pick,
  say,
  Seg,
  Sorry,
  sure,
  Tabs,
  Thumb,
  Tick,
  useMe,
  Wait,
  Wrong,
} from '../ui.tsx';
import { Head, Screen } from '../shell.tsx';
import { Orbit, Sun, type Node } from '../visuals.tsx';
import { Collect } from './page.tsx';
import { TYPES, type F } from './tools.tsx';

/** One color for each part of a site, so the picture and the list say the same thing. */
const HUES = ['#0c6f70', '#ff6f5e', '#57b7ad', '#ffb3a6', '#e0a63c', '#3f6a8a', '#a5ddd2', '#8a6b3e'];
const flip = (s: Set<string>, k: string) => {
  const y = new Set(s);
  if (y.has(k)) y.delete(k);
  else y.add(k);
  return y;
};

export const SiteMapScreen = () => {
  const q = useQuery();
  const url = q.get('url') ?? '';
  const [d, put] = useState<any>(null);
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  const [off, skip] = useState<Set<string>>(new Set());
  const [open, toggle] = useState<Set<string>>(new Set());
  const [w, find] = useState('');
  const [adv, setAdv] = useState(false);
  const [max, setMax] = useState(100);
  const [subs, setSubs] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const run = async (u: string, s = subs) => {
    stop.current?.abort();
    const c = (stop.current = new AbortController());
    wait(true);
    fail(null);
    put(null);
    skip(new Set());
    try {
      const r = await post('/map', { url: u, subs: s }, c.signal);
      put(r);
      toggle(new Set(r.groups.slice(0, 1).map((g: any) => g.path)));
      setMax(Math.min(500, Math.max(10, Math.ceil(r.total / 10) * 10)));
      changed();
    } catch (e: any) {
      if (e?.name !== 'AbortError') fail(troubleOf(e));
    } finally {
      if (stop.current === c) wait(false);
    }
  };
  useEffect(() => {
    if (url) void run(url);
    else go('/?do=site', { replace: true });
    return () => stop.current?.abort();
  }, [url]); // eslint-disable-line
  const picked = useMemo(() => (d?.pages ?? []).filter((p: any) => !off.has(p.group) && !off.has(p.url)), [d, off]);
  const n = Math.min(picked.length, max);
  const free = d?.host.endsWith('.example');
  const matches = (p: any) => !w || `${p.title ?? ''} ${p.url}`.toLowerCase().includes(w.toLowerCase());
  const start = async () => {
    try {
      const whole = !off.size && !w;
      const r = whole
        ? await post('/sites', { url: d.site, max, subs })
        : await post('/bulk', {
            urls: picked
              .filter(matches)
              .slice(0, max)
              .map((p: any) => p.url),
            title: `Part of ${d.host}`,
          });
      changed();
      go(`/jobs/${r.id}`);
    } catch (e) {
      fail(troubleOf(e));
    }
  };
  const chosen = w ? Math.min(max, picked.filter(matches).length) : n;
  const name = host(/^https?:/.test(url) ? url : `https://${url}`);
  const nodes: Node[] = useMemo(
    () =>
      (d?.pages ?? []).slice(0, 400).map((p: any) => ({
        id: p.url,
        name: p.title ?? pathOf(p.url) ?? p.url,
        color:
          HUES[
            Math.max(
              0,
              d.groups.findIndex((g: any) => g.path === p.group),
            ) % HUES.length
          ],
        state: off.has(p.group) || off.has(p.url) || (w && !matches(p)) ? 'dim' : 'ok',
      })),
    [d, off, w],
  );
  return (
    <Screen as="bare" title={d ? d.host : 'Whole site'}>
      <div className="panel site">
        <div className="say">
          <Head
            path={[['Pages', '/pages']]}
            title={d ? (d.total ? `${many(d.total, 'page')}` : d.host) : name}
            soft={d ? (d.total ? `on ${d.host}` : undefined) : 'page by page'}
            most="xl"
            acts={
              d && (
                <Btn kind="main" after={ArrowRight} disabled={!n} onClick={start}>
                  Read {many(chosen, 'page')}
                </Btn>
              )
            }
            under={
              d?.total ? (
                <p className="lead m" style={{ marginTop: 18, maxWidth: 420 }}>
                  In {many(d.groups.length, 'part')}
                  {d.cut ? '. There are more, but we stopped counting' : ''}. Untick what you don’t need.
                </p>
              ) : undefined
            }
          />
          {bad && d && <Wrong p={bad} />}
          {d?.total ? (
            <div className="low picklist" style={{ width: '100%' }}>
              {d.groups.slice(0, 6).map((g: any, i: number) => (
                <label key={g.path} className="tick" style={{ minHeight: 48, gap: 14 }}>
                  <input
                    type="checkbox"
                    aria-label={`Read ${g.name}`}
                    checked={!off.has(g.path)}
                    onChange={() => skip((o) => flip(o, g.path))}
                  />
                  <span className="box">
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span className="sq" style={{ background: HUES[i % HUES.length], borderRadius: '50%' }} />
                  <span className="cut">{g.name}</span>
                  <span className="m" style={{ marginLeft: 'auto' }}>
                    {num(d.pages.filter((p: any) => p.group === g.path).length)}
                  </span>
                </label>
              ))}
              {d.groups.length > 6 && <p className="m s">And {many(d.groups.length - 6, 'more part')} below.</p>}
            </div>
          ) : null}
        </div>
        {d?.total ? (
          <Orbit list={nodes}>
            <Sun n={num(chosen)}>{chosen === 1 ? 'page to read' : 'pages to read'}</Sun>
          </Orbit>
        ) : (
          <div style={{ display: 'grid', placeItems: 'center', padding: 20, minHeight: 460 }}>
            {bad ? (
              <Sorry p={bad} retry={() => run(url)} />
            ) : busy ? (
              <div className="empty" role="status">
                <Halo i={Layers} kind="live" />
                <p className="m">Looking for every page on {name}…</p>
              </div>
            ) : d ? (
              <Empty
                i={Layers}
                title="We only found this one page"
                action={
                  <Btn kind="main" to={`/?read=${encodeURIComponent(url)}`}>
                    Read it
                  </Btn>
                }
              >
                The site doesn’t list its pages, and this one doesn’t link to others.
              </Empty>
            ) : null}
          </div>
        )}
      </div>
      {!!d?.total && (
        <div className="panel pad">
          <>
            <div className="between wraps" style={{ marginBottom: 18 }}>
              <h2 className="title">
                Every page <em>it has</em>
              </h2>
              <Btn i={Settings2} onClick={() => setAdv(!adv)}>
                Limits
              </Btn>
            </div>
            {adv && (
              <Card style={{ marginBottom: 16 }}>
                <div className="cols half">
                  <Field
                    label="Stop after this many pages"
                    hint={free ? 'Samples are free.' : `Costs up to ${many(n, 'credit')}. Pages that fail are free.`}
                  >
                    {(id) => (
                      <input
                        id={id}
                        className="input"
                        type="number"
                        min={1}
                        max={2000}
                        value={max}
                        onChange={(e) => setMax(Math.max(1, Math.min(2000, +e.target.value || 1)))}
                      />
                    )}
                  </Field>
                  <Field
                    label="Other parts of the company’s site"
                    hint={d.others.length ? `Such as ${d.others.slice(0, 2).join(' and ')}.` : 'We didn’t see any on this page.'}
                  >
                    {() => (
                      <div style={{ paddingTop: 8 }}>
                        <Tick
                          on={subs}
                          set={(x) => {
                            setSubs(x);
                            void run(url, x);
                          }}
                        >
                          Include them
                        </Tick>
                      </div>
                    )}
                  </Field>
                </div>
              </Card>
            )}
            <div className="find" style={{ marginBottom: 12 }}>
              <Icon i={Search} />
              <input
                className="input"
                value={w}
                onChange={(e) => find(e.target.value)}
                placeholder="Only pages with this word"
                aria-label="Only pages with this word"
              />
            </div>
            <div>
              {d.groups.map((g: any) => {
                const l = d.pages.filter((p: any) => p.group === g.path && matches(p));
                if (!l.length) return null;
                const isOpen = open.has(g.path) || !!w;
                return (
                  <div key={g.path} style={{ borderBottom: '1px solid var(--line)' }}>
                    <div className="row" style={{ minHeight: 64, gap: 16 }}>
                      <Tick
                        label={`Read ${g.name}`}
                        on={!off.has(g.path)}
                        set={(x) => skip((o) => (x === o.has(g.path) ? flip(o, g.path) : o))}
                      />
                      <button type="button" className="row grow" aria-expanded={isOpen} onClick={() => toggle((o) => flip(o, g.path))}>
                        <span style={{ fontSize: 19, letterSpacing: '-.03em' }}>{g.name}</span>
                        <span className="m s">{g.kind && g.kind !== g.name ? g.kind : ''}</span>
                        <span className="m" style={{ marginLeft: 'auto' }}>
                          {num(l.length)}
                        </span>
                        <Icon i={isOpen ? ChevronDown : ChevronRight} c="m" />
                      </button>
                    </div>
                    {isOpen && (
                      <div style={{ padding: '0 0 14px 38px' }}>
                        {l.slice(0, 100).map((p: any) => (
                          <div key={p.url} className="row" style={{ minHeight: 44, gap: 14 }}>
                            <Tick
                              label={`Read ${p.title ?? p.url}`}
                              on={!off.has(g.path) && !off.has(p.url)}
                              set={(x) => skip((o) => (x === o.has(p.url) ? flip(o, p.url) : o))}
                            />
                            <span className="cut" style={{ flex: '0 1 auto' }}>
                              {p.title ?? pathOf(p.url) ?? p.url}
                            </span>
                            <span className="m s cut grow">{pathOf(p.url) || '/'}</span>
                            {p.have && <span className="m s nw">You have this</span>}
                          </div>
                        ))}
                        {l.length > 100 && (
                          <p className="m s" style={{ padding: '8px 0' }}>
                            And {num(l.length - 100)} more.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        </div>
      )}
    </Screen>
  );
};

const STATE: Record<string, string> = {
  waiting: 'In line',
  running: 'Reading',
  paused: 'Paused',
  done: 'Finished',
  failed: 'Couldn’t finish',
  stopped: 'Stopped',
};
export const Job = ({ id }: { id: string }) => {
  const q = useQuery();
  const tab = q.get('tab') ?? 'pages';
  const [state, only] = useState('');
  const { data: d, problem } = useData(`/jobs/${id}?state=${state}`, (x) => (['running', 'waiting'].includes(x.job.state) ? 700 : false));
  const { data: r } = useData(tab === 'table' ? `/jobs/${id}/rows` : null);
  const [col, setCol] = useState(false);
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  const every = useRef<any[]>([]);
  if (d && !state) every.current = d.items;
  const nodes: Node[] = useMemo(
    () =>
      (every.current ?? []).slice(0, 400).map((i: any) => ({
        id: i.id,
        name: i.state === 'done' ? i.title : pathOf(i.url) || i.url,
        image: i.state === 'done' ? i.image : null,
        state: i.state === 'done' ? 'ok' : i.state === 'failed' ? 'bad' : i.state === 'skipped' ? 'dim' : 'wait',
        open: i.page_id && i.state === 'done' ? () => go(`/pages/${i.page_id}`) : undefined,
      })),
    [d],
  );
  if (problem && !d)
    return (
      <Screen title="Not here">
        <Sorry p={problem} />
      </Screen>
    );
  if (!d)
    return (
      <Screen path={[['Pages', '/pages']]} title="Opening…">
        <Wait tall />
      </Screen>
    );
  const j = d.job;
  const c = j.counts;
  const live = ['running', 'waiting'].includes(j.state);
  const act = async (a: string, b: any = {}) => {
    await post(`/jobs/${id}/${a}`, b);
    changed();
  };
  const fin = j.finished && j.started ? took(j.finished - j.started) : '';
  const line =
    j.state === 'waiting'
      ? 'Waiting for its turn'
      : live
        ? c.total
          ? `${num(c.done)} of ${num(c.total)} pages`
          : 'Finding its pages'
        : j.state === 'paused'
          ? `Paused at ${num(c.done)} of ${num(c.total)} pages`
          : `${many(c.ok, 'page')} read`;
  const site = j.type === 'site';
  return (
    <Screen as="bare" title={site ? `All of ${j.title}` : j.title}>
      <div className="panel site">
        <div className="say">
          <Head
            path={[
              ['Pages', '/pages'],
              ['Sites and lists', '/pages?type=sites'],
            ]}
            title={line}
            soft={site ? `on ${j.title}` : undefined}
            most="xl"
            under={
              <p className="lead m" style={{ marginTop: 16 }}>
                {!site && `${j.title}. `}
                {STATE[j.state]}
                {fin && `, took ${fin}`}.
              </p>
            }
            acts={
              <>
                {edit && (live || j.state === 'paused') && (
                  <Btn
                    i={Square}
                    onClick={async () => {
                      if (
                        await sure(
                          'Stop for good?',
                          'The pages it has read so far stay here. Pause instead if you want to carry on later.',
                          'Stop',
                        )
                      )
                        await act('stop');
                    }}
                  >
                    Stop
                  </Btn>
                )}
                {edit && c.ok > 0 && !live && (
                  <Btn i={FolderPlus} onClick={() => setCol(true)}>
                    Collect
                  </Btn>
                )}
                {c.ok > 0 && !live && (
                  <Menu
                    label="Export"
                    kind={j.state === 'done' && !c.failed ? 'main' : undefined}
                    i={Download}
                    list={[
                      { name: 'Table, CSV', href: `/api/jobs/${id}/export?as=csv`, save: true },
                      { name: 'Excel', href: `/api/jobs/${id}/export?as=xlsx`, save: true },
                      { name: 'Data, JSON', href: `/api/jobs/${id}/export?as=json`, save: true },
                      { name: 'Every page as text', about: 'A ZIP of Markdown files', href: `/api/jobs/${id}/export?as=zip`, save: true },
                    ]}
                  >
                    Export
                  </Menu>
                )}
                {edit && live && (
                  <Btn kind="main" i={Pause} onClick={() => act('pause')}>
                    Pause
                  </Btn>
                )}
                {edit && j.state === 'paused' && (
                  <Btn kind="main" i={Play} onClick={() => act('resume')}>
                    Keep going
                  </Btn>
                )}
                {edit && !live && j.state !== 'paused' && c.failed > 0 && (
                  <Btn
                    kind="main"
                    i={RotateCw}
                    onClick={async () => {
                      const x = await post(`/jobs/${id}/retry`);
                      changed();
                      say(`Trying ${many(x.n, 'page')} again`);
                    }}
                  >
                    Try failed again
                  </Btn>
                )}
              </>
            }
          />
          <div>
            {(live || j.state === 'paused') && (
              <span
                className="bar wide live"
                role="progressbar"
                aria-label="Pages read"
                aria-valuenow={c.done}
                aria-valuemin={0}
                aria-valuemax={c.total}
              >
                <i style={{ width: `${c.total ? (c.done / c.total) * 100 : 0}%` }} />
              </span>
            )}
            {j.why === 'over_limit' && j.state === 'paused' && (
              <p className="row" style={{ marginTop: 14 }}>
                <i className="dot bad" /> You’ve reached your credit limit. Raise it and this carries on by itself.{' '}
                <A to="/spending?limit=1" className="link">
                  Change limit
                </A>
              </p>
            )}
            {j.why === 'cap' && (
              <p className="m" style={{ marginTop: 14 }}>
                It stopped at the most credits you set for it. {many(c.skipped, 'page')} left out.
              </p>
            )}
            {j.state === 'failed' && j.words && (
              <p className="row" style={{ marginTop: 14 }}>
                <i className="dot bad" />
                {j.words.title}. {j.words.body}
              </p>
            )}
            {d.kinds.length > 1 && !live && (
              <p className="m" style={{ marginTop: 14 }}>
                {d.kinds
                  .slice(0, 4)
                  .map(
                    (k: any) =>
                      `${num(k.n)} ${(({ product: ['product', 'products'], article: ['article', 'articles'], list: ['list', 'lists'], page: ['other page', 'other pages'], guide: ['guide', 'guides'], jobs: ['job page', 'job pages'], plans: ['pricing page', 'pricing pages'], table: ['table', 'tables'], file: ['file', 'files'], menu: ['menu', 'menus'], business: ['business', 'businesses'], event: ['event', 'events'], recipe: ['recipe', 'recipes'] } as any)[k.kind] ?? ['page', 'pages'])[k.n === 1 ? 0 : 1]}`,
                  )
                  .join(', ')}
              </p>
            )}
          </div>
          <dl className="stat low">
            <div>
              <dt>Read</dt>
              <dd>{num(c.ok)}</dd>
            </div>
            <div>
              <dt>Couldn’t read</dt>
              <dd>{num(c.failed)}</dd>
            </div>
            <div>
              <dt>Credits</dt>
              <dd>{num(j.credits)}</dd>
            </div>
          </dl>
        </div>
        <Orbit list={nodes} turn={live}>
          <Sun n={num(live || j.state === 'paused' ? c.done : c.ok)}>
            {live || j.state === 'paused' ? `of ${num(c.total || 0)}` : c.ok === 1 ? 'page' : 'pages'}
          </Sun>
        </Orbit>
      </div>
      <div className="panel pad">
        <div>
          <Tabs
            list={[
              { id: 'pages', name: 'Pages' },
              { id: 'table', name: 'One table' },
            ]}
            on={tab}
            set={(t) => setQuery({ tab: t === 'pages' ? null : t })}
            right={
              tab === 'pages' && c.failed > 0 ? (
                <Seg
                  label="Show"
                  list={[
                    { id: '', name: 'All' },
                    { id: 'failed', name: `Couldn’t read, ${c.failed}` },
                  ]}
                  on={state}
                  set={only}
                />
              ) : tab === 'table' && r ? (
                many(r.total, 'row')
              ) : (
                ''
              )
            }
          />
        </div>
        {tab === 'table' ? (
          !r ? (
            <Wait tall />
          ) : !r.rows.length ? (
            <Empty i={ListChecks} title="Nothing to show yet">
              Rows appear here as pages are read.
            </Empty>
          ) : (
            <div style={{ marginTop: 16 }}>
              <div className="scroll" style={{ maxHeight: 720 }}>
                <table className="grid sticky wide">
                  <thead>
                    <tr>
                      {r.head.map((h: string) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.rows.slice(0, 200).map((x: any, i: number) => (
                      <tr key={i}>
                        {r.head.map((h: string) => (
                          <td key={h} title={typeof x[h] === 'string' ? x[h] : undefined}>
                            {h === 'Page' ? (
                              <a className="link nw" href={x[h]} target="_blank" rel="noreferrer noopener">
                                {(pathOf(x[h]) || '/').slice(0, 36)}
                              </a>
                            ) : typeof x[h] === 'object' && x[h] ? (
                              x[h].amount !== undefined ? (
                                `${x[h].amount} ${x[h].currency}`
                              ) : (
                                [x[h]].flat().join(', ')
                              )
                            ) : (
                              (x[h] ?? '')
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : (
          <div className="table">
            {d.items.map((i: any) => (
              <div
                key={i.id}
                className={`tr ${i.page_id && i.state === 'done' ? 'go' : ''}`}
                style={{ gridTemplateColumns: 'minmax(0, 2.4fr) minmax(0, 1.6fr) 110px' }}
                onClick={() => i.page_id && i.state === 'done' && go(`/pages/${i.page_id}`)}
              >
                <span className="name">
                  <Thumb image={i.state === 'done' ? i.image : null} host={looksLikeLink(i.url) ? host(i.url) : '?'} icon={i.icon} />
                  <div>
                    <div className="b cut">{i.state === 'done' ? i.title : pathOf(i.url) || i.url.replace(/^https?:\/\//, '')}</div>
                    {(i.state === 'done' || j.type !== 'site') && (
                      <div className="m cut">{j.type === 'site' ? pathOf(i.url) || '/' : i.url.replace(/^https?:\/\//, '')}</div>
                    )}
                  </div>
                </span>
                <span className="under cut m">
                  {i.state === 'failed' ? (
                    <span className="status">
                      <i className="dot bad" />
                      {i.words?.title}
                    </span>
                  ) : i.state === 'skipped' ? (
                    <span className="m">Left out</span>
                  ) : i.inside && i.state === 'done' ? (
                    i.inside
                  ) : (
                    ''
                  )}
                </span>
                <span className="end m">
                  {i.state === 'working' ? (
                    <span className="row" style={{ justifyContent: 'flex-end' }}>
                      <span className="spin" />
                    </span>
                  ) : i.state === 'waiting' ? (
                    i.tries ? (
                      'Trying again'
                    ) : (
                      'Next'
                    )
                  ) : i.state === 'failed' && edit && !live ? (
                    <Btn
                      small
                      kind="line"
                      onClick={async () => {
                        await post(`/jobs/${id}/retry`, { item: i.id });
                        changed();
                      }}
                    >
                      Try again
                    </Btn>
                  ) : (
                    ''
                  )}
                </span>
              </div>
            ))}
            {!d.items.length && <Empty i={Layers} title={live ? 'Finding its pages…' : 'No pages'} />}
            {c.total > d.items.length && !state && (
              <p className="m s" style={{ marginTop: 12 }}>
                Showing {d.items.length} of {num(c.total)}.
              </p>
            )}
          </div>
        )}
        {edit && !live && j.state !== 'paused' && (
          <div style={{ marginTop: 28 }}>
            <Btn
              i={Trash2}
              onClick={async () => {
                if (await sure('Delete this list?', 'The pages it read stay in Pages.')) {
                  await api('DELETE', `/jobs/${id}`);
                  changed();
                  go('/pages?type=sites');
                }
              }}
            >
              Delete this list
            </Btn>
          </div>
        )}
      </div>
      {col && <Collect job={id} close={() => setCol(false)} />}
    </Screen>
  );
};

export const Bulk = () => {
  const q = useQuery();
  const [t, set] = useState(q.get('urls') ?? '');
  const [f, fields] = useState<F[]>(() => {
    if (!q.get('fields')) return [];
    try {
      return JSON.parse(sessionStorage.getItem('fields') ?? '[]');
    } catch {
      return [];
    }
  });
  const [bad, fail] = useState<Problem | null>(null);
  const { data: tpl } = useData<any[]>('/templates');
  const file = useRef<HTMLInputElement>(null);
  const links = useMemo(
    () => [
      ...new Set(
        t
          .split(/[\s,;"']+/)
          .map((x) => x.trim())
          .filter(looksLikeLink),
      ),
    ],
    [t],
  );
  const cost = links.filter((l) => !/\.example([/:?#]|$)/.test(l)).length;
  const over = links.length > 1000;
  return (
    <Screen
      path={[['Pages', '/pages']]}
      title="Many links"
      soft="one table back"
      acts={
        <Btn
          kind="main"
          after={ArrowRight}
          disabled={!links.length || over}
          onClick={async () => {
            try {
              const r = await post('/bulk', {
                urls: links,
                fields: f.filter((x) => x.name.trim()).length ? f.filter((x) => x.name.trim()) : undefined,
              });
              changed();
              go(`/jobs/${r.id}`);
            } catch (e) {
              fail(troubleOf(e));
            }
          }}
        >
          Read {links.length ? many(links.length, 'link') : 'links'}
        </Btn>
      }
    >
      <div style={{ maxWidth: 960 }}>
        <div className="stack wide">
          <section>
            <div className="sechead">
              <div>
                <h2 className="sec">1. Paste your links</h2>
                <p className="m">One on each line, or a column from a spreadsheet. Up to 1,000.</p>
              </div>
              <input
                ref={file}
                type="file"
                hidden
                accept=".csv,.txt,.tsv,text/*"
                onChange={async (e) => {
                  const x = e.target.files?.[0];
                  if (x) {
                    const y = await x.text();
                    set((o) => [o, ...y.split(/[\s,;"']+/).filter(looksLikeLink)].filter(Boolean).join('\n'));
                  }
                }}
              />
              <Btn i={Upload} onClick={() => file.current?.click()}>
                From a file
              </Btn>
            </div>
            <textarea
              value={t}
              onChange={(e) => set(e.target.value)}
              aria-label="Links"
              placeholder={'https://example.com/one\nhttps://example.com/two'}
              style={{ minHeight: 190 }}
              spellCheck={false}
              autoFocus
            />
            <p className={over ? 'bad s' : 'm s'} style={{ marginTop: 6 }}>
              {over
                ? 'That’s more than 1,000. Split it into parts.'
                : links.length
                  ? `${many(links.length, 'link')}. ${cost ? `Up to ${many(cost, 'credit')}. Pages that fail are free.` : 'Samples are free.'}`
                  : 'Nothing that looks like a link yet.'}
            </p>
          </section>
          <section>
            <h2 className="sec">2. What do you want from each one?</h2>
            <p className="m" style={{ marginBottom: 12 }}>
              Leave this empty and we’ll take whatever each page has.
            </p>
            {f.map((x, i) => (
              <div key={i} className="row" style={{ marginBottom: 8 }}>
                <input
                  className="input grow"
                  value={x.name}
                  aria-label="Name of the detail"
                  placeholder="Name it, like Price"
                  onChange={(e) => fields((l) => l.map((y, k) => (k === i ? { ...y, name: e.target.value } : y)))}
                />
                <span style={{ width: 150 }}>
                  <Pick
                    label="Kind of detail"
                    value={x.type ?? 'text'}
                    set={(v) => fields((l) => l.map((y, k) => (k === i ? { ...y, type: v } : y)))}
                    list={TYPES}
                  />
                </span>
                <Btn i={Trash2} label="Remove" onClick={() => fields((l) => l.filter((_, k) => k !== i))} />
              </div>
            ))}
            <div className="row wrap">
              <Btn kind="line" i={Plus} onClick={() => fields((l) => [...l, { name: '', type: 'text' }])}>
                Add a detail
              </Btn>
              {!f.length &&
                [
                  ['Name', 'Price', 'In stock'],
                  ['Title', 'Written by', 'Published'],
                ].map((s) => (
                  <button
                    key={s[0]}
                    type="button"
                    className="chip"
                    onClick={() =>
                      fields(
                        s.map((n) => ({
                          name: n,
                          type: n === 'Price' ? 'price' : n === 'Published' ? 'date' : n === 'In stock' ? 'yes_no' : 'text',
                        })),
                      )
                    }
                  >
                    {s.join(', ')}
                  </button>
                ))}
              {(tpl ?? []).slice(0, 4).map((x) => (
                <button key={x.id} type="button" className="chip" onClick={() => fields(x.fields)}>
                  {x.name}
                </button>
              ))}
            </div>
          </section>
          <Wrong p={bad} />
        </div>
      </div>
    </Screen>
  );
};

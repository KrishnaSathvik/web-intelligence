import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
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
  ago,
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
import { A, Bar, Btn, Card, Empty, Fav, Field, Icon, Menu, Pick, say, Seg, Sorry, sure, Tabs, Tick, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen } from '../shell.tsx';
import { Collect } from './page.tsx';
import { TYPES, type F } from './tools.tsx';

export const SiteMapScreen = () => {
  const q = useQuery();
  const url = q.get('url') ?? '';
  const [v, set] = useState(url);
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
    if (url) {
      set(url);
      void run(url);
    }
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
  return (
    <Screen
      path={[['Pages', '/pages']]}
      title={d ? d.host : 'Whole site'}
      icon={d && <Fav host={d.host} s={20} />}
      acts={
        d && (
          <Btn kind="main" after={ArrowRight} disabled={!n} onClick={start}>
            Read {many(w ? Math.min(max, picked.filter(matches).length) : n, 'page')}
          </Btn>
        )
      }
    >
      <div className="wrap mid">
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!v.trim()) return;
            if (v.trim() === url) void run(v.trim());
            else setQuery({ url: v.trim() });
          }}
          style={{ marginBottom: 22 }}
        >
          <input
            className="input grow"
            value={v}
            onChange={(e) => set(e.target.value)}
            placeholder="example.com"
            aria-label="The site’s address"
            autoFocus={!url}
            autoCapitalize="off"
            spellCheck={false}
          />
          <Btn kind={d || busy ? 'line' : 'main'} type="submit" busy={busy}>
            See its pages
          </Btn>
        </form>
        {bad ? (
          <Sorry p={bad} retry={() => run(url)} />
        ) : busy ? (
          <Card>
            <p className="row">
              <span className="spin" /> Looking for every page on {host(/^https?:/.test(url) ? url : `https://${url}`)}…
            </p>
            <Wait tall rows={5} />
          </Card>
        ) : !d ? (
          <Empty i={Layers} title="See a site’s pages before you read them">
            We look at the site’s own list of pages and follow its links. Then you choose which parts to read. Looking takes 1 credit.
          </Empty>
        ) : !d.total ? (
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
        ) : (
          <>
            <div className="between" style={{ marginBottom: 14 }}>
              <p className="lead">
                <b className="b">{many(d.total, 'page')}</b>{' '}
                <span className="m">
                  in {many(d.groups.length, 'part')}
                  {d.cut ? '. There are more, but we stopped counting' : ''}
                </span>
              </p>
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
            <div className="row" style={{ position: 'relative', marginBottom: 12 }}>
              <span style={{ position: 'absolute', left: 12 }}>
                <Icon i={Search} c="m" />
              </span>
              <input
                className="input"
                style={{ paddingLeft: 36 }}
                value={w}
                onChange={(e) => find(e.target.value)}
                placeholder="Only pages with this word"
                aria-label="Only pages with this word"
              />
            </div>
            <Card pad={false}>
              {d.groups.map((g: any) => {
                const l = d.pages.filter((p: any) => p.group === g.path && matches(p));
                if (!l.length) return null;
                const isOpen = open.has(g.path) || !!w;
                return (
                  <div key={g.path} style={{ borderBottom: '1px solid var(--line)' }}>
                    <div className="row" style={{ padding: '0 18px', minHeight: 52, gap: 14 }}>
                      <Tick
                        label={`Read ${g.name}`}
                        on={!off.has(g.path)}
                        set={(x) =>
                          skip((s) => {
                            const y = new Set(s);
                            if (x) y.delete(g.path);
                            else y.add(g.path);
                            return y;
                          })
                        }
                      />
                      <button
                        type="button"
                        className="row grow"
                        aria-expanded={isOpen}
                        onClick={() =>
                          toggle((s) => {
                            const y = new Set(s);
                            if (y.has(g.path)) y.delete(g.path);
                            else y.add(g.path);
                            return y;
                          })
                        }
                      >
                        <b className="b">{g.name}</b>
                        <span className="m s">{g.kind && g.kind !== g.name ? g.kind : ''}</span>
                        <span className="m" style={{ marginLeft: 'auto' }}>
                          {num(l.length)}
                        </span>
                        <Icon i={isOpen ? ChevronDown : ChevronRight} c="m" />
                      </button>
                    </div>
                    {isOpen && (
                      <div style={{ padding: '0 18px 10px 50px' }}>
                        {l.slice(0, 100).map((p: any) => (
                          <div key={p.url} className="row" style={{ minHeight: 34 }}>
                            <Tick
                              label={`Read ${p.title ?? p.url}`}
                              on={!off.has(g.path) && !off.has(p.url)}
                              set={(x) =>
                                skip((s) => {
                                  const y = new Set(s);
                                  if (x) y.delete(p.url);
                                  else y.add(p.url);
                                  return y;
                                })
                              }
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
            </Card>
          </>
        )}
      </div>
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
  if (problem && !d)
    return (
      <Screen title="Not here">
        <Sorry p={problem} />
      </Screen>
    );
  if (!d)
    return (
      <Screen path={[['Pages', '/pages']]} title="Opening…">
        <div className="wrap">
          <Wait tall />
        </div>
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
  return (
    <Screen
      path={[
        ['Pages', '/pages'],
        ['Sites and lists', '/pages?type=sites'],
      ]}
      title={j.type === 'site' ? `All of ${j.title}` : j.title}
      icon={j.type === 'site' ? <Fav host={j.title} s={20} /> : undefined}
      acts={
        <>
          {edit && (live || j.state === 'paused') && (
            <Btn i={Square} onClick={() => act('stop')}>
              Stop
            </Btn>
          )}
          {edit && c.ok > 0 && !live && (
            <Btn i={FolderPlus} onClick={() => setCol(true)}>
              Collect
            </Btn>
          )}
          {c.ok > 0 && (
            <Menu
              label="Export"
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
    >
      <div className="wrap">
        <Card>
          <div className="between" style={{ alignItems: 'flex-end' }}>
            <div>
              <p className="m">
                {STATE[j.state]}
                {fin && `, took ${fin}`}
              </p>
              <p className="title" style={{ marginTop: 2 }}>
                {line}
              </p>
            </div>
            <div className="row" style={{ gap: 28 }}>
              <dl className="stat">
                <dt>Credits</dt>
                <dd>{num(j.credits)}</dd>
              </dl>
              <dl className="stat">
                <dt>Couldn’t read</dt>
                <dd>{num(c.failed)}</dd>
              </dl>
            </div>
          </div>
          <div className={live ? 'live' : ''} style={{ marginTop: 16 }}>
            <span
              className={`bar wide ${live ? 'live' : ''}`}
              style={{ height: 6 }}
              role="progressbar"
              aria-label="Pages read"
              aria-valuenow={c.done}
              aria-valuemin={0}
              aria-valuemax={c.total}
            >
              <i style={{ width: `${c.total ? (c.done / c.total) * 100 : 0}%` }} />
            </span>
          </div>
          {j.why === 'over_limit' && j.state === 'paused' && (
            <p className="row" style={{ marginTop: 14 }}>
              <i className="dot bad" /> You’ve reached your credit limit. Raise it and this carries on by itself.{' '}
              <A to="/spending/limits" className="link">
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
        </Card>
        <div style={{ marginTop: 14 }}>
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
            <Card pad={false} style={{ marginTop: 16 }}>
              <div className="scroll" style={{ maxHeight: 620 }}>
                <table className="grid sticky">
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
                          <td key={h} style={{ maxWidth: 320 }}>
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
            </Card>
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
                  <Fav host={looksLikeLink(i.url) ? host(i.url) : '?'} icon={i.icon} />
                  <div>
                    <div className="b cut">{i.state === 'done' ? i.title : pathOf(i.url) || i.url.replace(/^https?:\/\//, '')}</div>
                    <div className="m cut">{j.type === 'site' ? pathOf(i.url) || '/' : i.url.replace(/^https?:\/\//, '')}</div>
                  </div>
                </span>
                <span className="under cut">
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
      <div className="wrap mid">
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
void ago;
void Bar;

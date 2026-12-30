import { useEffect, useState } from 'react';
import { Bell, BellRing, Check, Eye, Pause, Play, Plus, Trash2, Workflow } from 'lucide-react';
import {
  ago,
  api,
  changed,
  go,
  host,
  looksLikeLink,
  many,
  money,
  post,
  setQuery,
  soon,
  troubleOf,
  useData,
  useQuery,
  when,
  type Problem,
  mid,
} from '../lib.ts';
import { A, Btn, Card, Dot, Empty, Fav, Field, Icon, Pick, say, Seg, Sorry, sure, Tabs, Tick, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen } from '../shell.tsx';
import { Frame } from '../frame.tsx';
import { PriceLine } from '../chart.tsx';
import { DiffList } from './products.tsx';
import { FlowList } from './automations.tsx';

const OFTEN = [
  { id: '60', name: 'Every hour' },
  { id: '360', name: 'Every 6 hours' },
  { id: '1440', name: 'Every day' },
  { id: '10080', name: 'Every week' },
];
const every = (m: number) => OFTEN.find((o) => +o.id === m)?.name ?? (m === 15 ? 'Every 15 minutes' : `Every ${m} minutes`);
export const Watching = () => {
  const q = useQuery();
  const tab = q.get('tab') ?? 'changes';
  const { data: d, problem, reload } = useData('/watching', () => 20_000);
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  const fresh = (d?.changes ?? []).filter((c: any) => !c.seen).length;
  return (
    <Screen
      title="Watching"
      acts={
        edit && (
          <>
            {fresh > 0 && tab === 'changes' && (
              <Btn
                i={Check}
                onClick={async () => {
                  await post('/changes/seen');
                  changed();
                }}
              >
                I’ve seen these
              </Btn>
            )}
            <Btn kind="main" i={Plus} to={tab === 'automations' ? '/automations/new' : '/watching/new'}>
              {tab === 'automations' ? 'New automation' : 'Watch a page'}
            </Btn>
          </>
        )
      }
    >
      <div className="wrap">
        <Tabs
          list={[
            { id: 'changes', name: 'What changed', n: fresh || undefined },
            { id: 'pages', name: 'Pages', n: d?.watches.length || undefined },
            { id: 'automations', name: 'Automations' },
            { id: 'told', name: 'Messages' },
          ]}
          on={tab}
          set={(t) => setQuery({ tab: t === 'changes' ? null : t })}
          right={<A to="/connect/alerts">Where alerts go</A>}
        />
        {tab === 'automations' ? (
          <FlowList />
        ) : tab === 'told' ? (
          <Told />
        ) : problem && !d ? (
          <Sorry p={problem} retry={reload} />
        ) : !d ? (
          <Wait tall />
        ) : tab === 'pages' ? (
          !d.watches.length ? (
            <Nothing />
          ) : (
            <div className="table" style={{ marginTop: 6 }}>
              <div className="tr th" style={{ gridTemplateColumns: W }}>
                <span>Page</span>
                <span>Tell me when</span>
                <span>Last change</span>
                <span className="end">Next look</span>
              </div>
              {d.watches.map((w: any) => (
                <a
                  key={w.id}
                  href={`/watching/${w.id}`}
                  className="tr"
                  style={{ gridTemplateColumns: W }}
                  onClick={(e) => {
                    e.preventDefault();
                    go(`/watching/${w.id}`);
                  }}
                >
                  <span className="name">
                    <Fav host={w.host} icon={w.icon} />
                    <div>
                      <div className="b cut">{w.name}</div>
                      <div className="m cut">{w.host}</div>
                    </div>
                  </span>
                  <span className="under">
                    {w.tells}
                    <span className="m s" style={{ display: 'block' }}>
                      {w.often}
                    </span>
                  </span>
                  <span className="under">
                    {w.problem ? (
                      <Dot level="bad">{w.problem.title}</Dot>
                    ) : w.last ? (
                      <>
                        <span className="cut" style={{ display: 'block' }}>
                          {w.last.title}
                        </span>
                        <span className="m s">{ago(w.last.at)}</span>
                      </>
                    ) : (
                      <span className="m">Nothing yet</span>
                    )}
                  </span>
                  <span className="end m time nw">
                    {w.state === 'on' ? soon(w.next_at) : w.state === 'paused' ? 'Paused' : w.state === 'ended' ? 'Ended' : 'Stopped'}
                  </span>
                </a>
              ))}
            </div>
          )
        ) : !d.changes.length ? (
          d.watches.length ? (
            <Empty
              i={Eye}
              title="Nothing has changed yet"
              action={
                <Btn
                  kind="line"
                  onClick={async () => {
                    let n = 0;
                    for (const w of d.watches.filter((x: any) => x.state === 'on')) if ((await post(`/watching/${w.id}/look`)).changed) n++;
                    changed();
                    say(n ? many(n, 'page') + ' changed' : 'We looked at all of them. Nothing has changed');
                  }}
                >
                  Look at all of them now
                </Btn>
              }
            >
              We’re watching {many(d.watches.length, 'page')}. Changes show up here as soon as we see them.
            </Empty>
          ) : (
            <Nothing />
          )
        ) : (
          <Days list={d.changes} />
        )}
      </div>
    </Screen>
  );
};
const W = 'minmax(0, 2fr) minmax(0, 1.3fr) minmax(0, 1.6fr) 150px';
const Nothing = () => {
  const me = useMe();
  return (
    <Empty
      i={Bell}
      title="Know when a page changes"
      action={
        me.user?.role !== 'viewer' && (
          <Btn kind="main" to="/watching/new">
            Watch a page
          </Btn>
        )
      }
    >
      Prices, stock, new jobs, new rules. Tell us what matters and we’ll only speak up about that.
    </Empty>
  );
};
const Days = ({ list }: { list: any[] }) => {
  const by = new Map<string, any[]>();
  for (const c of list) {
    const k = when(c.at).split(',')[0];
    by.set(k, [...(by.get(k) ?? []), c]);
  }
  return (
    <div className="stack" style={{ marginTop: 20, gap: 26 }}>
      {[...by].map(([k, l]) => (
        <section key={k}>
          <h2 className="m s" style={{ marginBottom: 8 }}>
            {k}
          </h2>
          <Card pad={false}>
            {l.map((c, i) => (
              <A key={c.id} to={`/watching/changes/${c.id}`} className="row">
                <div
                  className="row grow"
                  style={{
                    gap: 14,
                    padding: '14px 18px',
                    width: '100%',
                    borderBottom: i < l.length - 1 ? '1px solid var(--line)' : 0,
                    alignItems: 'flex-start',
                  }}
                >
                  <span style={{ position: 'relative' }}>
                    <Fav host={c.host} icon={c.icon} s={28} />
                    {!c.seen && (
                      <i
                        className="dot change"
                        style={{
                          position: 'absolute',
                          right: -3,
                          top: -3,
                          border: '2px solid var(--pan)',
                          width: 12,
                          height: 12,
                          borderRadius: 6,
                        }}
                      />
                    )}
                  </span>
                  <div className="grow">
                    <div className="b">{c.title}</div>
                    <div className="m s cut">
                      {c.page}, {c.host}
                    </div>
                    {c.detail.length > 1 && (
                      <div className="m s" style={{ marginTop: 4 }}>
                        {c.detail
                          .slice(1, 3)
                          .map((x: any) => x.words)
                          .join('. ')}
                      </div>
                    )}
                  </div>
                  <span className="m s nw">{when(c.at).split(', ').at(-1)}</span>
                </div>
              </A>
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
};
const Told = () => {
  const { data: d } = useData<any[]>('/notices');
  useEffect(() => {
    if (d?.some((n) => !n.seen)) void post('/notices/seen');
  }, [d]);
  return !d ? (
    <Wait tall />
  ) : !d.length ? (
    <Empty i={BellRing} title="No messages yet">
      When something changes, finishes or goes wrong, we tell you here.
    </Empty>
  ) : (
    <div className="table" style={{ marginTop: 6 }}>
      {d.map((n) => {
        const x = (
          <>
            <span>
              <span className={n.seen ? '' : 'b'}>
                {n.kind === 'failed' || n.kind === 'service' || n.kind === 'limit' ? (
                  <span className="status">
                    <i className="dot bad" />
                    {n.title}
                  </span>
                ) : (
                  n.title
                )}
              </span>
              {n.body && (
                <span className="m s" style={{ display: 'block' }}>
                  {n.body}
                </span>
              )}
            </span>
            <span className="m end nw time">{ago(n.at)}</span>
          </>
        );
        return n.link ? (
          <A key={n.id} to={n.link} className="tr">
            {x}
          </A>
        ) : (
          <div key={n.id} className="tr">
            {x}
          </div>
        );
      })}
    </div>
  );
};

const WHEN = [
  { id: 'any', name: 'Anything changes', about: 'Words, prices, details' },
  { id: 'price_drop', name: 'The price drops', about: 'By any amount' },
  { id: 'price_below', name: 'The price goes below…', about: 'You choose the amount' },
  { id: 'restock', name: 'It’s back in stock', about: 'After being sold out' },
  { id: 'new_items', name: 'Something new is added', about: 'A job, a product, an article' },
  { id: 'word', name: 'A word shows up', about: 'Like “sold out” or a name' },
  { id: 'field', name: 'One detail changes', about: 'Choose which' },
];
const Rule = ({ r, set, labels, kind }: { r: any; set: (r: any) => void; labels: string[]; kind?: string }) => {
  const list = WHEN.filter(
    (w) => (kind === 'product' || !kind ? true : !['restock'].includes(w.id)) && (w.id !== 'field' || labels.length),
  );
  return (
    <div className="cols half" style={{ gap: 10 }} role="radiogroup" aria-label="Tell me when">
      {list.map((w) => (
        <div
          key={w.id}
          className="card"
          style={{ borderColor: r.when === w.id ? 'var(--acc)' : undefined, background: r.when === w.id ? 'var(--tint)' : undefined }}
        >
          <button
            type="button"
            role="radio"
            aria-checked={r.when === w.id}
            style={{ width: '100%', padding: '12px 16px' }}
            onClick={() => set({ when: w.id, value: '', field: w.id === 'field' ? labels[0] : undefined })}
          >
            <span className="b">{w.name}</span>
            <span className="m s" style={{ display: 'block' }}>
              {w.about}
            </span>
          </button>
          {r.when === w.id && ['price_below', 'word', 'field'].includes(w.id) && (
            <div style={{ padding: '0 16px 14px' }}>
              {w.id === 'field' ? (
                <Pick
                  label="Which detail"
                  value={r.field ?? ''}
                  set={(f) => set({ ...r, field: f })}
                  list={labels.map((l) => ({ id: l, name: l }))}
                />
              ) : (
                <input
                  className="input"
                  autoFocus
                  aria-label={w.id === 'word' ? 'The word' : 'The price'}
                  placeholder={w.id === 'word' ? 'sold out' : '$120'}
                  value={r.value ?? ''}
                  onChange={(e) => set({ ...r, value: e.target.value })}
                />
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
export const WatchNew = () => {
  const q = useQuery();
  const pid = q.get('page');
  const { data: p } = useData(pid ? `/pages/${pid}` : null);
  const [urls, set] = useState(q.get('url') ?? '');
  const [r, rule] = useState<any>({ when: q.get('when') ?? 'any', value: '' });
  const [ev, often] = useState('1440');
  const [bad, fail] = useState<Problem | null>(null);
  const { data: ch } = useData('/channels');
  const links = urls.split(/[\s,]+/).filter(looksLikeLink);
  const n = pid ? 1 : links.length;
  const free =
    p?.page.sample || (links.length > 0 && links.every((l) => host(/^https?:/.test(l) ? l : `https://${l}`).endsWith('.example')));
  const cost = Math.round((30 * 1440) / +ev) * Math.max(1, n);
  const price = p?.data?.details.find((x: any) => x.key === 'price')?.data as any;
  return (
    <Screen
      path={[['Watching', '/watching']]}
      title="Watch a page"
      acts={
        <Btn
          kind="main"
          i={Bell}
          disabled={!n}
          onClick={async () => {
            fail(null);
            try {
              const x = await post('/watching', {
                ...(pid ? { pages: [pid] } : { urls: links }),
                rule: { when: r.when, ...(r.value ? { value: r.value } : {}), ...(r.field ? { field: r.field } : {}) },
                every: +ev,
              });
              changed();
              say(x.ids.length > 1 ? `Watching ${x.ids.length} pages` : 'Watching it');
              go(x.ids.length === 1 ? `/watching/${x.ids[0]}` : '/watching?tab=pages');
            } catch (e) {
              fail(troubleOf(e));
            }
          }}
        >
          Start watching
        </Btn>
      }
    >
      <div className="wrap read">
        <div className="stack wide">
          <section>
            <h2 className="sec" style={{ marginBottom: 10 }}>
              1. Which page?
            </h2>
            {pid ? (
              !p ? (
                <Wait rows={2} />
              ) : (
                <Card pad={false}>
                  <div className="row" style={{ padding: '14px 18px' }}>
                    <Fav host={p.page.host} icon={p.page.icon} s={28} />
                    <div className="grow">
                      <div className="b cut">{p.page.title}</div>
                      <div className="m s cut">{p.page.host}</div>
                    </div>
                    {price && <span className="b">{money(price.amount, price.currency)}</span>}
                    <Btn small onClick={() => go('/watching/new')}>
                      Change
                    </Btn>
                  </div>
                </Card>
              )
            ) : (
              <>
                <textarea
                  style={{ minHeight: 64 }}
                  value={urls}
                  onChange={(e) => set(e.target.value)}
                  placeholder="Paste its link. For more than one, put each on its own line."
                  aria-label="Links to watch"
                  autoFocus
                  spellCheck={false}
                />
                {links.length > 1 && (
                  <p className="m s" style={{ marginTop: 6 }}>
                    {links.length} pages, each watched on its own.
                  </p>
                )}
              </>
            )}
          </section>
          <section>
            <h2 className="sec" style={{ marginBottom: 10 }}>
              2. Tell me when
            </h2>
            <Rule r={r} set={rule} labels={(p?.data?.details ?? []).map((x: any) => x.label)} kind={p?.data?.kind} />
          </section>
          <section>
            <h2 className="sec" style={{ marginBottom: 10 }}>
              3. How often should we look?
            </h2>
            <Seg label="How often" list={OFTEN} on={ev} set={often} />
            <p className="m" style={{ marginTop: 8 }}>
              {free
                ? 'Samples are free.'
                : `Each look costs 1 credit, so about ${cost.toLocaleString('en-US')} a month. It’s free when the site tells us nothing has changed.`}
            </p>
          </section>
          <section>
            <h2 className="sec" style={{ marginBottom: 6 }}>
              Where we’ll tell you
            </h2>
            <p className="m">
              In the app
              {ch?.list.filter((c: any) => c.state === 'on').length
                ? `, and in ${ch.list
                    .filter((c: any) => c.state === 'on')
                    .map((c: any) => c.name)
                    .join(', ')}`
                : ''}
              .{' '}
              <A to="/connect/alerts" className="link">
                Add another place
              </A>
            </p>
          </section>
          <Wrong p={bad} />
        </div>
      </div>
    </Screen>
  );
};
export const WatchOne = ({ id }: { id: string }) => {
  const { data: w, problem } = useData(`/watching/${id}`);
  const [r, rule] = useState<any>(null);
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  if (problem)
    return (
      <Screen path={[['Watching', '/watching']]} title="Not here">
        <Sorry p={problem} />
      </Screen>
    );
  if (!w)
    return (
      <Screen path={[['Watching', '/watching']]} title="Opening…">
        <div className="wrap">
          <Wait tall />
        </div>
      </Screen>
    );
  const put = async (b: any, t: string) => {
    await api('PATCH', `/watching/${id}`, b);
    changed();
    say(t);
  };
  return (
    <Screen
      path={[
        ['Watching', '/watching'],
        ['Pages', '/watching?tab=pages'],
      ]}
      title={w.name}
      icon={<Fav host={w.host} icon={w.icon} s={20} />}
      acts={
        edit && (
          <>
            <Btn
              i={Trash2}
              label="Stop watching"
              onClick={async () => {
                if (await sure('Stop watching this page?', 'The page and its history stay in Pages.', 'Stop watching')) {
                  await api('DELETE', `/watching/${id}`);
                  changed();
                  go('/watching?tab=pages');
                }
              }}
            />
            {w.state === 'on' ? (
              <Btn i={Pause} onClick={() => put({ state: 'paused' }, 'Paused')}>
                Pause
              </Btn>
            ) : (
              <Btn i={Play} onClick={() => put({ state: 'on' }, 'Watching again')}>
                Start again
              </Btn>
            )}
            <Btn
              kind="main"
              i={Eye}
              onClick={async () => {
                const x = await post(`/watching/${id}/look`);
                changed();
                say(
                  x.changed ? x.title : x.problem ? 'We couldn’t read it this time' : 'Nothing has changed',
                  x.problem ? 'bad' : undefined,
                );
                if (x.change) go(`/watching/changes/${x.change}`);
              }}
            >
              Look now
            </Btn>
          </>
        )
      }
    >
      <div className="wrap">
        <div className="cols c2">
          <div className="stack" style={{ gap: 20 }}>
            {w.problem && (
              <Card>
                <span className="status">
                  <i className="dot bad" />
                  <span>
                    <b className="b">{w.problem.title}.</b> {w.problem.body}
                  </span>
                </span>
              </Card>
            )}
            {w.prices.length > 1 && (
              <Card title="Price">
                <PriceLine
                  list={w.prices}
                  currency={w.prices[0].currency}
                  below={w.rule.when === 'price_below' ? Number(w.rule.value.replace(/[^\d.]/g, '')) : undefined}
                />
              </Card>
            )}
            <Card title="What changed" pad={false} className="padhead">
              {!w.changes.length ? (
                <p className="m" style={{ padding: '0 20px 20px' }}>
                  Nothing yet. We last looked {mid(ago(w.last_at))}.
                </p>
              ) : (
                w.changes.map((c: any) => (
                  <A key={c.id} to={`/watching/changes/${c.id}`} className="kv">
                    <span className="m">{when(c.at)}</span>
                    <span className="v b">{c.title}</span>
                  </A>
                ))
              )}
            </Card>
          </div>
          <div className="stack" style={{ gap: 20 }}>
            <Card
              title="Watching for"
              right={
                edit &&
                !r && (
                  <Btn small onClick={() => rule(w.rule)}>
                    Change
                  </Btn>
                )
              }
            >
              {r ? (
                <div className="stack">
                  <div className="narrow">
                    <Rule r={r} set={rule} labels={w.labels} kind={w.kind} />
                  </div>
                  <div className="row">
                    <Btn
                      kind="main"
                      onClick={async () => {
                        await put({ rule: r }, 'Changed');
                        rule(null);
                      }}
                    >
                      Save
                    </Btn>
                    <Btn onClick={() => rule(null)}>Cancel</Btn>
                  </div>
                </div>
              ) : (
                <p>{w.tells}</p>
              )}
            </Card>
            <Card title="How often">
              {edit ? (
                <Pick
                  label="How often"
                  value={String(w.every)}
                  set={(v) => void put({ every: +v }, 'Changed')}
                  list={OFTEN.some((o) => +o.id === w.every) ? OFTEN : [...OFTEN, { id: String(w.every), name: every(w.every) }]}
                />
              ) : (
                <p>{every(w.every)}</p>
              )}
              <div style={{ marginTop: 12 }}>
                {[
                  ['Last looked', ago(w.last_at)],
                  ['Next look', w.state === 'on' ? soon(w.next_at) : 'Paused'],
                  ['Watching since', ago(w.created)],
                ].map(([a, b]) => (
                  <div key={a} className="between" style={{ padding: '6px 0' }}>
                    <span className="m">{a}</span>
                    <span>{b}</span>
                  </div>
                ))}
              </div>
            </Card>
            <Btn kind="line" to={`/pages/${w.page_id}`}>
              Open the page
            </Btn>
          </div>
        </div>
      </div>
    </Screen>
  );
};
export const ChangeScreen = ({ id }: { id: string }) => {
  const { data: c, problem } = useData(`/changes/${id}`);
  const [side, set] = useState<'before' | 'after'>('after');
  useEffect(() => {
    if (c && !c.seen) {
      const t = setTimeout(() => fetch('/api/side').then(() => 0), 0);
      return () => clearTimeout(t);
    }
  }, [c]);
  if (problem)
    return (
      <Screen path={[['Watching', '/watching']]} title="Not here">
        <Sorry p={problem} />
      </Screen>
    );
  if (!c)
    return (
      <Screen path={[['Watching', '/watching']]} title="Opening…">
        <div className="wrap">
          <Wait tall />
        </div>
      </Screen>
    );
  const now = side === 'after' ? c.after : c.before;
  const mark = side === 'after' ? c.detail.find((d: any) => d.el)?.el : null;
  const cur = c.prices.length > 1;
  return (
    <Screen
      path={[['Watching', '/watching']]}
      title={c.title}
      icon={<Fav host={c.host} icon={c.icon} s={20} />}
      acts={
        <>
          <Btn to={`/pages/${c.page_id}`}>Open page</Btn>
          {c.watch && (
            <Btn i={Bell} to={`/watching/${c.watch.id}`}>
              Alert settings
            </Btn>
          )}
        </>
      }
      fill
    >
      <div className="two">
        <Card pad={false} className="pane look">
          <div className="top" style={{ height: 52 }}>
            <Seg
              label="Which copy"
              list={[
                { id: 'before', name: 'Before' },
                { id: 'after', name: 'After' },
              ]}
              on={side}
              set={(x) => set(x as any)}
            />
            <span className="m s nw" style={{ marginLeft: 'auto', paddingRight: 8 }}>
              {now && when(now.at)}
            </span>
          </div>
          <div className="in">
            {now?.copy ? (
              <Frame key={side} src={`/api/copies/${now.id}`} mark={mark} />
            ) : (
              <Empty i={Eye} title="We don’t have a copy of how it looked" />
            )}
          </div>
        </Card>
        <Card pad={false} className="pane">
          <div className="blk">
            <p className="title" style={{ fontSize: 21, lineHeight: '28px' }}>
              {c.title}
            </p>
            <p className="m" style={{ marginTop: 4 }}>
              <A to={`/pages/${c.page_id}`}>{c.page}</A>, {mid(when(c.at))}
            </p>
          </div>
          <div className="in">
            <div className="narrowdiff">
              <DiffList list={c.detail} />
            </div>
            {cur && (
              <div className="blk" style={{ borderTop: '1px solid var(--line)' }}>
                <h2>Price so far</h2>
                <PriceLine list={c.prices} currency={c.prices[0].currency} w={440} h={200} />
              </div>
            )}
            {c.more.length > 0 && (
              <div className="blk" style={{ borderTop: '1px solid var(--line)' }}>
                <h2>Earlier changes</h2>
                {c.more.map((m: any) => (
                  <A key={m.id} to={`/watching/changes/${m.id}`} className="between">
                    <span className="cut">{m.title}</span>
                    <span className="m s nw">{ago(m.at)}</span>
                  </A>
                ))}
              </div>
            )}
          </div>
          {c.watch && (
            <div className="foot m s">
              You asked: {c.watch.tells.charAt(0).toLowerCase() + c.watch.tells.slice(1)}. {c.watch.often}.
            </div>
          )}
        </Card>
      </div>
    </Screen>
  );
};
void Icon;
void Tick;
void Workflow;
void Field;

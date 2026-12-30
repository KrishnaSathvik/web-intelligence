import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Bell, ExternalLink, FileText, Scale, Upload } from 'lucide-react';
import { ago, changed, date, go, many, money, picture, post, setQuery, troubleOf, useData, useQuery, when, mid } from '../lib.ts';
import { A, Btn, Card, Empty, Fav, Icon, Pick, Reading, say, Sorry, Tabs, Tick, useMe, Wait } from '../ui.tsx';
import { Screen } from '../shell.tsx';
import { Frame } from '../frame.tsx';
import { PriceLine } from '../chart.tsx';

export const Prices = ({ id }: { id: string }) => {
  const { data: d, problem } = useData(`/pages/${id}/prices`);
  const [sel, pick] = useState<Set<string>>(new Set());
  const me = useMe();
  if (problem)
    return (
      <Screen title="Price history">
        <Sorry p={problem} />
      </Screen>
    );
  const p = d?.prices ?? [];
  const last = p.at(-1),
    prev = p.at(-2);
  const low = p.length ? Math.min(...p.map((x: any) => x.amount)) : 0,
    high = p.length ? Math.max(...p.map((x: any) => x.amount)) : 0;
  const cur = last?.currency;
  const below = d?.watch?.rule?.when === 'price_below' ? Number(d.watch.rule.value.replace(/[^\d.]/g, '')) : undefined;
  const val = (k: string) => d.details.find((x: any) => x.key === k)?.value;
  return (
    <Screen
      path={[
        ['Pages', '/pages'],
        [d?.page.title ?? 'Page', `/pages/${id}`],
      ]}
      title="Price history"
      acts={
        d &&
        me.user?.role !== 'viewer' && (
          <>
            {sel.size > 0 && (
              <Btn i={Scale} to={`/compare/products?ids=${[id, ...sel].join(',')}`}>
                Compare {sel.size + 1}
              </Btn>
            )}
            <Btn kind="main" i={Bell} to={d.watch ? `/watching/${d.watch.id}` : `/watching/new?page=${id}&when=price_drop`}>
              {d.watch ? 'Change alert' : 'Tell me when it drops'}
            </Btn>
          </>
        )
      }
    >
      <div className="wrap">
        {!d ? (
          <Wait tall />
        ) : !last ? (
          <Empty i={FileText} title="This page doesn’t show a price">
            We can only keep a history for pages with one main price.
          </Empty>
        ) : (
          <>
            <div className="cols c2">
              <Card>
                <div className="between" style={{ alignItems: 'flex-start', marginBottom: 14 }}>
                  <div>
                    <p className="m">{d.page.title}</p>
                    <p className="big">{money(last.amount, cur)}</p>
                    {prev ? (
                      <p className="row" style={{ gap: 6 }}>
                        <Icon i={last.amount < prev.amount ? ArrowDown : ArrowUp} s={14} />
                        {money(Math.abs(last.amount - prev.amount), cur)} {last.amount < prev.amount ? 'less' : 'more'} than before{' '}
                        <span className="m">since {date(last.at)}</span>
                      </p>
                    ) : (
                      <p className="m">The same since we first looked, {mid(ago(d.first))}</p>
                    )}
                  </div>
                  {d.image && (
                    <img
                      src={picture(d.image)}
                      alt=""
                      style={{ width: 84, height: 84, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--line)' }}
                    />
                  )}
                </div>
                {p.length > 1 ? (
                  <PriceLine list={p} currency={cur} below={below} />
                ) : (
                  <div style={{ padding: '26px 0', borderTop: '1px solid var(--line)' }}>
                    <p className="b">The line starts here</p>
                    <p className="m">
                      {d.watch
                        ? `We look ${d.watch.often.toLowerCase()}. The first change shows up on this chart.`
                        : 'Watch this page and every change in price shows up on this chart.'}
                    </p>
                  </div>
                )}
              </Card>
              <div className="stack" style={{ gap: 20 }}>
                <Card title="At a glance">
                  {[
                    ['Lowest we saw', money(low, cur)],
                    ['Highest we saw', money(high, cur)],
                    ...(val('price_before') ? [['The shop says it was', val('price_before')]] : []),
                    ['In stock', val('in_stock') ?? 'It doesn’t say'],
                    ['Times we looked', String(d.looks)],
                  ].map(([a, b]) => (
                    <div key={a} className="between" style={{ padding: '7px 0' }}>
                      <span className="m">{a}</span>
                      <span className="b">{b}</span>
                    </div>
                  ))}
                  {low === last.amount && p.length > 1 && <p style={{ marginTop: 8 }}>This is the lowest price we’ve seen.</p>}
                </Card>
                <Card title="Changes">
                  {p.length < 2 ? (
                    <p className="m">None yet.</p>
                  ) : (
                    [...p]
                      .reverse()
                      .slice(0, 6)
                      .map((x: any, i: number, l: any[]) => (
                        <div key={x.at} className="between" style={{ padding: '7px 0' }}>
                          <span className="m">{when(x.at)}</span>
                          <span>
                            {l[i + 1] ? (
                              <>
                                <span className="m">{money(l[i + 1].amount, cur)} to </span>
                                {money(x.amount, cur)}
                              </>
                            ) : (
                              <>
                                {money(x.amount, cur)}
                                <span className="m"> first seen</span>
                              </>
                            )}
                          </span>
                        </div>
                      ))
                  )}
                </Card>
              </div>
            </div>
            {d.same.length > 0 && (
              <section style={{ marginTop: 30 }}>
                <h2 className="sec">Is it cheaper somewhere else?</h2>
                <p className="m" style={{ marginBottom: 8 }}>
                  Choose the same thing from other shops you’ve read, and compare them.
                </p>
                <div className="table slim">
                  {d.same.slice(0, 12).map((x: any) => (
                    <div key={x.id} className="tr" style={{ gridTemplateColumns: '18px 1fr auto' }}>
                      <Tick
                        label={`Compare with ${x.title}`}
                        on={sel.has(x.id)}
                        set={(v) =>
                          pick((s) => {
                            const n = new Set(s);
                            if (v) n.add(x.id);
                            else n.delete(x.id);
                            return n;
                          })
                        }
                      />
                      <span className="row">
                        <Fav host={x.host} icon={x.icon} s={20} />
                        <A to={`/pages/${x.id}`} className="cut">
                          {x.title}
                        </A>
                        <span className="m s cut">{x.host}</span>
                      </span>
                      <span className="m">{x.inside}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </Screen>
  );
};
const One = ({ id, got }: { id: string; got: (id: string, d: any) => void }) => {
  const { data } = useData(`/pages/${id}`);
  if (data) queueMicrotask(() => got(id, data));
  return null;
};
export const SameItem = () => {
  const q = useQuery();
  const ids = (q.get('ids') ?? '').split(',').filter(Boolean).slice(0, 6);
  const [all, set] = useState<Record<string, any>>({});
  const got = (id: string, d: any) => {
    if (all[id] !== d) set((o) => (o[id] === d ? o : { ...o, [id]: d }));
  };
  const l = ids.map((i) => all[i]).filter(Boolean);
  const v = (d: any, k: string) => d.data?.details.find((x: any) => x.key === k);
  const price = (d: any) => v(d, 'price')?.data as any;
  const priced = l.filter(price);
  const same = new Set(priced.map((d) => price(d).currency)).size === 1;
  const best = same && priced.length > 1 ? priced.reduce((a, b) => (price(b).amount < price(a).amount ? b : a)) : null;
  const keys = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of l)
      for (const x of d.data?.details ?? [])
        if (!['name', 'price', 'length', 'price_before', 'discount'].includes(x.key)) m.set(x.key, x.label);
    return [...m];
  }, [l.length]); // eslint-disable-line
  return (
    <Screen path={[['Pages', '/pages']]} title="Compare prices">
      {ids.map((i) => (
        <One key={i} id={i} got={got} />
      ))}
      <div className="wrap">
        {ids.length < 2 ? (
          <Empty
            i={Scale}
            title="Choose two or more products"
            action={
              <Btn kind="main" to="/pages?type=products">
                See your products
              </Btn>
            }
          >
            Tick them in Pages, then press Compare prices.
          </Empty>
        ) : l.length < ids.length ? (
          <Wait tall />
        ) : (
          <>
            {best && (
              <p className="lead" style={{ marginBottom: 18 }}>
                <b className="b">{best.page.host}</b> is cheapest at <b className="b">{v(best, 'price').value}</b>
                {priced.length > 1 && (
                  <span className="m">
                    , {money(Math.max(...priced.map((d) => price(d).amount)) - price(best).amount, price(best).currency)} less than the most
                    expensive
                  </span>
                )}
                .
              </p>
            )}
            {!same && priced.length > 1 && (
              <p className="m" style={{ marginBottom: 18 }}>
                These are in different currencies, so we don’t pick a cheapest.
              </p>
            )}
            <Card pad={false}>
              <div className="scroll">
                <table className="grid">
                  <thead>
                    <tr>
                      <th />
                      {l.map((d) => (
                        <th key={d.page.id} style={{ minWidth: 190, whiteSpace: 'normal' }}>
                          <div style={{ padding: '6px 0' }}>
                            {d.data.image && (
                              <img
                                src={picture(d.data.image)}
                                alt=""
                                style={{
                                  width: 84,
                                  height: 84,
                                  objectFit: 'cover',
                                  borderRadius: 10,
                                  border: '1px solid var(--line)',
                                  marginBottom: 10,
                                }}
                              />
                            )}
                            <A to={`/pages/${d.page.id}`}>
                              <b className="b" style={{ color: 'var(--ink)', fontSize: 14 }}>
                                {d.page.title}
                              </b>
                            </A>
                            <div className="row" style={{ gap: 6, marginTop: 4 }}>
                              <Fav host={d.page.host} icon={d.page.icon} s={16} />
                              {d.page.host}
                            </div>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="m">Price</td>
                      {l.map((d) => (
                        <td key={d.page.id} style={{ background: d === best ? 'var(--tint)' : undefined }}>
                          <b className="b" style={{ fontSize: 16 }}>
                            {v(d, 'price')?.value ?? 'Not shown'}
                          </b>
                          {v(d, 'price_before') && (
                            <span className="m" style={{ textDecoration: 'line-through', marginLeft: 8 }}>
                              {v(d, 'price_before').value}
                            </span>
                          )}
                          {d === best && <div className="link s">Cheapest</div>}
                        </td>
                      ))}
                    </tr>
                    {keys.map(([k, n]) => (
                      <tr key={k}>
                        <td className="m nw">{n}</td>
                        {l.map((d) => (
                          <td key={d.page.id}>{v(d, k)?.value ?? <span className="m">It doesn’t say</span>}</td>
                        ))}
                      </tr>
                    ))}
                    <tr>
                      <td className="m">Last read</td>
                      {l.map((d) => (
                        <td key={d.page.id} className="m">
                          {ago(d.page.read_at)}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>
            <p className="m s" style={{ marginTop: 12 }}>
              Prices don’t include delivery or tax unless the shop says so.
            </p>
          </>
        )}
      </div>
    </Screen>
  );
};

const KIND: Record<string, string> = {
  price: 'Price',
  stock: 'Stock',
  added: 'New',
  removed: 'Gone',
  detail: 'Changed',
  item: 'Changed',
  text: 'Wording',
  look: 'Look',
};
export const DiffList = ({ list }: { list: any[] }) => (
  <div className="diff">
    {list.map((c, i) => (
      <div key={i}>
        <span>
          <span className="b">{c.label}</span>
          <span className="m s" style={{ display: 'block' }}>
            {KIND[c.kind]}
          </span>
        </span>
        {c.before && c.after ? (
          <>
            <span className="was">{c.before}</span>
            <span className="now">{c.after}</span>
          </>
        ) : (
          <span style={{ gridColumn: '2 / -1' }}>
            {c.before ? <span className="was">{c.before}</span> : c.after ? <span className="now prompt">{c.after}</span> : c.words}
          </span>
        )}
      </div>
    ))}
  </div>
);
/** Two versions of a page, two pages, or two files, side by side. */
export const CompareScreen = () => {
  const q = useQuery();
  const { data: d, problem } = useData(`/compare?a=${q.get('a')}&b=${q.get('b')}`);
  const [tab, set] = useState('changes');
  if (problem)
    return (
      <Screen title="Compare">
        <Sorry p={problem} />
      </Screen>
    );
  if (!d)
    return (
      <Screen title="Comparing…">
        <div className="wrap">
          <Wait tall />
        </div>
      </Screen>
    );
  const same = d.a.page === d.b.page;
  return (
    <Screen
      path={[['Pages', '/pages'], ...(same ? [[d.b.title, `/pages/${d.b.page}`] as [string, string]] : [])]}
      title={same ? 'What changed' : 'Compare'}
    >
      <div className="wrap">
        <div className="cols half" style={{ marginBottom: 14 }}>
          {[d.a, d.b].map((x: any, i: number) => (
            <Card key={i} pad={false}>
              <div className="row" style={{ padding: '14px 18px' }}>
                <Fav host={x.host} icon={x.icon} />
                <div className="grow">
                  <div className="b cut">{x.title}</div>
                  <div className="m s">
                    {same ? (i ? 'After' : 'Before') : i ? 'Second' : 'First'}, {mid(when(x.at))}
                  </div>
                </div>
                <Btn small to={`/pages/${x.page}?v=${x.id}`}>
                  Open
                </Btn>
              </div>
            </Card>
          ))}
        </div>
        <Tabs
          list={[
            { id: 'changes', name: 'Differences' },
            { id: 'side', name: 'Side by side' },
          ]}
          on={tab}
          set={set}
          right={many(d.changes.length, 'difference')}
        />
        {tab === 'side' ? (
          <div className="cols half" style={{ marginTop: 16 }}>
            {[d.a, d.b].map((x: any, i: number) => (
              <Card key={i}>
                <Reading text={x.text} max={30_000} />
              </Card>
            ))}
          </div>
        ) : !d.changes.length ? (
          <Empty i={Scale} title="They’re the same">
            We didn’t find a single difference in the words, prices or details.
          </Empty>
        ) : (
          <Card pad={false} style={{ marginTop: 16 }}>
            <DiffList list={d.changes} />
          </Card>
        )}
      </div>
    </Screen>
  );
};
export const FilesCompare = () => {
  const q = useQuery();
  const { data: d } = useData('/pages?type=files');
  const [a, setA] = useState(q.get('a') ?? '');
  const [b, setB] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const [side, to] = useState<'a' | 'b'>('a');
  const l = d?.pages ?? [];
  const list = (x: string) => [...(x ? [] : [{ id: '', name: 'Choose a file' }]), ...l.map((p: any) => ({ id: p.id, name: p.title }))];
  return (
    <Screen
      path={[
        ['Pages', '/pages'],
        ['Files', '/pages?type=files'],
      ]}
      title="Compare two files"
      acts={
        <Btn
          kind="main"
          disabled={!a || !b || a === b}
          onClick={async () => {
            const v = (i: string) =>
              fetch(`/api/pages/${i}`)
                .then((r) => r.json())
                .then((x) => x.version.id);
            go(`/compare?a=${await v(a)}&b=${await v(b)}`);
          }}
        >
          Compare
        </Btn>
      }
    >
      <div className="wrap read">
        <h2 className="title" style={{ margin: '12px 0 6px' }}>
          Which two files?
        </h2>
        <p className="m" style={{ marginBottom: 20 }}>
          Good for two versions of a contract, a price list or a report. We show every line that’s different.
        </p>
        {!d ? (
          <Wait />
        ) : (
          (['a', 'b'] as const).map((k) => (
            <div key={k} className="row" style={{ marginBottom: 12 }}>
              <span className="grow">
                <Pick
                  label={k === 'a' ? 'First file' : 'Second file'}
                  value={k === 'a' ? a : b}
                  set={k === 'a' ? setA : setB}
                  list={list(k === 'a' ? a : b)}
                />
              </span>
              <Btn
                kind="line"
                i={Upload}
                onClick={() => {
                  to(k);
                  file.current?.click();
                }}
              >
                Add a file
              </Btn>
            </div>
          ))
        )}
        <input
          ref={file}
          type="file"
          hidden
          aria-label="Add a file"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const x = new FormData();
            x.append('file', f);
            try {
              const r = await post('/files', x);
              changed();
              (side === 'a' ? setA : setB)(r.id);
            } catch (y) {
              say(troubleOf(y).title, 'bad');
            } finally {
              e.target.value = '';
            }
          }}
        />
      </div>
    </Screen>
  );
};
void ExternalLink;
void setQuery;
void Frame;

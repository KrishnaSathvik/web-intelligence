import { useMemo, useState } from 'react';
import { Bell, FileText, Scale } from 'lucide-react';
import { ago, date, many, money, picture, useData, useQuery, when, mid } from '../lib.ts';
import { A, Btn, Card, Empty, Fav, Reading, Sorry, Tabs, Thumb, Tick, useMe, Wait } from '../ui.tsx';
import { Screen } from '../shell.tsx';
import { Pins } from '../visuals.tsx';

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
      title={last ? money(last.amount, cur) : 'Price history'}
      soft={
        last && prev
          ? low === last.amount && p.length > 1
            ? 'the lowest so far'
            : `${last.amount < prev.amount ? 'down' : 'up'} from ${money(prev.amount, cur)}`
          : last
            ? 'since we first looked'
            : undefined
      }
      label="Price history"
      most="xl"
      under={
        d && (
          <p className="m" style={{ marginTop: 14 }}>
            Price history of {d.page.title},{' '}
            {prev ? `${prev && last.amount < prev.amount ? 'down' : 'up'} since ${date(last.at)}` : `first seen ${mid(ago(d.first))}`}
          </p>
        )
      }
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
      <div>
        {!d ? (
          <Wait tall />
        ) : !last ? (
          <Empty i={FileText} title="This page doesn’t show a price">
            We can only keep a history for pages with one main price.
          </Empty>
        ) : (
          <>
            {p.length > 1 ? (
              <Pins list={p.map((x: any) => ({ ...x, image: d.image }))} currency={cur} below={below} />
            ) : (
              <Card className="row" style={{ gap: 22 }}>
                <Thumb image={d.image} host={d.page.host} icon={d.page.icon} s={96} />
                <div>
                  <h2 className="sec">The line starts here</h2>
                  <p className="m" style={{ marginTop: 6 }}>
                    {d.watch
                      ? `We look ${d.watch.often.toLowerCase()}. The first change shows up on this chart.`
                      : 'Watch this page and every change in price shows up on this chart.'}
                  </p>
                </div>
              </Card>
            )}
            <div className="cols half" style={{ gap: 12, marginTop: 26 }}>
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
            {d.same.length > 0 && (
              <section style={{ marginTop: 44 }}>
                <h2 className="sec">Is it cheaper somewhere else?</h2>
                <p className="m" style={{ marginBottom: 8 }}>
                  Choose the same thing from other shops you’ve read, and compare them.
                </p>
                <div className="table slim">
                  {d.same.slice(0, 12).map((x: any) => (
                    <div key={x.id} className="tr ticks" style={{ gridTemplateColumns: '22px minmax(0,1fr) auto' }}>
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
                        <Fav host={x.host} icon={x.icon} s={30} />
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
  // A low price is no use when it's sold out, so name the cheapest one they can buy.
  const out = (d: any) => /^no\b|sold out|out of stock/i.test(String(v(d, 'in_stock')?.value ?? v(d, 'stock')?.value ?? ''));
  const low = (x: any[]) => x.reduce((a, b) => (price(b).amount < price(a).amount ? b : a));
  const have = priced.filter((d) => !out(d));
  const best = same && priced.length > 1 && have.length ? low(have) : null;
  const gone = best && low(priced) !== best ? low(priced) : null;
  const keys = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of l)
      for (const x of d.data?.details ?? [])
        if (!['name', 'price', 'length', 'price_before', 'discount'].includes(x.key)) m.set(x.key, x.label);
    return [...m];
  }, [l.length]); // eslint-disable-line
  return (
    <Screen
      path={[['Pages', '/pages']]}
      label="Compare prices"
      title={best ? `${v(best, 'price').value}` : 'Compare prices'}
      soft={best ? `at ${best.page.host}` : 'side by side'}
      most="xl"
      under={
        best && (
          <p className="lead m" style={{ marginTop: 16, maxWidth: 640 }}>
            The cheapest you can buy
            {gone
              ? `. ${gone.page.host} asks ${v(gone, 'price').value}, but it’s sold out there`
              : `, ${money(Math.max(...priced.map((d) => price(d).amount)) - price(best).amount, price(best).currency)} less than the most expensive`}
            .
          </p>
        )
      }
    >
      {ids.map((i) => (
        <One key={i} id={i} got={got} />
      ))}
      <div>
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
            {!same && priced.length > 1 && (
              <p className="m" style={{ marginBottom: 18 }}>
                These are in different currencies, so we don’t pick a cheapest.
              </p>
            )}
            <div>
              <div className="scroll">
                <table className="grid">
                  <thead>
                    <tr>
                      <th />
                      {l.map((d) => (
                        <th key={d.page.id} style={{ minWidth: 200, whiteSpace: 'normal' }}>
                          <div style={{ padding: '6px 0' }}>
                            {!d.data.image ? (
                              <div className="nopic" style={{ width: '100%', maxWidth: 240, height: 180, marginBottom: 14 }}>
                                <Fav host={d.page.host} icon={d.page.icon} s={56} />
                              </div>
                            ) : (
                              <img
                                src={picture(d.data.image)}
                                alt=""
                                style={{
                                  width: '100%',
                                  maxWidth: 240,
                                  height: 180,
                                  objectFit: 'cover',
                                  borderRadius: 20,
                                  marginBottom: 14,
                                }}
                              />
                            )}
                            <A to={`/pages/${d.page.id}`}>
                              <b className="b" style={{ color: 'var(--ink)', fontSize: 17 }}>
                                {d.page.title}
                              </b>
                            </A>
                            <div className="row" style={{ gap: 6, marginTop: 4 }}>
                              <Fav host={d.page.host} icon={d.page.icon} s={22} />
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
                        <td
                          key={d.page.id}
                          style={d === best ? { background: 'var(--tint)', borderRadius: 20, paddingLeft: 18 } : undefined}
                        >
                          <b style={{ fontSize: 30, fontWeight: 350, letterSpacing: '-.05em' }}>{v(d, 'price')?.value ?? 'Not shown'}</b>
                          {v(d, 'price_before') && (
                            <span className="m" style={{ textDecoration: 'line-through', marginLeft: 8 }}>
                              {v(d, 'price_before').value}
                            </span>
                          )}
                          {d === best && (
                            <div className="s" style={{ color: 'var(--hot)' }}>
                              {gone ? 'Cheapest in stock' : 'Cheapest'}
                            </div>
                          )}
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
            </div>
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
export const DiffList = ({ list }: { list: any[] }) => {
  // When only the words differ, saying "Wording" on every line helps nobody.
  const words = list.length > 1 && list.every((c) => c.label === 'Text' && !['added', 'removed'].includes(c.kind));
  return (
    <div className={`diff ${words ? 'words' : ''}`}>
      {list.map((c, i) => (
        <div key={i}>
          {!words && (
            <span>
              <span className="b">{c.label === 'Text' ? 'Wording' : c.label}</span>
              {['added', 'removed'].includes(c.kind) && (
                <span className="m s" style={{ display: 'block' }}>
                  {KIND[c.kind]}
                </span>
              )}
            </span>
          )}
          {c.before && c.after ? (
            <>
              <span className="was">{c.before}</span>
              <span className="now">{c.after}</span>
            </>
          ) : (
            <span style={{ gridColumn: `${words ? 1 : 2} / -1` }}>
              {c.before ? <span className="was">{c.before}</span> : c.after ? <span className="now prompt">{c.after}</span> : c.words}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};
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
        <Wait tall />
      </Screen>
    );
  const same = d.a.page === d.b.page;
  return (
    <Screen
      path={[['Pages', '/pages'], ...(same ? [[d.b.title, `/pages/${d.b.page}`] as [string, string]] : [])]}
      title={d.changes.length ? many(d.changes.length, 'difference') : 'No differences'}
      soft={same ? 'since the version before' : 'between these two'}
      label={same ? 'What changed' : 'Compare'}
    >
      <div>
        <div className="cols half" style={{ marginBottom: 14 }}>
          {[d.a, d.b].map((x: any, i: number) => (
            <Card key={i} pad={false}>
              <div className="row" style={{ padding: '16px 18px', gap: 16 }}>
                <Fav host={x.host} icon={x.icon} s={44} />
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
          right=""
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
          <div style={{ marginTop: 10 }}>
            <DiffList list={d.changes} />
          </div>
        )}
      </div>
    </Screen>
  );
};

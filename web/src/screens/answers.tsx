import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Check,
  CircleAlert,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Scale,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { ago, api, changed, copyText, go, many, num, post, troubleOf, useData, useQuery, type Problem, mid } from '../lib.ts';
import { A, Btn, Card, Empty, Fav, Icon, Menu, Pick, Reading, say, Seg, Sorry, sure, Tile, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen, sideNow } from '../shell.tsx';
import { Frame } from '../frame.tsx';
import { SOURCES } from './search.tsx';

export const AskForm = ({
  q = '',
  source = '',
  collection,
  auto,
  big,
}: {
  q?: string;
  source?: string;
  collection?: string;
  auto?: boolean;
  big?: boolean;
}) => {
  const [v, set] = useState(q);
  const [mode, how] = useState('quick');
  const { data: s } = useData(collection ? null : '/sources');
  const [src, from] = useState(source);
  const where = src || (s?.web ? 'web' : 'wikipedia');
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  const [ai, setAi] = useState<boolean | null>(sideNow()?.ai ?? null);
  useEffect(() => {
    if (ai === null) {
      const t = setInterval(() => {
        const x = sideNow();
        if (x) {
          setAi(x.ai);
          clearInterval(t);
        }
      }, 200);
      return () => clearInterval(t);
    }
  }, [ai]);
  const run = async () => {
    if (v.trim().length < 2) return fail({ reason: '', title: 'Type your question', body: '' });
    wait(true);
    fail(null);
    try {
      const r = await post('/answers', { question: v, mode, collection, source: collection ? undefined : where });
      changed();
      go(`/answers/${r.id}`);
    } catch (e) {
      fail(troubleOf(e));
      wait(false);
    }
  };
  void auto;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run();
      }}
    >
      <Card pad={false} style={{ boxShadow: 'var(--shade)' }}>
        <textarea
          value={v}
          onChange={(e) => set(e.target.value)}
          placeholder={collection ? 'Ask something about these pages' : 'Ask anything'}
          aria-label="Your question"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void run();
            }
          }}
          style={{
            border: 0,
            boxShadow: 'none',
            background: 'none',
            fontSize: 16,
            lineHeight: '26px',
            padding: '16px 18px',
            minHeight: big ? 96 : 76,
            resize: 'none',
          }}
        />
        <div className="between" style={{ padding: '0 12px 12px 14px', flexWrap: 'wrap', gap: 10 }}>
          <span className="row wrap" style={{ gap: 8 }}>
            {!collection && (
              <span style={{ width: 176 }}>
                <Pick label="Where to look" value={where} set={from} list={SOURCES} />
              </span>
            )}
            <Seg
              label="How far to look"
              list={[
                { id: 'quick', name: 'Quick' },
                { id: 'deep', name: 'In depth' },
              ]}
              on={mode}
              set={how}
            />
          </span>
          <span className="row">
            <span className="m s nw">{collection ? '1 credit' : `Up to ${mode === 'deep' ? 30 : 8} credits`}</span>
            <Btn kind="main" type="submit" after={ArrowRight} busy={busy}>
              Ask
            </Btn>
          </span>
        </div>
      </Card>
      <div style={{ marginTop: 10 }}>
        <Wrong p={bad} />
      </div>
      {ai === false && (
        <p className="m" style={{ marginTop: 12, maxWidth: 640 }}>
          Without an AI model we can’t write the answer, so you’ll get the parts of each page that come closest.{' '}
          <A to="/connect/services" className="link">
            Connect a model
          </A>
        </p>
      )}
    </form>
  );
};
export const AskNew = () => {
  const q = useQuery();
  return (
    <Screen path={[['Answers', '/answers']]} title="Ask a question">
      <div className="wrap read">
        <h2 className="title" style={{ margin: '12px 0 16px' }}>
          What do you want to know?
        </h2>
        <AskForm q={q.get('q') ?? ''} source={q.get('source') ?? ''} big />
        <p className="m" style={{ marginTop: 18 }}>
          We find pages, read them, and show you which page each part came from.
        </p>
      </div>
    </Screen>
  );
};
export const Answers = () => {
  const { data: d, problem, reload } = useData<any[]>('/answers', (l) => (l.some((a) => a.state === 'running') ? 1500 : false));
  const me = useMe();
  return (
    <Screen
      title="Answers"
      acts={
        me.user?.role !== 'viewer' && (
          <Btn kind="main" i={MessageCircle} to="/answers/new">
            Ask a question
          </Btn>
        )
      }
    >
      <div className="wrap mid">
        {problem ? (
          <Sorry p={problem} retry={reload} />
        ) : !d ? (
          <Wait tall />
        ) : !d.length ? (
          <Empty
            i={MessageCircle}
            title="No answers yet"
            action={
              <Btn kind="main" to="/answers/new">
                Ask a question
              </Btn>
            }
          >
            Ask something, and get an answer you can check: every part points at the page it came from.
          </Empty>
        ) : (
          <div className="table">
            {d.map((a) => (
              <A key={a.id} to={`/answers/${a.id}`} className="tr">
                <span className="name" style={{ gridColumn: 1 }}>
                  <Tile i={MessageCircle} />
                  <div>
                    <div className="b cut">{a.question}</div>
                    <div className="m cut">
                      {a.state === 'running'
                        ? 'Working on it…'
                        : a.state === 'failed'
                          ? 'Didn’t finish'
                          : a.state === 'stopped'
                            ? 'You stopped it'
                            : a.answer || (a.kind === 'nothing' ? 'Nothing found' : `The closest parts of ${many(a.read, 'page')}`)}
                    </div>
                  </div>
                </span>
                <span className="m end time nw">{ago(a.at)}</span>
              </A>
            ))}
          </div>
        )}
      </div>
    </Screen>
  );
};

const Cite = ({ n, on, set }: { n: number; on: number; set: (n: number) => void }) => (
  <button type="button" className={`cite ${on === n ? 'on' : ''}`} onClick={() => set(n)} aria-label={`Source ${n}`}>
    {n}
  </button>
);
const Running = ({ a, id }: { a: any; id: string }) => {
  const read = a.sources.filter((s: any) => s.state === 'read').length;
  return (
    <div className="wrap read">
      <h2 className="title">{a.question}</h2>
      <p className="m" style={{ margin: '4px 0 26px' }}>
        {a.mode === 'deep' ? 'This can take a few minutes. You can leave and come back.' : 'This usually takes under a minute.'}
      </p>
      <ul className="steps">
        {a.steps.map((s: any, i: number) => (
          <li key={i}>
            <span className={`n ${s.state}`}>
              {s.state === 'working' ? (
                <span className="spin" style={{ width: 12, height: 12 }} />
              ) : s.state === 'failed' ? (
                <Icon i={CircleAlert} s={14} />
              ) : (
                <Icon i={Check} s={13} />
              )}
            </span>
            <div>
              <div className="b">{s.what}</div>
              {s.note && <div className="m">{s.note}</div>}
              {s.what === 'Read the pages' && (
                <div style={{ marginTop: 10 }}>
                  {a.sources.slice(0, 24).map((x: any) => (
                    <div key={x.n + x.url} className="row" style={{ minHeight: 34 }}>
                      <Fav host={x.host} icon={x.icon} s={18} />
                      <span className={`cut grow ${x.state === 'waiting' ? 'm' : ''}`}>{x.title}</span>
                      <span className="m s nw">
                        {x.state === 'read'
                          ? 'Read'
                          : x.state === 'reading'
                            ? 'Reading…'
                            : x.state === 'failed'
                              ? (x.why ?? 'Skipped')
                              : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="row" style={{ marginTop: 10 }}>
        <Btn
          kind="line"
          i={Square}
          onClick={async () => {
            await post(`/answers/${id}/stop`);
            changed();
          }}
        >
          Stop
        </Btn>
        <span className="m s">
          {read ? `${many(read, 'page')} read, ` : ''}
          {many(a.credits, 'credit')} so far
        </span>
      </div>
    </div>
  );
};
export const Answer = ({ id }: { id: string }) => {
  const { data: a, problem } = useData(`/answers/${id}`, (x) => (x.state === 'running' ? 600 : false));
  const [on, set] = useState(0);
  const [v, put] = useState('');
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  useEffect(() => {
    set(0);
    put('');
  }, [id]);
  const b = a?.body;
  useEffect(() => {
    if (b && !on) set(b.main_source || a.sources[0]?.n || 0);
  }, [b]); // eslint-disable-line
  const crumbs: [string, string][] = a?.collection ? [[a.collection.name, `/collections/${a.collection.id}`]] : [['Answers', '/answers']];
  if (problem && !a)
    return (
      <Screen path={crumbs} title="Not here">
        <Sorry p={problem} />
      </Screen>
    );
  if (!a)
    return (
      <Screen path={crumbs} title="Opening…">
        <div className="wrap read">
          <Wait />
        </div>
      </Screen>
    );
  const again = async (q = a.question) => {
    wait(true);
    fail(null);
    try {
      const r = await post('/answers', {
        question: q,
        mode: 'quick',
        collection: a.collection_id ?? undefined,
        source: a.collection_id ? undefined : sideNow()?.search ? 'web' : 'wikipedia',
        parent: q === a.question ? undefined : id,
      });
      changed();
      go(`/answers/${r.id}`);
    } catch (e) {
      fail(troubleOf(e));
    } finally {
      wait(false);
    }
  };
  const del = {
    name: 'Delete',
    i: Trash2,
    bad: true,
    do: async () => {
      if (await sure('Delete this answer?', 'The pages it read stay in Pages.')) {
        await api('DELETE', `/answers/${id}`);
        changed();
        go('/answers');
      }
    },
  };
  if (a.state === 'running')
    return (
      <Screen path={crumbs} title={a.question}>
        <Running a={a} id={id} />
      </Screen>
    );
  if (a.state === 'failed' || a.state === 'stopped')
    return (
      <Screen
        path={crumbs}
        title={a.question}
        acts={
          edit && (
            <Menu label="More" list={[del]}>
              More
            </Menu>
          )
        }
      >
        <Sorry
          p={{ reason: a.why, title: a.words?.title ?? 'It didn’t finish', body: b?.detail ?? a.words?.body ?? '' }}
          retry={edit ? () => again() : undefined}
        />
      </Screen>
    );
  const good = a.sources.filter((s: any) => s.state === 'read');
  const lost = a.sources.filter((s: any) => s.state !== 'read');
  const cur = a.sources.find((s: any) => s.n === on);
  const text =
    b.kind === 'answer'
      ? [b.answer, ...b.sections.map((s: any) => `${s.title}\n${s.text}`), ...good.map((s: any) => `[${s.n}] ${s.title}, ${s.url}`)].join(
          '\n\n',
        )
      : good.map((s: any) => `${s.title}\n${s.url}\n${s.bits?.map((x: any) => x.text).join('\n')}`).join('\n\n');
  const old = (n: number) => !!b.disagree?.length && b.disagree.some((d: any) => d.sides.some((x: any) => x.source === n));
  const c = (l: number[]): ReactNode => l.map((n) => <Cite key={n} n={n} on={on} set={set} />);
  if (b.kind === 'nothing')
    return (
      <Screen
        path={crumbs}
        title={a.question}
        acts={
          edit && (
            <Menu label="More" list={[del]}>
              More
            </Menu>
          )
        }
      >
        <Empty
          i={MessageCircle}
          title="We couldn’t find anything about this"
          action={
            edit && (
              <Btn
                kind="main"
                to={a.collection_id ? `/collections/${a.collection_id}/ask` : `/answers/new?q=${encodeURIComponent(a.question)}`}
              >
                Ask it another way
              </Btn>
            )
          }
        >
          {a.collection_id
            ? 'None of the pages in this collection mention it. Try other words, or add more pages.'
            : lost.length
              ? `We found ${many(lost.length, 'page')}, but none of them could be read.`
              : 'Try fewer or different words.'}
        </Empty>
      </Screen>
    );
  return (
    <Screen
      path={crumbs}
      title={a.question}
      acts={
        <>
          <Btn i={Download} href={`/api/answers/${id}/export`} save>
            Export
          </Btn>
          <Btn
            i={Copy}
            onClick={async () => {
              await copyText(text);
              say('Copied');
            }}
          >
            Copy
          </Btn>
          {edit && (
            <Menu label="More" list={[del]}>
              More
            </Menu>
          )}
        </>
      }
      fill
    >
      <div className="answer">
        <div className="text">
          <div className="inner">
            {a.thread.map((t: any) => (
              <A key={t.id} to={`/answers/${t.id}`} className="card pad">
                <div className="b">{t.question}</div>
                <div className="m cut">{t.answer}</div>
              </A>
            ))}
            <p className="title" style={{ marginTop: a.thread.length ? 20 : 0 }}>
              {a.question}
            </p>
            <p className="m" style={{ margin: '4px 0 20px' }}>
              Asked {mid(ago(a.at))}. We read {many(good.length, 'page')}. {a.credits ? `${many(a.credits, 'credit')}.` : 'Free.'}
            </p>
            {b.kind === 'closest' ? (
              <>
                <Card style={{ marginBottom: 22 }}>
                  <div className="row wrap">
                    <Icon i={Sparkles} c="m" />
                    <span className="grow">
                      These are the closest parts of each page. Connect an AI model and we’ll write one answer from them.
                    </span>
                    {me.user?.role === 'owner' && (
                      <Btn kind="line" to="/connect/services">
                        Connect a model
                      </Btn>
                    )}
                  </div>
                </Card>
                {good.map((s: any) => (
                  <section key={s.n} style={{ marginBottom: 26 }}>
                    <div className="row">
                      <Fav host={s.host} icon={s.icon} s={20} />
                      <b className="b cut">{s.title}</b>
                      {c([s.n])}
                    </div>
                    {s.bits?.length ? (
                      s.bits.slice(0, 2).map((x: any, i: number) => (
                        <div key={i} style={{ marginTop: 10 }}>
                          {x.heading && x.heading !== s.title && <p className="m s">{x.heading}</p>}
                          <Reading text={x.text.replace(/^#+\s.*\n+/, '')} max={700} />
                        </div>
                      ))
                    ) : (
                      <p className="m" style={{ marginTop: 8 }}>
                        Nothing on this page comes close.
                      </p>
                    )}
                  </section>
                ))}
              </>
            ) : (
              <>
                <p className="lead">
                  <b style={{ fontWeight: 600 }}>{b.answer}</b>
                  {c([b.main_source].filter(Boolean))}
                </p>
                {b.compare && b.compare.rows.length > 0 && (
                  <Card pad={false} style={{ marginTop: 20 }}>
                    <div className="scroll">
                      <table className="grid">
                        <thead>
                          <tr>
                            {b.compare.columns.map((h: string) => (
                              <th key={h}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {b.compare.rows.map((r: any, i: number) => {
                            const s = a.sources.find((x: any) => x.n === r.source);
                            return (
                              <tr key={i}>
                                {r.cells.map((x: string, j: number) => (
                                  <td key={j}>
                                    {j === 0 ? (
                                      <span className="row">
                                        <Fav host={s?.host} icon={s?.icon} s={22} />
                                        <b className="b">{x}</b>
                                      </span>
                                    ) : (
                                      <>
                                        {x}
                                        {j === r.cells.length - 1 && c([r.source])}
                                      </>
                                    )}
                                  </td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
                {b.sections.map((s: any, i: number) => (
                  <section key={i}>
                    <h2>{s.title}</h2>
                    <p className="lead">
                      {s.text}
                      {c(s.sources)}
                    </p>
                  </section>
                ))}
                {b.disagree.length > 0 && (
                  <section id="disagree">
                    <h2 className="row">
                      <Icon i={Scale} s={17} c="warn" />
                      Where the pages disagree
                    </h2>
                    {b.disagree.map((d: any, i: number) => (
                      <Card key={i} style={{ marginTop: 10 }}>
                        <p className="b">{d.about}</p>
                        {d.sides.map((x: any, j: number) => {
                          const s = a.sources.find((y: any) => y.n === x.source);
                          return (
                            <button
                              key={j}
                              type="button"
                              className="row"
                              style={{ width: '100%', padding: '10px 0', borderBottom: '1px solid var(--line)' }}
                              onClick={() => set(x.source)}
                            >
                              <Fav host={s?.host} icon={s?.icon} s={20} />
                              <span className="grow">{x.says}</span>
                              <span className="m s nw">
                                {s?.host}
                                {s?.date ? `, ${s.date.slice(0, 10)}` : ''}
                              </span>
                              <span className={`cite ${on === x.source ? 'on' : ''}`}>{x.source}</span>
                            </button>
                          );
                        })}
                        <p className="m" style={{ marginTop: 12 }}>
                          {d.note}
                        </p>
                      </Card>
                    ))}
                  </section>
                )}
                {b.missing.length > 0 && (
                  <section>
                    <h2>What we couldn’t find</h2>
                    {b.missing.map((m: string, i: number) => (
                      <p key={i} className="lead">
                        {m}
                      </p>
                    ))}
                  </section>
                )}
                <p className="m s" style={{ marginTop: 22 }}>
                  Written by {b.by} from the pages on the right.{' '}
                  {b.checked ? 'Every quote was found on its page.' : 'Some quotes couldn’t be found on their page, so we left them out.'}
                </p>
              </>
            )}
          </div>
          {edit && (
            <div className="follow">
              {b.next?.length > 0 && (
                <div className="row wrap" style={{ marginBottom: 14, gap: 8 }}>
                  {b.next.slice(0, 2).map((q: string) => (
                    <button key={q} type="button" className="chip" onClick={() => void again(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (v.trim()) void again(v.trim());
                }}
              >
                <input value={v} onChange={(e) => put(e.target.value)} placeholder="Ask a follow-up" aria-label="Ask a follow-up" />
                <Btn kind="main" type="submit" after={ArrowUp} busy={busy} disabled={!v.trim()}>
                  Ask
                </Btn>
              </form>
              <div style={{ marginTop: 8 }}>
                <Wrong p={bad} />
              </div>
            </div>
          )}
        </div>
        <aside className="from" aria-label="Sources">
          <p className="b">
            Sources{' '}
            <span className="m" style={{ fontWeight: 400 }}>
              {good.length}
            </span>
          </p>
          {good.map((s: any) => (
            <div
              key={s.n}
              role="button"
              tabIndex={0}
              className={`source ${on === s.n ? 'on' : ''}`}
              onClick={() => set(s.n)}
              onKeyDown={(e) => e.key === 'Enter' && set(s.n)}
            >
              {on === s.n && cur?.page_id && !s.url.startsWith('file:') && (
                <div className="shot">
                  <Copy_ id={s.page_id} mark={s.el ?? s.bits?.[0]?.place} />
                </div>
              )}
              <div className="in">
                <div className="row">
                  <span className={`cite ${on === s.n ? 'on' : ''}`} style={{ margin: 0 }}>
                    {s.n}
                  </span>
                  <b className="b cut grow">{s.title}</b>
                  {old(s.n) && on !== s.n && <span className="warn s nw">Disagrees</span>}
                  {on === s.n && (
                    <A to={`/pages/${s.page_id}`}>
                      <Icon i={ExternalLink} c="m" />
                    </A>
                  )}
                </div>
                <div className="m s cut" style={{ paddingLeft: 28 }}>
                  {s.url.startsWith('file:') ? 'Your file' : s.host}
                </div>
                {s.quote && <p className="q">“{s.quote}”</p>}
              </div>
            </div>
          ))}
          {lost.length > 0 && (
            <div style={{ marginTop: 22 }}>
              <p className="m s">Couldn’t read {num(lost.length)}</p>
              {lost.map((s: any) => (
                <div key={s.url} className="row s" style={{ minHeight: 32 }}>
                  <Fav host={s.host} s={16} />
                  <a className="cut grow" href={s.url} target="_blank" rel="noreferrer noopener">
                    {s.title}
                  </a>
                  <span className="m nw">{s.why}</span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </Screen>
  );
};
const Copy_ = ({ id, mark }: { id: string; mark?: string }) => {
  const { data } = useData(`/pages/${id}`);
  return data?.version?.copy ? <Frame src={`/api/copies/${data.version.id}`} mark={mark} base={760} /> : null;
};

import { useState } from 'react';
import { Ellipsis, FileText, MessageCircle, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { ago, api, changed, go, looksLikeLink, many, post, setQuery, troubleOf, useData, useQuery, type Problem, mid } from '../lib.ts';
import { A, Bit, Btn, Dialog, Empty, Fav, Field, Icon, Menu, say, Sorry, sure, Tabs, Thumb, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen } from '../shell.tsx';
import { AskForm } from './answers.tsx';

export const Collection = ({ id, ask }: { id: string; ask?: boolean }) => {
  const q = useQuery().get('q') ?? '';
  const { data: d, problem } = useData(`/collections/${id}?q=${encodeURIComponent(q)}`);
  const [w, set] = useState(q);
  const [add, setAdd] = useState(false);
  const [name, setName] = useState(false);
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  if (problem)
    return (
      <Screen title="Not here">
        <Sorry p={problem} />
      </Screen>
    );
  if (!d)
    return (
      <Screen title="Opening…">
        <Wait tall />
      </Screen>
    );
  const groups = new Map<string, any[]>();
  for (const p of d.passages) groups.set(p.page_id, [...(groups.get(p.page_id) ?? []), p]);
  return (
    <Screen
      path={[['Collections', '/pages?type=collections']]}
      title={
        <>
          <span
            className="sq"
            style={{
              background: d.color,
              display: 'inline-block',
              width: '.42em',
              height: '.42em',
              borderRadius: '.13em',
              marginRight: '.22em',
            }}
          />
          {d.name}
        </>
      }
      soft={many(d.pages.length, 'page')}
      label={d.name}
      acts={
        edit && (
          <>
            <Btn
              i={RefreshCw}
              disabled={!d.pages.length}
              onClick={async () => {
                const r = await post(`/collections/${id}/again`);
                changed();
                if (r.job) go(`/jobs/${r.job}`);
              }}
            >
              Read all again
            </Btn>
            <Menu
              label="More"
              i={Ellipsis}
              list={[
                { name: 'Rename', i: Pencil, do: () => setName(true) },
                {
                  name: 'Delete',
                  i: Trash2,
                  bad: true,
                  do: async () => {
                    if (await sure(`Delete “${d.name}”?`, 'The pages in it stay in Pages.')) {
                      await api('DELETE', `/collections/${id}`);
                      changed();
                      go('/');
                    }
                  },
                },
              ]}
            />
            <Btn kind="main" i={Plus} onClick={() => setAdd(true)}>
              Add pages
            </Btn>
          </>
        )
      }
    >
      <div>
        <Tabs
          list={[
            { id: 'pages', name: 'Pages' },
            { id: 'ask', name: 'Ask about these pages' },
          ]}
          on={ask ? 'ask' : 'pages'}
          set={(t) => go(`/collections/${id}${t === 'ask' ? '/ask' : ''}`)}
          right={d.refreshed ? `All read ${mid(ago(d.refreshed))}` : ''}
        />
        {ask ? (
          <div style={{ maxWidth: 820, margin: '44px auto 0' }}>
            <h2 className="md" style={{ marginBottom: 20 }}>
              Ask about {d.name.charAt(0).toLowerCase() + d.name.slice(1)}
            </h2>
            {!d.pages.length ? (
              <Empty
                i={MessageCircle}
                title="Add a page first"
                action={
                  edit && (
                    <Btn kind="main" onClick={() => setAdd(true)}>
                      Add pages
                    </Btn>
                  )
                }
              >
                The answer only uses pages in this collection.
              </Empty>
            ) : (
              <>
                <AskForm collection={id} />
                <p className="m" style={{ marginTop: 14 }}>
                  {d.pages.length === 1
                    ? 'The answer only uses the page in this collection.'
                    : `The answer only uses these ${many(d.pages.length, 'page')}, and points at the one each part came from.`}
                </p>
              </>
            )}
          </div>
        ) : !d.pages.length ? (
          <Empty
            i={FileText}
            title="Nothing here yet"
            action={
              edit && (
                <Btn kind="main" onClick={() => setAdd(true)}>
                  Add pages
                </Btn>
              )
            }
          >
            Paste some links, or pick pages you’ve already read.
          </Empty>
        ) : (
          <>
            <form
              className="row find"
              style={{ margin: '18px 0 8px' }}
              onSubmit={(e) => {
                e.preventDefault();
                setQuery({ q: w.trim() || null });
              }}
            >
              <Icon i={Search} />
              <input
                className="input grow"
                value={w}
                onChange={(e) => {
                  set(e.target.value);
                  if (!e.target.value) setQuery({ q: null });
                }}
                placeholder="Find something in these pages"
                aria-label="Find something in these pages"
              />
              {q && (
                <Btn
                  i={X}
                  label="Clear"
                  onClick={() => {
                    set('');
                    setQuery({ q: null });
                  }}
                />
              )}
            </form>
            {q ? (
              !groups.size ? (
                <Empty i={Search} title={`None of these pages mention “${q}”`} />
              ) : (
                <div className="stack tight" style={{ marginTop: 12 }}>
                  {[...groups].map(([pid, l]) => (
                    <A key={pid} to={`/pages/${pid}?tab=text`} className="card pad">
                      <div className="row" style={{ marginBottom: 8 }}>
                        <Fav host={l[0].host} icon={l[0].icon} s={28} />
                        <b className="b cut">{l[0].title}</b>
                      </div>
                      {l.slice(0, 3).map((p: any, i: number) => (
                        <p key={i} style={{ marginTop: i ? 8 : 0 }}>
                          {p.heading && p.heading !== l[0].title && <span className="m">{p.heading}: </span>}
                          <Bit t={p.bit} />
                        </p>
                      ))}
                    </A>
                  ))}
                </div>
              )
            ) : (
              <div className="table">
                {d.pages.map((p: any) => (
                  <div
                    key={p.id}
                    className="tr go"
                    style={{ gridTemplateColumns: 'minmax(0,2.3fr) minmax(0,1fr) minmax(0,1.5fr) 130px' }}
                    onClick={() => go(`/pages/${p.id}`)}
                  >
                    <span className="name">
                      <Thumb image={p.image} host={p.url.startsWith('file:') ? undefined : p.host} icon={p.icon} />
                      <div>
                        <A to={`/pages/${p.id}`} className="b">
                          <span className="cut" style={{ display: 'block' }}>
                            {p.title}
                          </span>
                        </A>
                        <div className="m cut">{p.url.startsWith('file:') ? 'Your file' : p.host}</div>
                      </div>
                    </span>
                    <span className="under cut m">{p.inside}</span>
                    <span className="under cut">
                      {p.state === 'failed' ? (
                        <span className="status">
                          <i className="dot bad" />
                          {p.words?.title}
                        </span>
                      ) : p.note_level === 'change' ? (
                        <span className="status">
                          <i className="dot change" />
                          {p.note}
                        </span>
                      ) : null}
                    </span>
                    <span className="end">
                      {edit && (
                        <span className="over">
                          <Btn
                            small
                            i={X}
                            label="Take out of this collection"
                            onClick={async () => {
                              await api('DELETE', `/collections/${id}/pages/${p.id}`);
                              changed();
                            }}
                          />
                        </span>
                      )}
                      <span className="m time nw">{ago(p.read_at)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {add && <AddPages id={id} have={new Set(d.pages.map((p: any) => p.id))} close={() => setAdd(false)} />}
      {name && <Rename d={d} close={() => setName(false)} />}
    </Screen>
  );
};
const AddPages = ({ id, have, close }: { id: string; have: Set<string>; close: () => void }) => {
  const [t, set] = useState('');
  const { data: d } = useData('/pages');
  const [sel, pick] = useState<Set<string>>(new Set());
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  const links = t.split(/[\s,]+/).filter(looksLikeLink);
  const rest = (d?.pages ?? []).filter((p: any) => !have.has(p.id) && p.state === 'ok').slice(0, 40);
  return (
    <Dialog title="Add pages" close={close} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          fail(null);
          try {
            const r = await post(`/collections/${id}/pages`, { urls: links, pages: [...sel] });
            changed();
            close();
            if (r.job) go(`/jobs/${r.job}`);
            else say('Added');
          } catch (x) {
            fail(troubleOf(x));
          } finally {
            wait(false);
          }
        }}
      >
        <Field label="Paste links">
          {(i) => (
            <textarea
              id={i}
              value={t}
              onChange={(e) => set(e.target.value)}
              placeholder="One on each line"
              style={{ minHeight: 76 }}
              spellCheck={false}
            />
          )}
        </Field>
        {rest.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <p className="b" style={{ marginBottom: 6 }}>
              Or choose from your pages
            </p>
            <div style={{ maxHeight: 260, overflow: 'auto', background: 'var(--tint)', borderRadius: 22, padding: 6 }}>
              {rest.map((p: any) => (
                <label key={p.id} className="row tick" style={{ width: '100%', padding: '9px 12px', gap: 14 }}>
                  <input
                    type="checkbox"
                    checked={sel.has(p.id)}
                    onChange={(e) =>
                      pick((s) => {
                        const n = new Set(s);
                        if (e.target.checked) n.add(p.id);
                        else n.delete(p.id);
                        return n;
                      })
                    }
                  />
                  <span className="box">✓</span>
                  <Fav host={p.host} icon={p.icon} s={28} />
                  <span className="cut">{p.title}</span>
                </label>
              ))}
            </div>
          </div>
        )}
        <div style={{ marginTop: 10 }}>
          <Wrong p={bad} />
        </div>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit" busy={busy} disabled={!links.length && !sel.size}>
            Add {links.length + sel.size || ''}
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};
const Rename = ({ d, close }: { d: any; close: () => void }) => {
  const [n, set] = useState(d.name);
  const [c, color] = useState(d.color);
  return (
    <Dialog title="Rename" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await api('PATCH', `/collections/${d.id}`, { name: n, color: c });
          changed();
          close();
        }}
      >
        <Field label="Name">{(i) => <input id={i} className="input" value={n} onChange={(e) => set(e.target.value)} />}</Field>
        <div className="row" style={{ marginTop: 16, gap: 8 }} role="radiogroup" aria-label="Color">
          {d.colors.map((x: string) => (
            <button
              key={x}
              type="button"
              role="radio"
              aria-checked={c === x}
              aria-label={`Color ${x}`}
              onClick={() => color(x)}
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: x,
                outline: c === x ? '2px solid var(--ring)' : 0,
                outlineOffset: 2,
              }}
            />
          ))}
        </div>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit" disabled={!n.trim()}>
            Save
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};

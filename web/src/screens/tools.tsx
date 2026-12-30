// Doing more with one page: picking your own details, pictures, pressing buttons first, what it loads, and how we read it.
import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Download,
  ListChecks,
  MousePointerClick,
  Network,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
  Crosshair,
  History,
} from 'lucide-react';
import {
  ago,
  api,
  changed,
  copyText,
  get,
  go,
  host,
  many,
  num,
  post,
  setQuery,
  size,
  took,
  troubleOf,
  useData,
  useQuery,
  when,
  type Problem,
  mid,
} from '../lib.ts';
import { Btn, Card, Code, Dialog, Empty, Fav, Field, Icon, Menu, Pick, say, Seg, Sorry, Tabs, Tick, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen, sideNow } from '../shell.tsx';
import { Frame } from '../frame.tsx';

export const TYPES = [
  { id: 'text', name: 'Words' },
  { id: 'price', name: 'Price' },
  { id: 'number', name: 'Number' },
  { id: 'date', name: 'Date' },
  { id: 'yes_no', name: 'Yes or no' },
  { id: 'list', name: 'List' },
  { id: 'link', name: 'Link' },
  { id: 'image', name: 'Picture' },
  { id: 'size', name: 'Measurement' },
];
export type F = { name: string; type?: string; where?: string };
const back = (d: any): [string, string][] => [
  ['Pages', '/pages'],
  [d?.page?.title ?? 'Page', `/pages/${d?.page?.id}`],
];
const pretty = (v: any): string =>
  v === null || v === undefined || v === ''
    ? ''
    : typeof v === 'boolean'
      ? v
        ? 'Yes'
        : 'No'
      : Array.isArray(v)
        ? v.join(', ')
        : typeof v === 'object'
          ? 'amount' in v
            ? (() => {
                try {
                  return v.amount.toLocaleString('en-US', {
                    style: 'currency',
                    currency: v.currency,
                    minimumFractionDigits: v.amount % 1 ? 2 : 0,
                  });
                } catch {
                  return `${v.amount} ${v.currency}`;
                }
              })()
            : 'value' in v
              ? `${v.value} ${v.unit}`
              : JSON.stringify(v)
          : String(v);

export const PickFields = ({ id }: { id: string }) => {
  const { data: d, problem } = useData(`/pages/${id}`);
  const { data: s } = useData(`/pages/${id}/fields`);
  const [f, set] = useState<F[] | null>(null);
  const [r, put] = useState<any>(null);
  const [bad, fail] = useState<Problem | null>(null);
  const [ai, setAi] = useState(false);
  const [aim, take] = useState<number | null>(null);
  const [mark, light] = useState<string | null>(null);
  const [saveAs, setSave] = useState(false);
  const [paste, setPaste] = useState(false);
  const hasAi = sideNow()?.ai;
  useEffect(() => {
    if (s && !f) {
      const known = s.templates.find((t: any) => t.host === d?.page.host);
      set((known?.fields ?? s.suggested).slice(0, 12));
    }
  }, [s, d]); // eslint-disable-line
  const run = async (list = f ?? []) => {
    const l = list.filter((x) => x.name.trim());
    if (!l.length) return put(null);
    try {
      put(await post(`/pages/${id}/pick`, { fields: l, ai }));
      fail(null);
    } catch (e) {
      fail(troubleOf(e));
    }
  };
  useEffect(() => {
    if (!f) return;
    const t = setTimeout(() => void run(f), 350);
    return () => clearTimeout(t);
  }, [f, ai]); // eslint-disable-line
  const edit = (i: number, x: Partial<F>) => set((l) => l!.map((y, j) => (j === i ? { ...y, ...x } : y)));
  if (problem)
    return (
      <Screen title="Pick your own details">
        <Sorry p={problem} />
      </Screen>
    );
  const by = new Map<string, any>((r?.picked ?? []).map((x: any) => [x.name, x]));
  const found = (r?.picked ?? []).filter((x: any) => x.sure !== 'missing').length;
  const table = () =>
    r?.rows
      ? [Object.keys(r.rows[0] ?? {}), ...r.rows.map((x: any) => Object.values(x).map(pretty))]
      : (r?.picked ?? []).map((x: any) => [x.name, x.shown]);
  return (
    <Screen
      path={back(d)}
      title="Pick your own details"
      icon={undefined}
      acts={
        <>
          <Menu
            label="Saved sets"
            i={Save}
            list={[
              ...(s?.templates ?? []).map((t: any) => ({
                name: t.name,
                about: t.fields
                  .map((x: F) => x.name)
                  .slice(0, 4)
                  .join(', '),
                do: () => set(t.fields),
              })),
              { name: 'Save this set', i: Plus, about: 'Use it on other pages', do: () => setSave(true) },
              { name: 'Start from the suggestions', i: RefreshCw, do: () => set(s.suggested.slice(0, 12)) },
              { name: 'Paste a JSON Schema', i: Download, about: 'If you already have one', do: () => setPaste(true) },
            ]}
          >
            Saved sets
          </Menu>
          <Btn
            i={ListChecks}
            onClick={() => {
              sessionStorage.setItem('fields', JSON.stringify(f));
              go(`/bulk?fields=1`);
            }}
          >
            Use on many links
          </Btn>
          <Btn
            kind="main"
            onClick={async () => {
              await copyText(
                table()
                  .map((x: any[]) => x.join('\t'))
                  .join('\n'),
              );
              say('Copied. Paste it into a spreadsheet');
            }}
            disabled={!r}
          >
            Copy result
          </Btn>
        </>
      }
    >
      <div className="two">
        <Card pad={false} className="pane look">
          <div className="top">
            <span className="cut grow">{d && host(d.page.url)}</span>
            {aim !== null ? (
              <span className="row s">
                <Icon i={Crosshair} s={14} c="link" />
                <b className="b">Click “{f?.[aim]?.name || 'it'}” on the page</b>
                <Btn small i={X} label="Stop choosing" onClick={() => take(null)} />
              </span>
            ) : (
              <span className="m s">Point at a detail to see where it is</span>
            )}
          </div>
          <div className="in">
            {d?.version?.copy ? (
              <Frame
                src={`/api/copies/${d.version.id}`}
                mark={mark}
                onPick={
                  aim !== null
                    ? async (el, text) => {
                        const w = await post(`/pages/${id}/where`, { el });
                        if (w.where) {
                          edit(aim, { where: w.where, ...(f![aim].name ? {} : { name: text.slice(0, 24) }) });
                          light(el);
                          say('Got it');
                        }
                        take(null);
                      }
                    : undefined
                }
              />
            ) : (
              <Wait />
            )}
          </div>
        </Card>
        <Card pad={false} className="pane">
          <div className="top between" style={{ height: 52, padding: '0 18px' }}>
            <b className="b">What do you want from this page?</b>
            <span className="m s">{r?.rows ? many(r.rows.length, 'row') : r ? `${found} of ${r.picked.length} found` : ''}</span>
          </div>
          <div className="in">
            {!f ? (
              <div className="blk">
                <Wait />
              </div>
            ) : (
              <>
                {f.map((x, i) => {
                  const p = by.get(x.name);
                  return (
                    <div
                      key={i}
                      className="blk"
                      style={{ padding: '12px 10px 12px 18px' }}
                      onMouseEnter={() => p?.source?.el && light(p.source.el)}
                    >
                      <div className="row">
                        <input
                          className="input grow"
                          value={x.name}
                          aria-label="Name of the detail"
                          placeholder="Name it, like Price"
                          onChange={(e) => edit(i, { name: e.target.value })}
                          style={{ minWidth: 0 }}
                        />
                        <span style={{ width: 128, flex: 'none' }}>
                          <Pick label="Kind of detail" value={x.type ?? 'text'} set={(t) => edit(i, { type: t })} list={TYPES} />
                        </span>
                        <Btn small i={Crosshair} label="Show us where it is" onClick={() => take(i)} />
                        <Btn small i={Trash2} label="Remove" onClick={() => set((l) => l!.filter((_, j) => j !== i))} />
                      </div>
                      <div className="row s" style={{ marginTop: 7, minHeight: 20 }}>
                        {!p ? null : p.sure === 'missing' ? (
                          <span className="m">{p.problem ?? 'Not on this page'}</span>
                        ) : (
                          <>
                            <span className="cut">{r.rows ? p.shown : pretty(p.value) || p.shown}</span>
                            {p.problem ? (
                              <span className="warn nw">{p.problem}</span>
                            ) : p.sure === 'unsure' ? (
                              <span className="warn nw">Check this one</span>
                            ) : null}
                            {x.where && (
                              <button type="button" className="tag" title={x.where} onClick={() => edit(i, { where: undefined })}>
                                You showed us <Icon i={X} s={12} />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div className="blk row wrap">
                  <Btn
                    kind="line"
                    i={Plus}
                    onClick={() => {
                      set((l) => [...l!, { name: '', type: 'text' }]);
                    }}
                  >
                    Add a detail
                  </Btn>
                  <Tick on={ai} set={(v) => (hasAi || !v ? setAi(v) : go('/connect/services'))}>
                    <span className="row" style={{ gap: 6 }}>
                      <Icon i={Sparkles} s={14} c="m" />
                      Let AI look for what’s missing
                    </span>
                  </Tick>
                </div>
                {!hasAi && (
                  <p className="m s" style={{ padding: '0 18px 14px' }}>
                    Looking with AI needs a model you connect. Everything else works without one.
                  </p>
                )}
                <div style={{ padding: '0 18px' }}>
                  <Wrong p={bad} />
                </div>
                {r?.rows && (
                  <div className="scroll" style={{ borderTop: '1px solid var(--line)' }}>
                    <table className="grid">
                      <thead>
                        <tr>
                          {Object.keys(r.rows[0] ?? {}).map((k) => (
                            <th key={k}>{k}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {r.rows.slice(0, 50).map((x: any, i: number) => (
                          <tr key={i}>
                            {Object.values(x).map((v, j) => (
                              <td key={j}>{pretty(v)}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </Card>
      </div>
      {saveAs && (
        <SaveSet
          close={() => setSave(false)}
          save={async (name) => {
            await post('/templates', { name, host: d.page.host, fields: f!.filter((x) => x.name.trim()) });
            changed();
            say('Saved');
          }}
        />
      )}
      {paste && <PasteSchema close={() => setPaste(false)} use={set} />}
    </Screen>
  );
};
const SaveSet = ({
  close,
  save,
  title = 'Save this set',
  hint = 'Next time you open a page from this site, it’s ready.',
}: {
  close: () => void;
  save: (n: string) => Promise<void>;
  title?: string;
  hint?: string;
}) => {
  const [n, set] = useState('');
  const [bad, fail] = useState<Problem | null>(null);
  return (
    <Dialog title={title} close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await save(n);
            close();
          } catch (x) {
            fail(troubleOf(x));
          }
        }}
      >
        <Field label="Name" hint={hint} wrong={bad?.title}>
          {(id) => <input id={id} className="input" value={n} onChange={(e) => set(e.target.value)} />}
        </Field>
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
const PasteSchema = ({ close, use }: { close: () => void; use: (f: F[]) => void }) => {
  const [t, set] = useState('');
  const [bad, fail] = useState('');
  return (
    <Dialog title="Paste a JSON Schema" close={close} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await post('/schema', JSON.parse(t));
            if (!r.fields.length) return fail('We didn’t find any properties in it.');
            use(r.fields);
            close();
          } catch {
            fail('That isn’t valid JSON.');
          }
        }}
      >
        <Field label="Schema" wrong={bad} hint="We read its properties, their types and which are required.">
          {(id) => (
            <textarea
              id={id}
              value={t}
              onChange={(e) => set(e.target.value)}
              style={{ minHeight: 220, fontFamily: 'Geist Mono Variable, monospace', fontSize: 13 }}
              placeholder={'{ "properties": { "price": { "type": "number" } } }'}
            />
          )}
        </Field>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit">
            Use it
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};

/** Shown wherever something needs the browser and it isn't there yet. */
export const NeedsBrowser = ({ what }: { what: string }) => {
  const me = useMe();
  return (
    <Empty
      i={Camera}
      title={`${what} needs a browser`}
      action={
        me.user?.role === 'owner' && (
          <Btn kind="main" to="/settings/health">
            See how to add it
          </Btn>
        )
      }
    >
      It’s free, and you only add it once. Everything else keeps working without it.
    </Empty>
  );
};
const useAgain = (id: string) => {
  const [busy, wait] = useState(false);
  const [bad, fail] = useState<Problem | null>(null);
  return {
    busy,
    bad,
    run: async (o: any) => {
      wait(true);
      fail(null);
      try {
        const r = await post(`/pages/${id}/again`, o);
        changed();
        return r;
      } catch (e) {
        fail(troubleOf(e));
        return null;
      } finally {
        wait(false);
      }
    },
  };
};

export const Pictures = ({ id }: { id: string }) => {
  const { data: d, problem } = useData(`/pages/${id}`);
  const { data: h } = useData('/home?n=1');
  const [on, set] = useState('desktop');
  const a = useAgain(id);
  if (problem)
    return (
      <Screen title="Pictures">
        <Sorry p={problem} />
      </Screen>
    );
  const pics = d?.data?.pictures ?? {};
  const src = pics[on];
  const none = d && !pics.desktop && !pics.phone;
  const v = d?.version?.id;
  return (
    <Screen
      path={back(d)}
      title="Pictures"
      acts={
        <>
          {src && (
            <Btn i={Download} href={`/api/pages/${id}/picture/${on}?v=${v}&save=1`} save>
              Save picture
            </Btn>
          )}
          <Btn kind="main" i={Camera} busy={a.busy} disabled={h && !h.browser} onClick={() => a.run({ pictures: ['desktop', 'phone'] })}>
            {none ? 'Take pictures' : 'Take them again'}
          </Btn>
        </>
      }
    >
      <div className="wrap">
        {!d || !h ? (
          <Wait tall />
        ) : !h.browser && none ? (
          <NeedsBrowser what="Taking pictures" />
        ) : (
          <>
            <div className="between" style={{ marginBottom: 16 }}>
              <Seg
                label="Screen"
                list={[
                  { id: 'desktop', name: 'Computer' },
                  { id: 'phone', name: 'Phone' },
                ]}
                on={on}
                set={set}
              />
              {src && <span className="m s">The whole page, from top to bottom. Taken {mid(ago(d.version.at))}</span>}
            </div>
            <Wrong p={a.bad} />
            {a.busy ? (
              <Card>
                <p className="m row">
                  <span className="spin" /> Opening the page and scrolling through it…
                </p>
                <Wait tall rows={5} />
              </Card>
            ) : src ? (
              <div style={{ display: 'grid', placeItems: 'center' }}>
                <img
                  src={`${src}`}
                  alt={`${d.page.title} on a ${on === 'phone' ? 'phone' : 'computer'}`}
                  style={{ width: on === 'phone' ? 390 : '100%', maxWidth: '100%', border: '1px solid var(--line)', borderRadius: 12 }}
                />
              </div>
            ) : (
              <Empty i={Camera} title="No pictures yet">
                We’ll open the page in a browser, scroll to the bottom and take a picture of all of it, on a computer and on a phone. It
                takes 1 credit.
              </Empty>
            )}
          </>
        )}
      </div>
    </Screen>
  );
};

const DO = [
  { id: 'click', name: 'Press' },
  { id: 'more', name: 'Keep pressing' },
  { id: 'type', name: 'Type' },
  { id: 'choose', name: 'Choose' },
  { id: 'scroll', name: 'Scroll down' },
  { id: 'wait', name: 'Wait' },
  { id: 'press', name: 'Press a key' },
  { id: 'picture', name: 'Take a picture' },
];
export const StepsScreen = ({ id }: { id: string }) => {
  const { data: d, problem } = useData(`/pages/${id}`);
  const { data: h } = useData('/home?n=1');
  const { data: saved } = useData<any[]>(d ? `/recipes?host=${d.page.host}` : null);
  const [l, set] = useState<any[]>([{ do: 'click', target: '' }]);
  const [log, put] = useState<any>(null);
  const a = useAgain(id);
  const [saveAs, setSave] = useState(false);
  const edit = (i: number, x: any) => set((o) => o.map((y, j) => (j === i ? { ...y, ...x } : y)));
  const move = (i: number, by: number) =>
    set((o) => {
      const n = [...o];
      const [x] = n.splice(i, 1);
      n.splice(i + by, 0, x);
      return n;
    });
  if (problem)
    return (
      <Screen title="Press buttons first">
        <Sorry p={problem} />
      </Screen>
    );
  return (
    <Screen
      path={back(d)}
      title="Press buttons first"
      acts={
        <>
          <Menu
            label="Saved steps"
            i={Save}
            list={[
              ...(saved ?? []).map((t) => ({ name: t.name, do: () => set(t.steps) })),
              { name: 'Save these steps', i: Plus, do: () => setSave(true) },
            ]}
          >
            Saved steps
          </Menu>
          <Btn
            kind="main"
            busy={a.busy}
            disabled={h && !h.browser}
            onClick={async () => {
              const r = await a.run({ steps: l });
              if (r) {
                put(r);
                say(r.changed || 'Done');
              }
            }}
          >
            Run and read
          </Btn>
        </>
      }
    >
      <div className="wrap mid">
        {!d || !h ? (
          <Wait tall />
        ) : (
          <>
            {!h.browser && (
              <Card style={{ marginBottom: 20 }}>
                <div className="between">
                  <span>
                    <b className="b">This needs a browser.</b>{' '}
                    <span className="m">You can set up the steps now and run them once it’s added.</span>
                  </span>
                  <Btn kind="line" to="/settings/health">
                    See how to add it
                  </Btn>
                </div>
              </Card>
            )}
            <p className="m" style={{ marginBottom: 18, maxWidth: 620 }}>
              Some pages hide things behind a button or a form. Tell us what to do, in order, and we’ll read the page afterwards. Name
              buttons and boxes by the words you see on them.
            </p>
            <ol className="flow">
              {l.map((s, i) => (
                <li key={i} style={{ paddingBottom: 12 }}>
                  <div className="flowcard">
                    <header>
                      <span className="steps">
                        <span className="n">{i + 1}</span>
                      </span>
                      <span style={{ width: 150, flex: 'none' }}>
                        <Pick
                          label="What to do"
                          value={s.do}
                          set={(v) =>
                            edit(i, {
                              do: v,
                              target: s.target ?? '',
                              ...(v === 'more' ? { times: 5 } : {}),
                              ...(v === 'scroll' ? { times: 3 } : {}),
                              ...(v === 'wait' ? { seconds: 2 } : {}),
                            })
                          }
                          list={DO}
                        />
                      </span>
                      <span className="row wrap grow">
                        {['click', 'more', 'type', 'choose'].includes(s.do) && (
                          <input
                            className="input"
                            style={{ flex: '1 1 160px' }}
                            value={s.target ?? ''}
                            onChange={(e) => edit(i, { target: e.target.value })}
                            placeholder={s.do === 'click' || s.do === 'more' ? 'The words on the button' : 'The name of the box'}
                            aria-label={s.do === 'click' || s.do === 'more' ? 'The words on the button' : 'The name of the box'}
                          />
                        )}
                        {s.do === 'type' && (
                          <input
                            className="input"
                            style={{ flex: '1 1 160px' }}
                            value={s.text ?? ''}
                            onChange={(e) => edit(i, { text: e.target.value })}
                            placeholder="What to type"
                            aria-label="What to type"
                          />
                        )}
                        {s.do === 'choose' && (
                          <input
                            className="input"
                            style={{ flex: '1 1 160px' }}
                            value={s.value ?? ''}
                            onChange={(e) => edit(i, { value: e.target.value })}
                            placeholder="Which one"
                            aria-label="Which one"
                          />
                        )}
                        {s.do === 'press' && (
                          <input
                            className="input"
                            style={{ width: 160 }}
                            value={s.key ?? ''}
                            onChange={(e) => edit(i, { key: e.target.value })}
                            placeholder="Enter"
                            aria-label="Which key"
                          />
                        )}
                        {(s.do === 'more' || s.do === 'scroll') && (
                          <span className="row">
                            <input
                              className="input"
                              type="number"
                              min={1}
                              max={20}
                              style={{ width: 74 }}
                              value={s.times ?? 3}
                              onChange={(e) => edit(i, { times: Math.max(1, Math.min(20, +e.target.value)) })}
                              aria-label="How many times"
                            />
                            <span className="m">times at most</span>
                          </span>
                        )}
                        {s.do === 'wait' && (
                          <span className="row">
                            <input
                              className="input"
                              type="number"
                              min={1}
                              max={20}
                              style={{ width: 74 }}
                              value={s.seconds ?? 2}
                              onChange={(e) => edit(i, { seconds: Math.max(1, Math.min(20, +e.target.value)) })}
                              aria-label="Seconds"
                            />
                            <span className="m">seconds</span>
                          </span>
                        )}
                      </span>
                      <span className="row" style={{ gap: 0 }}>
                        {i > 0 && <Btn small i={ArrowUp} label="Move up" onClick={() => move(i, -1)} />}
                        {i < l.length - 1 && <Btn small i={ArrowDown} label="Move down" onClick={() => move(i, 1)} />}
                        {l.length > 1 && <Btn small i={Trash2} label="Remove" onClick={() => set((o) => o.filter((_, j) => j !== i))} />}
                      </span>
                    </header>
                  </div>
                </li>
              ))}
            </ol>
            <Btn kind="line" i={Plus} onClick={() => set((o) => [...o, { do: 'click', target: '' }])}>
              Add a step
            </Btn>
            <p className="m s" style={{ marginTop: 14 }}>
              We don’t sign in, buy anything or get past checks that ask if you’re a person.
            </p>
            <div style={{ marginTop: 14 }}>
              <Wrong p={a.bad} />
            </div>
            {log && (
              <Card
                title="What happened"
                style={{ marginTop: 24 }}
                right={
                  <Btn small kind="line" to={`/pages/${id}`}>
                    See the page
                  </Btn>
                }
              >
                <ul className="steps">
                  {log.log.map((x: any, i: number) => (
                    <li key={i}>
                      <span className="n done">
                        <Icon i={Check} s={13} />
                      </span>
                      <span className="between">
                        <span>{x.what}</span>
                        {x.ms !== undefined && <span className="m s">{took(x.ms)}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                {!!d.data?.pictures?.steps && (
                  <div className="photos">
                    {Array.from({ length: d.data.pictures.steps }, (_, i) => (
                      <img key={i} src={`/api/pages/${id}/picture/step${i}?v=${d.version.id}`} alt={`Picture ${i + 1}`} />
                    ))}
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </div>
      {saveAs && (
        <SaveSet
          title="Save these steps"
          hint={`Ready for other pages on ${d.page.host}.`}
          close={() => setSave(false)}
          save={async (name) => {
            await post('/recipes', { name, host: d.page.host, steps: l });
            changed();
            say('Saved');
          }}
        />
      )}
    </Screen>
  );
};

export const Behind = ({ id }: { id: string }) => {
  const { data: d, problem } = useData(`/pages/${id}`);
  const { data: n } = useData(`/pages/${id}/network`);
  const { data: h } = useData('/home?n=1');
  const a = useAgain(id);
  const [on, set] = useState(0);
  const [all, show] = useState(false);
  const [q, find] = useState('');
  if (problem)
    return (
      <Screen title="Behind the page">
        <Sorry p={problem} />
      </Screen>
    );
  const list = (n?.items ?? []).filter(
    (x: any) => (all || /json|graphql/i.test(x.type)) && (!q || `${x.url} ${x.body ?? ''}`.toLowerCase().includes(q.toLowerCase())),
  );
  const x = list[Math.min(on, list.length - 1)];
  const name = (u: string) => {
    try {
      const y = new URL(u);
      return y.pathname.split('/').filter(Boolean).slice(-2).join('/') || y.host;
    } catch {
      return u;
    }
  };
  return (
    <Screen
      path={back(d)}
      title="Behind the page"
      acts={
        <Btn kind="main" i={RefreshCw} busy={a.busy} disabled={h && !h.browser} onClick={() => a.run({ network: true })}>
          {n?.items ? 'Look again' : 'Look behind the page'}
        </Btn>
      }
      fill={!!n?.items?.length}
    >
      {!n || !h ? (
        <div className="wrap">
          <Wait tall />
        </div>
      ) : !n.items?.length ? (
        <div className="wrap">
          {!h.browser ? (
            <NeedsBrowser what="Looking behind the page" />
          ) : (
            <>
              <Empty i={Network} title={n.items ? 'It didn’t load any data by itself' : 'See the data a page loads for itself'}>
                Many pages fetch their content in the background. We open the page, watch what it asks for and keep the data. Passwords,
                keys, emails and card numbers are hidden. It takes 1 credit.
              </Empty>
              <Wrong p={a.bad} />
            </>
          )}
        </div>
      ) : (
        <div className="two even">
          <Card pad={false} className="pane">
            <div className="top" style={{ height: 52 }}>
              <Icon i={Search} s={14} c="m" />
              <input
                value={q}
                onChange={(e) => {
                  find(e.target.value);
                  set(0);
                }}
                placeholder="Look for a word inside"
                aria-label="Look for a word inside"
                style={{ flex: 1, border: 0, outline: 0, background: 'none', height: 40 }}
              />
              <Tick
                on={all}
                set={(v) => {
                  show(v);
                  set(0);
                }}
              >
                Show pictures and code too
              </Tick>
            </div>
            <div className="in">
              {!list.length ? (
                <Empty i={Network} title="Nothing matches" />
              ) : (
                list.map((y: any, i: number) => (
                  <button
                    key={i}
                    type="button"
                    className={`kv ${x === y ? 'on' : ''}`}
                    style={{ gridTemplateColumns: 'minmax(0,1fr) auto', textAlign: 'left', minHeight: 56 }}
                    onClick={() => set(i)}
                  >
                    <span>
                      <span className="b cut" style={{ display: 'block' }}>
                        {name(y.url)}
                      </span>
                      <span className="m s cut" style={{ display: 'block' }}>
                        {y.host}
                      </span>
                    </span>
                    <span className="m s" style={{ textAlign: 'right' }}>
                      {size(y.size)}
                      {y.status >= 400 && (
                        <>
                          <br />
                          <span className="bad">Failed</span>
                        </>
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>
          </Card>
          <Card pad={false} className="pane">
            <div className="top" style={{ height: 52 }}>
              <b className="b cut grow">{x ? name(x.url) : ''}</b>
              {x && <span className="m s nw">{took(x.ms)}</span>}
            </div>
            <div className="in">
              {x && (
                <div className="blk stack">
                  <p className="m s" style={{ overflowWrap: 'anywhere' }}>
                    {x.method} {x.url}
                  </p>
                  {x.hidden > 0 && <p className="s">{many(x.hidden, 'private value')} hidden.</p>}
                  {x.body ? (
                    <Code title={x.cut ? 'The first part of it' : 'What came back'} text={x.body} />
                  ) : (
                    <p className="m">We only keep the contents of data, not pictures or code.</p>
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </Screen>
  );
};

const WAY: Record<string, string> = {
  plain: 'Asked the site for the page',
  browser: 'Opened it in a browser',
  saved: 'Used your saved copy',
  sample: 'Opened our sample',
  file: 'Opened the file',
};
export const HowRead = ({ id }: { id: string }) => {
  const { data: d, problem } = useData(`/pages/${id}/receipt`);
  if (problem)
    return (
      <Screen title="How we read it">
        <Sorry p={problem} />
      </Screen>
    );
  const h = d?.how;
  const last = d?.uses.find((u: any) => u.ok && !u.saved) ?? d?.uses[0];
  return (
    <Screen path={back(d)} title="How we read it">
      <div className="wrap mid">
        {!d ? (
          <Wait tall />
        ) : (
          <div className="stack wide">
            <div className="cols c4 stat">
              {[
                ['Cost', last ? (last.credits ? many(last.credits, 'credit') : 'Free') : 'Free'],
                ['Took', h ? took(h.ms) : 'Not read'],
                ['Size', h?.bytes ? size(h.bytes) : 'Unknown'],
                ['Last read', ago(d.page.read_at)],
              ].map(([k, v]) => (
                <Card key={k}>
                  <dl>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </dl>
                </Card>
              ))}
            </div>
            {h && (
              <Card title={WAY[h.way]}>
                <p className="m" style={{ marginTop: -8, marginBottom: 18 }}>
                  {h.why}.
                </p>
                <ul className="steps">
                  {h.steps.map((s: any, i: number) => (
                    <li key={i}>
                      <span className="n done">
                        <Icon i={Check} s={13} />
                      </span>
                      <span className="between">
                        <span>{s.what}</span>
                        {s.ms !== undefined && <span className="m s nw">{took(s.ms)}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                {h.hops.length > 0 && (
                  <p className="m s">
                    The site sent us on from {h.hops.map((x: string) => x.replace(/^https?:\/\//, '')).join(', then ')}.
                  </p>
                )}
                <p className="m s">
                  {h.robots === 'followed'
                    ? 'The site has rules for tools like this one. This page is allowed.'
                    : h.robots === 'none'
                      ? 'The site has no rules for tools like this one.'
                      : ''}
                </p>
              </Card>
            )}
            <section>
              <h2 className="sec" style={{ marginBottom: 6 }}>
                Every time we read it
              </h2>
              <div className="table slim">
                <div className="tr th" style={{ gridTemplateColumns: '1fr 170px 120px 80px' }}>
                  <span>What we did</span>
                  <span>When</span>
                  <span>Took</span>
                  <span className="end">Credits</span>
                </div>
                {d.uses.map((u: any, i: number) => (
                  <div key={i} className="tr" style={{ gridTemplateColumns: '1fr 170px 120px 80px' }}>
                    <span>{u.what}</span>
                    <span className="m under">{when(u.at)}</span>
                    <span className="m under">{u.saved > 0 ? 'No wait' : took(u.ms ?? 0)}</span>
                    <span className={`end ${u.credits ? '' : 'm'}`}>{u.credits || 'Free'}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </Screen>
  );
};
export const Versions = ({ id }: { id: string }) => {
  const { data: d, problem } = useData(`/pages/${id}/versions`);
  const [a, set] = useState<string[]>([]);
  if (problem)
    return (
      <Screen title="Earlier versions">
        <Sorry p={problem} />
      </Screen>
    );
  return (
    <Screen
      path={back(d)}
      title="Earlier versions"
      acts={
        <Btn
          kind="main"
          disabled={a.length !== 2}
          onClick={() => {
            const l = d.versions.filter((v: any) => a.includes(v.id)).sort((x: any, y: any) => x.at - y.at);
            go(`/compare?a=${l[0].id}&b=${l[1].id}`);
          }}
        >
          Compare two
        </Btn>
      }
    >
      <div className="wrap mid">
        {!d ? (
          <Wait tall />
        ) : (
          <>
            <p className="m" style={{ marginBottom: 12 }}>
              We keep a new version each time the page really changes. Choose two to compare them.
            </p>
            <div className="table">
              {d.versions.map((v: any, i: number) => (
                <div key={v.id} className="tr" style={{ gridTemplateColumns: '18px 1fr auto' }}>
                  <Tick
                    label={`Choose ${when(v.at)}`}
                    on={a.includes(v.id)}
                    set={(x) => set((l) => (x ? [...l.slice(-1), v.id] : l.filter((y) => y !== v.id)))}
                  />
                  <span>
                    {when(v.at)}
                    {i === 0 && <span className="m"> (newest)</span>}
                  </span>
                  <Btn small to={`/pages/${id}?v=${v.id}`}>
                    Open
                  </Btn>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  );
};
void api;
void get;
void num;
void setQuery;
void useQuery;
void Tabs;
void MousePointerClick;
void Receipt;
void History;
void Fav;

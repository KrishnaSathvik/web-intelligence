import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  CheckCheck,
  CircleAlert,
  CircleSlash,
  Download,
  FileText,
  Filter,
  Folder,
  History,
  Layers,
  MousePointerClick,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Workflow,
  Ellipsis,
} from 'lucide-react';
import {
  ago,
  api,
  changed,
  date,
  go,
  looksLikeLink,
  many,
  num,
  post,
  setQuery,
  soon,
  took,
  troubleOf,
  useData,
  useQuery,
  when,
  type Problem,
  mid,
} from '../lib.ts';
import { A, Btn, Card, Dot, Empty, Field, Icon, Menu, Pick, say, Sorry, sure, Switch, Tabs, Tile, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen } from '../shell.tsx';
import { SOURCES } from './search.tsx';
import { TYPES } from './tools.tsx';

export const STEP: Record<string, { name: string; i: any; about: string; start?: boolean }> = {
  read: { name: 'Read pages', i: FileText, about: 'One link or many', start: true },
  site: { name: 'Read part of a site', i: Layers, about: 'Every page under an address', start: true },
  search: { name: 'Search', i: Search, about: 'The web, Wikipedia, papers or news', start: true },
  collection: { name: 'Read a collection again', i: Folder, about: 'Fresh copies of its pages', start: true },
  pick: { name: 'Pick details', i: MousePointerClick, about: 'Turn pages into rows' },
  keep: { name: 'Keep only some', i: Filter, about: 'Rows that match' },
  new: { name: 'Keep only what’s new', i: CheckCheck, about: 'Leave out what you’ve seen' },
  sum: { name: 'Sum it up', i: Sparkles, about: 'Needs an AI model' },
  save: { name: 'Save to a collection', i: Folder, about: 'Keep the pages together' },
  tell: { name: 'Tell me', i: Bell, about: 'In the app and where alerts go' },
};
const EVERY = [
  { id: '0', name: 'Only when I press Run' },
  { id: '60', name: 'Every hour' },
  { id: '360', name: 'Every 6 hours' },
  { id: '1440', name: 'Every day' },
  { id: '10080', name: 'Every week' },
];
const brief = (b: any) =>
  b.steps
    .map((s: any) => STEP[s.do]?.name.toLowerCase())
    .join(', then ')
    .replace(/^./, (c: string) => c.toUpperCase());
export const FlowList = () => {
  const { data: d, problem } = useData('/automations');
  const me = useMe();
  return problem ? (
    <Sorry p={problem} />
  ) : !d ? (
    <Wait tall />
  ) : !d.flows.length ? (
    <Empty
      i={Workflow}
      title="Let it run by itself"
      action={
        me.user?.role !== 'viewer' && (
          <Btn kind="main" to="/automations/new">
            Make an automation
          </Btn>
        )
      }
    >
      Put steps in order: read these pages, pick the price, keep what’s new, tell me. It runs on its own from then on.
    </Empty>
  ) : (
    <div className="table" style={{ marginTop: 6 }}>
      <div className="tr th" style={{ gridTemplateColumns: 'minmax(0,2.4fr) minmax(0,1fr) minmax(0,1.3fr) 172px' }}>
        <span>Name</span>
        <span>Runs</span>
        <span>Last time</span>
        <span className="end">Next</span>
      </div>
      {d.flows.map((f: any) => (
        <a
          key={f.id}
          href={`/automations/${f.id}`}
          className="tr"
          style={{ gridTemplateColumns: 'minmax(0,2.4fr) minmax(0,1fr) minmax(0,1.3fr) 172px' }}
          onClick={(e) => {
            e.preventDefault();
            go(`/automations/${f.id}`);
          }}
        >
          <span className="name">
            <Tile i={Workflow} s={52} />
            <div>
              <div className="b cut">{f.name}</div>
              <div className="m cut">{brief(f.body)}</div>
            </div>
          </span>
          <span className="under m">{EVERY.find((x) => +x.id === f.body.every)?.name.replace('Only when I press Run', 'By hand')}</span>
          <span className="under">
            {!f.last ? (
              <span className="m">Not yet</span>
            ) : f.last.state === 'failed' ? (
              <Dot level="bad">Didn’t finish</Dot>
            ) : (
              `${many(f.last.count, 'result')}, ${mid(ago(f.last.at))}`
            )}
          </span>
          <span className={`end m time nw ${f.state === 'on' ? 'skip' : ''}`}>
            {f.state !== 'on' ? 'Off' : f.next_at ? soon(f.next_at) : ''}
          </span>
        </a>
      ))}
    </div>
  );
};

const START: Record<string, any> = {
  price: {
    name: 'Prices under my limit',
    body: {
      every: 1440,
      cap: 50,
      steps: [
        { do: 'read', urls: [] },
        { do: 'pick', fields: [{ name: 'Name' }, { name: 'Price', type: 'price' }] },
        { do: 'keep', field: 'Price', is: 'below', value: '100' },
        { do: 'tell' },
      ],
    },
  },
  jobs: {
    name: 'New job openings',
    body: {
      every: 1440,
      cap: 50,
      steps: [{ do: 'read', urls: [] }, { do: 'pick', fields: [{ name: 'Name' }, { name: 'Place' }] }, { do: 'new' }, { do: 'tell' }],
    },
  },
  collect: {
    name: 'New articles into a collection',
    body: { every: 1440, cap: 100, steps: [{ do: 'site', url: '', keep: '', max: 20 }, { do: 'new' }, { do: 'save', id: '' }] },
  },
};
const Step = ({ s, set, cols, fields }: { s: any; set: (x: any) => void; cols: any[]; fields: string[] }) => {
  if (s.do === 'read')
    return (
      <textarea
        style={{ minHeight: 76 }}
        aria-label="Links"
        spellCheck={false}
        placeholder="One link on each line"
        value={(s.urls ?? []).join('\n')}
        onChange={(e) => set({ urls: e.target.value.split('\n') })}
      />
    );
  if (s.do === 'site')
    return (
      <div className="cols half" style={{ gap: 10 }}>
        <Field label="Site">
          {(i) => (
            <input id={i} className="input" value={s.url ?? ''} placeholder="example.com" onChange={(e) => set({ url: e.target.value })} />
          )}
        </Field>
        <Field label="Only pages like">
          {(i) => (
            <input id={i} className="input" value={s.keep ?? ''} placeholder="/blog/*" onChange={(e) => set({ keep: e.target.value })} />
          )}
        </Field>
        <Field label="At most">
          {(i) => (
            <input
              id={i}
              className="input"
              type="number"
              min={1}
              max={500}
              value={s.max ?? 20}
              onChange={(e) => set({ max: Math.max(1, +e.target.value || 1) })}
            />
          )}
        </Field>
      </div>
    );
  if (s.do === 'search')
    return (
      <div className="cols half" style={{ gap: 10 }}>
        <Field label="Search for">
          {(i) => <input id={i} className="input" value={s.query ?? ''} onChange={(e) => set({ query: e.target.value })} />}
        </Field>
        <Field label="Where">{(i) => <Pick id={i} value={s.source ?? 'web'} set={(v) => set({ source: v })} list={SOURCES} />}</Field>
      </div>
    );
  if (s.do === 'collection' || s.do === 'save')
    return cols.length ? (
      <Pick
        label="Collection"
        value={s.id ?? ''}
        set={(v) => set({ id: v })}
        list={[...(s.id ? [] : [{ id: '', name: 'Choose a collection' }]), ...cols]}
      />
    ) : (
      <p className="m">
        You don’t have a collection yet.{' '}
        <A to="/pages?type=collections" className="link">
          Make one
        </A>
      </p>
    );
  if (s.do === 'pick')
    return (
      <div>
        {(s.fields ?? []).map((f: any, i: number) => (
          <div key={i} className="row" style={{ marginBottom: 8 }}>
            <input
              className="input grow"
              aria-label="Name of the detail"
              placeholder="Name it, like Price"
              value={f.name}
              onChange={(e) => set({ fields: s.fields.map((x: any, k: number) => (k === i ? { ...x, name: e.target.value } : x)) })}
            />
            <span style={{ width: 140 }}>
              <Pick
                label="Kind of detail"
                value={f.type ?? 'text'}
                set={(v) => set({ fields: s.fields.map((x: any, k: number) => (k === i ? { ...x, type: v } : x)) })}
                list={TYPES}
              />
            </span>
            <Btn small i={Trash2} label="Remove" onClick={() => set({ fields: s.fields.filter((_: any, k: number) => k !== i) })} />
          </div>
        ))}
        <Btn small kind="line" i={Plus} onClick={() => set({ fields: [...(s.fields ?? []), { name: '' }] })}>
          Add a detail
        </Btn>
      </div>
    );
  if (s.do === 'keep')
    return (
      <div className="row wrap">
        <span style={{ width: 120 }}>
          {fields.length ? (
            <Pick
              label="Which detail"
              value={s.field ?? ''}
              set={(v) => set({ field: v })}
              list={[
                ...(fields.includes(s.field) ? [] : [{ id: s.field ?? '', name: s.field || 'Choose a detail' }]),
                ...fields.map((f) => ({ id: f, name: f })),
              ]}
            />
          ) : (
            <input
              className="input"
              aria-label="Which detail"
              placeholder="Title"
              value={s.field ?? ''}
              onChange={(e) => set({ field: e.target.value })}
            />
          )}
        </span>
        <span style={{ width: 140 }}>
          <Pick
            label="How"
            value={s.is ?? 'has'}
            set={(v) => set({ is: v })}
            list={[
              { id: 'has', name: 'mentions' },
              { id: 'not', name: 'doesn’t mention' },
              { id: 'below', name: 'is below' },
              { id: 'above', name: 'is above' },
            ]}
          />
        </span>
        <input
          className="input"
          style={{ width: 110, flex: '1 0 110px' }}
          aria-label="Value"
          value={s.value ?? ''}
          onChange={(e) => set({ value: e.target.value })}
        />
      </div>
    );
  if (s.do === 'tell')
    return (
      <Field label="What should the message say?" hint="Leave it empty and we’ll say how many we found.">
        {(i) => (
          <input
            id={i}
            className="input"
            value={s.title ?? ''}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="New lamps under $100"
          />
        )}
      </Field>
    );
  return null;
};
export const FlowEdit = ({ id }: { id?: string }) => {
  const q = useQuery();
  const tab = q.get('tab') ?? 'steps';
  const { data: d, problem } = useData(id ? `/automations/${id}` : null, (x) => (x.last?.state === 'running' ? 1000 : false));
  const { data: s } = useData('/side');
  const [f, set] = useState<any>(id ? null : { name: '', state: 'on', body: { every: 1440, cap: 50, steps: [{ do: 'read', urls: [] }] } });
  const [bad, fail] = useState<Problem | null>(null);
  const [dirty, mark] = useState(!id);
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  useEffect(() => {
    if (d && !f) set({ name: d.name, state: d.state, body: d.body });
  }, [d]); // eslint-disable-line
  if (problem)
    return (
      <Screen
        path={[
          ['Watching', '/watching'],
          ['Automations', '/watching?tab=automations'],
        ]}
        title="Not here"
      >
        <Sorry p={problem} />
      </Screen>
    );
  if (!f)
    return (
      <Screen title="Opening…">
        <div>
          <Wait tall />
        </div>
      </Screen>
    );
  const up = (x: any) => {
    set((o: any) => ({ ...o, ...x }));
    mark(true);
  };
  const steps = f.body.steps;
  const put = (l: any[]) => up({ body: { ...f.body, steps: l } });
  const fields = steps
    .filter((x: any) => x.do === 'pick')
    .flatMap((x: any) => (x.fields ?? []).map((y: any) => y.name))
    .filter(Boolean);
  const move = (i: number, by: number) => {
    const l = [...steps];
    const [x] = l.splice(i, 1);
    l.splice(i + by, 0, x);
    put(l);
  };
  const save = async (): Promise<string | null> => {
    fail(null);
    const body = {
      ...f.body,
      steps: steps.map((x: any) => (x.do === 'read' ? { ...x, urls: (x.urls ?? []).map((u: string) => u.trim()).filter(Boolean) } : x)),
    };
    const odd = body.steps.find((x: any) => x.do === 'read')?.urls.find((u: string) => !looksLikeLink(u));
    if (odd) {
      fail({ reason: '', title: `“${odd.slice(0, 40)}” isn’t a link`, body: '' });
      return null;
    }
    try {
      const b = { name: f.name || brief(f.body), state: f.state, body };
      const r = await api(id ? 'PUT' : 'POST', `/automations${id ? `/${id}` : ''}`, b);
      changed();
      mark(false);
      return r.id;
    } catch (e) {
      fail(troubleOf(e));
      return null;
    }
  };
  const run = async (trial: boolean) => {
    const x = dirty ? await save() : id!;
    if (!x) return;
    const r = await post(`/automations/${x}/run`, { trial });
    changed();
    go(`/automations/${x}/runs/${r.id}`);
  };
  return (
    <Screen
      path={[
        ['Watching', '/watching'],
        ['Automations', '/watching?tab=automations'],
      ]}
      title={id ? (d?.name ?? '') : 'New automation'}
      soft={id ? undefined : 'that runs by itself'}
      acts={
        edit && (
          <>
            {id && (
              <Menu
                label="More"
                i={Ellipsis}
                list={[
                  (d?.versions.length ?? 0) > 1 && {
                    name: 'Earlier versions',
                    i: History,
                    do: () => setQuery({ tab: 'versions' }),
                  },
                  {
                    name: 'Delete',
                    i: Trash2,
                    bad: true,
                    do: async () => {
                      if (await sure('Delete this automation?', 'Its past runs go too.')) {
                        await api('DELETE', `/automations/${id}`);
                        changed();
                        go('/watching?tab=automations');
                      }
                    },
                  },
                ]}
              />
            )}
            <Btn i={Play} onClick={() => run(true)}>
              Try it
            </Btn>
            {dirty ? (
              <Btn
                kind="main"
                onClick={async () => {
                  const x = await save();
                  if (x) {
                    say('Saved');
                    if (!id) go(`/automations/${x}`);
                  }
                }}
              >
                Save
              </Btn>
            ) : (
              <Btn kind="main" i={Play} onClick={() => run(false)}>
                Run now
              </Btn>
            )}
          </>
        )
      }
    >
      <div>
        {id && (
          <Tabs
            list={[
              { id: 'steps', name: 'Steps' },
              { id: 'runs', name: 'Past runs', n: d?.runs.length || undefined },
            ]}
            on={tab}
            set={(t) => setQuery({ tab: t === 'steps' ? null : t })}
            right={
              <span className="row">
                <span>{f.state === 'on' ? 'On' : 'Off'}</span>
                <Switch
                  label="Runs by itself"
                  on={f.state === 'on'}
                  disabled={!edit}
                  set={async (v) => {
                    set((o: any) => ({ ...o, state: v ? 'on' : 'off' }));
                    if (id && d) {
                      await api('PUT', `/automations/${id}`, { name: d.name, body: d.body, state: v ? 'on' : 'off' });
                      changed();
                    }
                  }}
                />
              </span>
            }
          />
        )}
        {tab === 'runs' && d ? (
          <Runs d={d} />
        ) : tab === 'versions' && d ? (
          <div className="table">
            {d.versions.map((v: any) => (
              <div key={v.version} className="tr" style={{ gridTemplateColumns: '1fr auto' }}>
                <span>
                  <b className="b">Version {v.version}</b>
                  {v.version === d.version && <span className="m"> (now)</span>}
                  <span className="m s" style={{ display: 'block' }}>
                    {brief(v.body)}, saved {mid(ago(v.at))}
                  </span>
                </span>
                {v.version !== d.version && edit && (
                  <Btn
                    small
                    kind="line"
                    onClick={() => {
                      up({ body: v.body });
                      setQuery({ tab: null });
                      say('Brought back. Save to keep it');
                    }}
                  >
                    Go back to this
                  </Btn>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ paddingTop: id ? 22 : 8 }}>
            {!id && (
              <div className="row wrap" style={{ marginBottom: 20, gap: 8 }}>
                <span className="m" style={{ marginRight: 6 }}>
                  Start from
                </span>
                {Object.entries(START).map(([k, x]) => (
                  <button
                    key={k}
                    type="button"
                    className="chip"
                    onClick={() => {
                      set({ state: 'on', name: x.name, body: structuredClone(x.body) });
                      mark(true);
                    }}
                  >
                    {x.name}
                  </button>
                ))}
              </div>
            )}
            <div className="cols c2" style={{ alignItems: 'start' }}>
              <div>
                <Field label="Name">
                  {(i) => (
                    <input
                      id={i}
                      className="input"
                      value={f.name}
                      disabled={!edit}
                      onChange={(e) => up({ name: e.target.value })}
                      placeholder={brief(f.body)}
                    />
                  )}
                </Field>
                <h2 className="sec" style={{ margin: '24px 0 12px' }}>
                  Steps
                </h2>
                <ol className="flow">
                  {steps.map((x: any, i: number) => {
                    const t = STEP[x.do];
                    const body = Step({
                      s: x,
                      set: (y) => put(steps.map((z: any, k: number) => (k === i ? { ...z, ...y } : z))),
                      cols: s?.collections ?? [],
                      fields,
                    });
                    return (
                      <li key={i}>
                        <div className="flowcard">
                          <header>
                            <Tile i={t.i} s={44} />
                            <span className="grow">
                              <span style={{ fontSize: 20, letterSpacing: '-.035em' }}>{t.name}</span>
                              <span className="m s" style={{ display: 'block' }}>
                                {t.about}
                              </span>
                            </span>
                            {edit && (
                              <span className="row" style={{ gap: 0 }}>
                                {i > 1 && <Btn small i={ArrowUp} label="Move up" onClick={() => move(i, -1)} />}
                                {i > 0 && i < steps.length - 1 && <Btn small i={ArrowDown} label="Move down" onClick={() => move(i, 1)} />}
                                {steps.length > 1 && (
                                  <Btn
                                    small
                                    i={Trash2}
                                    label="Remove step"
                                    onClick={() => put(steps.filter((_: any, k: number) => k !== i))}
                                  />
                                )}
                              </span>
                            )}
                          </header>
                          {body && (
                            <fieldset disabled={!edit} className="in" style={{ border: 0, margin: 0 }}>
                              {body}
                            </fieldset>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {edit && (
                  <Menu
                    label="Add a step"
                    kind="line"
                    i={Plus}
                    align="left"
                    list={Object.entries(STEP)
                      .filter(([, v]) => !v.start)
                      .map(([k, v]) => ({
                        name: v.name,
                        i: v.i,
                        about: v.about,
                        do: () =>
                          put([
                            ...steps,
                            {
                              do: k,
                              ...(k === 'pick'
                                ? { fields: [{ name: 'Name' }] }
                                : k === 'keep'
                                  ? { field: fields[0] ?? 'Title', is: 'has', value: '' }
                                  : {}),
                            },
                          ]),
                      }))}
                  >
                    Add a step
                  </Menu>
                )}
                <div style={{ marginTop: 14 }}>
                  <Wrong p={bad} />
                </div>
              </div>
              <div className="stack">
                <Card title="Starts with">
                  <Pick
                    label="Starts with"
                    value={steps[0].do}
                    set={(v) => put([{ do: v, ...(v === 'read' ? { urls: [] } : {}) }, ...steps.slice(1)])}
                    list={Object.entries(STEP)
                      .filter(([, v]) => v.start)
                      .map(([k, v]) => ({ id: k, name: v.name }))}
                  />
                </Card>
                <Card title="Runs">
                  <Pick label="How often" value={String(f.body.every)} set={(v) => up({ body: { ...f.body, every: +v } })} list={EVERY} />
                  {id && d?.next_at && f.state === 'on' && !dirty && (
                    <p className="m s" style={{ marginTop: 10 }}>
                      Next: {soon(d.next_at)}
                    </p>
                  )}
                </Card>
                <Card title="Most it can spend">
                  <div className="row">
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={2000}
                      style={{ width: 96 }}
                      value={f.body.cap}
                      aria-label="Most credits each time"
                      onChange={(e) => up({ body: { ...f.body, cap: Math.max(1, Math.min(2000, +e.target.value || 1)) } })}
                    />
                    <span className="m">credits each time</span>
                  </div>
                  <p className="m s" style={{ marginTop: 10 }}>
                    It stops when it gets there. “Try it” runs the steps without saving or telling anyone.
                  </p>
                </Card>
              </div>
            </div>
          </div>
        )}
      </div>
    </Screen>
  );
};
const Runs = ({ d }: { d: any }) =>
  !d.runs.length ? (
    <Empty i={History} title="It hasn’t run yet">
      Press Try it to see what each step does.
    </Empty>
  ) : (
    <div className="table">
      {d.runs.map((r: any) => (
        <A key={r.id} to={`/automations/${d.id}/runs/${r.id}`} className="tr">
          <span>
            <span className="b">
              {r.state === 'failed' ? (
                <span className="status">
                  <i className="dot bad" />
                  Didn’t finish
                </span>
              ) : (
                many(r.count, 'result')
              )}
            </span>
            <span className="m s" style={{ display: 'block' }}>
              {r.input.trial ? 'You tried it' : r.input.by === 'schedule' ? 'By itself' : 'You ran it'}, {many(r.credits, 'credit')}
            </span>
          </span>
          <span className="m end time nw">{when(r.created)}</span>
        </A>
      ))}
    </div>
  );
export const RunScreen = ({ id, run }: { id: string; run: string }) => {
  const { data: r, problem } = useData(`/runs/${run}`, (x) => (x.state === 'running' ? 800 : false));
  if (problem)
    return (
      <Screen title="Not here">
        <Sorry p={problem} />
      </Screen>
    );
  if (!r)
    return (
      <Screen title="Opening…">
        <div>
          <Wait tall />
        </div>
      </Screen>
    );
  const rows = r.result.rows ?? [];
  const head = [...new Set<string>(rows.flatMap((x: any) => Object.keys(x.values)))];
  return (
    <Screen
      path={[
        ['Automations', '/watching?tab=automations'],
        [r.title, `/automations/${id}?tab=runs`],
      ]}
      title={
        r.state === 'running'
          ? 'Running…'
          : r.state === 'failed'
            ? 'It didn’t finish'
            : rows.length
              ? many(rows.length, 'result')
              : 'Nothing to report this time'
      }
      label={when(r.created)}
      under={
        <p className="m" style={{ marginTop: 14 }}>
          {when(r.created)}.{' '}
          {r.input.trial ? 'A try. Nothing was saved or sent.' : r.input.by === 'schedule' ? 'It ran by itself.' : 'You ran it.'}{' '}
          {r.finished ? `Took ${took(r.finished - r.created)}, ` : ''}
          {many(r.credits, 'credit')}.
        </p>
      }
      acts={
        rows.length > 0 && (
          <Menu
            label="Export"
            i={Download}
            list={[
              { name: 'Table, CSV', href: `/api/runs/${run}/export?as=csv`, save: true },
              { name: 'Excel', href: `/api/runs/${run}/export?as=xlsx`, save: true },
            ]}
          >
            Export
          </Menu>
        )
      }
    >
      <div>
        <div className="cols c2" style={{ alignItems: 'start' }}>
          <Card title="Results" pad={false} className="padhead">
            {r.result.summary && (
              <p className="prompt" style={{ padding: '0 28px 16px' }}>
                {r.result.summary}
              </p>
            )}
            {!rows.length ? (
              <p className="m" style={{ padding: '0 28px 28px' }}>
                {r.state === 'failed' ? 'It stopped before there was anything to show.' : 'No rows were left at the end.'}
              </p>
            ) : (
              <div className="scroll" style={{ maxHeight: 560 }}>
                <table className="grid">
                  <thead>
                    <tr>{head.length ? head.map((h) => <th key={h}>{h}</th>) : <th>Page</th>}</tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 200).map((x: any, i: number) => (
                      <tr key={i} className={x.page ? 'go' : ''} onClick={() => x.page && go(`/pages/${x.page}`)}>
                        {head.length ? head.map((h) => <td key={h}>{x.values[h]}</td>) : <td>{x.title}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title="What each step did">
            <ul className="steps">
              {(r.result.steps ?? []).map((s: any, i: number) => (
                <li key={i}>
                  <span className={`n ${s.state}`}>
                    {s.state === 'working' ? (
                      <span className="spin" />
                    ) : (
                      <Icon
                        i={s.state === 'failed' ? CircleAlert : s.state === 'skipped' ? CircleSlash : (STEP[s.do]?.i ?? CheckCheck)}
                        s={16}
                      />
                    )}
                  </span>
                  <div>
                    <div className="b">{s.what}</div>
                    <div className={s.state === 'failed' ? 'bad' : 'm'}>{s.note}</div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </Screen>
  );
};
void date;
void num;

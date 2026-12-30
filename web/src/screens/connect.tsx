import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowUp,
  Bell,
  BookOpen,
  Bot,
  Copy,
  KeyRound,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Webhook,
} from 'lucide-react';
import {
  ago,
  api,
  changed,
  copyText,
  go,
  many,
  num,
  post,
  setQuery,
  took,
  troubleOf,
  useData,
  useQuery,
  when,
  type Problem,
  mid,
} from '../lib.ts';
import {
  A,
  Btn,
  Card,
  Code,
  Dialog,
  Dot,
  Empty,
  Field,
  Icon,
  Pick,
  say,
  Seg,
  Sorry,
  sure,
  Switch,
  Tabs,
  Tick,
  Tile,
  useMe,
  Wait,
  Wrong,
} from '../ui.tsx';
import { Screen } from '../shell.tsx';
import { SettingsFrame } from './settings.tsx';
import { WatchTabs } from './watching.tsx';
import { LANGS, samples } from './page.tsx';

const TABS = [
  { id: 'assistants', name: 'AI assistants', i: Bot },
  { id: 'keys', name: 'Your own apps', i: KeyRound },
  { id: 'docs', name: 'Guide for developers', i: BookOpen },
];
const Frame_ = ({ on, acts, children }: { on: string; acts?: ReactNode; children: ReactNode }) => {
  const me = useMe();
  return (
    <Screen
      title="Connect apps"
      soft={on === 'keys' ? 'of your own' : on === 'docs' ? 'with a few lines' : 'and let them read for you'}
      most="xl"
      acts={me.user?.role === 'owner' && acts}
    >
      <div>
        <Tabs list={TABS} on={on} set={(t) => go(t === 'assistants' ? '/connect' : `/connect/${t}`)} />
        <div style={{ paddingTop: 22 }}>
          {me.user?.role !== 'owner' && on !== 'docs' ? (
            <Empty i={KeyRound} title="Only the owner can see this">
              Ask them if you need a key.
            </Empty>
          ) : (
            children
          )}
        </div>
      </div>
    </Screen>
  );
};

export const Assistants = () => {
  const me = useMe();
  const [mine, setMine] = useState('');
  const { data: k } = useData(me.user?.role === 'owner' ? '/keys' : null, () => (mine ? 3000 : false));
  const [have, show] = useState(false);
  const works = mine && (k?.keys ?? []).find((x: any) => x.id === mine)?.last_used;
  const [app, set] = useState('claude-code');
  const [key, made] = useState('');
  const url = `${me.url}/mcp`;
  const K = key || 'YOUR_KEY';
  const name = me.app.toLowerCase().replace(/\W+/g, '-');
  const local = /^http:\/\/(localhost|127\.)/.test(me.url);
  const conf: Record<string, { name: string; how: string[]; title: string; text: string }> = {
    'claude-code': {
      name: 'Claude Code',
      how: ['Open a terminal.', 'Paste this and press Enter.', 'Start Claude Code and ask it to read a page.'],
      title: 'In your terminal',
      text: `claude mcp add --transport http ${name} \\\n  ${url} \\\n  --header "Authorization: Bearer ${K}"`,
    },
    'claude-desktop': {
      name: 'Claude for desktop',
      how: [
        'In Claude, open Settings, then Developer, then Edit Config.',
        'Paste this into the file and save it.',
        'Close Claude and open it again.',
      ],
      title: 'claude_desktop_config.json',
      text: JSON.stringify(
        {
          mcpServers: {
            [name]: {
              command: me.node ?? 'node',
              args: [`${me.folder ?? '/path/to/this-app'}${me.folder?.includes('\\') ? '\\server\\' : '/server/'}mcp-stdio.mjs`],
              env: { APP_URL: url, APP_KEY: K },
            },
          },
        },
        null,
        2,
      ),
    },
    cursor: {
      name: 'Cursor',
      how: [
        'In Cursor, open Settings, then MCP, then Add new server.',
        'Paste this into the file and save it.',
        'Ask Cursor to read a page.',
      ],
      title: '~/.cursor/mcp.json',
      text: JSON.stringify({ mcpServers: { [name]: { url, headers: { Authorization: `Bearer ${K}` } } } }, null, 2),
    },
    vscode: {
      name: 'VS Code',
      how: ['Make a file called .vscode/mcp.json in your project.', 'Paste this into it and save.', 'Open Copilot Chat in agent mode.'],
      title: '.vscode/mcp.json',
      text: JSON.stringify({ servers: { [name]: { type: 'http', url, headers: { Authorization: `Bearer ${K}` } } } }, null, 2),
    },
    other: {
      name: 'Something else',
      how: [
        'Add a remote MCP server in your app.',
        'Use this address and send the key with it.',
        'Your assistant will see the list of things it can do.',
      ],
      title: 'What your app needs',
      text: `Address: ${url}\nHeader:  Authorization: Bearer ${K}`,
    },
  };
  const c = conf[app];
  return (
    <Frame_ on="assistants">
      <h2 className="title">Let your AI assistant read the web for you</h2>
      <p className="m" style={{ margin: '10px 0 26px', maxWidth: 640 }}>
        Connect it once. Then ask it things like “read this page” or “what changed on their pricing page?”, and it uses this app to find
        out.
      </p>
      <Seg label="Which assistant" list={Object.entries(conf).map(([id, x]) => ({ id, name: x.name }))} on={app} set={set} />
      <div className="cols c2" style={{ marginTop: 18, alignItems: 'start', gap: 12 }}>
        <div className="stack">
          {!key && (
            <Card>
              <div className="between wraps">
                <div>
                  <p className="b">First, make a key for it</p>
                  <p className="m">So you can see what it does and switch it off any time. Then we show you what to paste.</p>
                </div>
                <Btn
                  kind="main"
                  i={KeyRound}
                  onClick={async () => {
                    const r = await post('/keys', {
                      name: c.name,
                      can: ['read', 'search', 'watch', 'save', 'answer'],
                      sites: [],
                      limit: 500,
                    });
                    made(r.key);
                    setMine(r.id);
                    changed();
                    say('Key made, and added below');
                  }}
                >
                  Make a key
                </Btn>
              </div>
            </Card>
          )}
          {!key && !have && (
            <p>
              <button type="button" className="link" onClick={() => show(true)}>
                I already have a key
              </button>
            </p>
          )}
          {(key || have) && <Code title={c.title} text={c.text} />}
          {have && !key && <p className="m s">Put your own key where it says YOUR_KEY.</p>}
          {(key || have) && app === 'claude-desktop' && !me.folder && (
            <p className="m s">
              This one needs a copy of the app’s folder on your own computer. Put where it is in place of /path/to/this-app.
            </p>
          )}
          {key && (
            <Card>
              {works ? (
                <>
                  <p className="b">It’s connected</p>
                  <p className="m">
                    It just used this app for the first time.{' '}
                    <A to="/connect/keys" className="link">
                      See what it asked for
                    </A>
                  </p>
                </>
              ) : (
                <>
                  <p className="b">Your key is in the text above</p>
                  <p className="m">
                    We only show it this once. It can use up to 500 credits a month, and you can change that under Your own apps. This page
                    tells you when it works.
                  </p>
                </>
              )}
            </Card>
          )}
        </div>
        <Card title="How it goes">
          <ol className="steps">
            {c.how.map((h, i) => (
              <li key={h}>
                <span className="n">{i + 1}</span>
                <span style={{ paddingTop: 2 }}>{h}</span>
              </li>
            ))}
          </ol>
          {local && app === 'other' && (
            <p className="m s">This app runs on your own computer, so assistants on the web can’t reach it. Ones on this computer can.</p>
          )}
        </Card>
      </div>
      {!key && (k?.keys ?? []).some((x: any) => x.last_used) && (
        <p className="m" style={{ marginTop: 22 }}>
          Last used {mid(ago(Math.max(...k.keys.map((x: any) => x.last_used ?? 0))))}.{' '}
          <A to="/connect/keys" className="link">
            See what it asked for
          </A>
        </p>
      )}
    </Frame_>
  );
};
const KeyForm = ({ start, can, close, done }: { start?: any; can: any; close: () => void; done: (key?: string) => void }) => {
  const [n, name] = useState(start?.name ?? '');
  const [c, set] = useState<string[]>(start?.can ?? Object.keys(can));
  const [s, sites] = useState((start?.sites ?? []).join(', '));
  const [l, limit] = useState<string>(start ? String(start.month_limit ?? '') : '500');
  const [bad, fail] = useState<Problem | null>(null);
  return (
    <Dialog title={start ? `What ${start.name} can do` : 'New key'} close={close} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const b = { name: n, can: c, sites: s.split(/[\s,]+/).filter(Boolean), limit: l ? +l : null };
          try {
            if (start) {
              await api('PATCH', `/keys/${start.id}`, b);
              changed();
              done();
            } else {
              const r = await post('/keys', b);
              changed();
              done(r.key);
            }
          } catch (x) {
            fail(troubleOf(x));
          }
        }}
      >
        <div className="stack">
          <Field label="Name" hint="So you know which app is using it.">
            {(i) => <input id={i} className="input" value={n} onChange={(e) => name(e.target.value)} placeholder="My app" />}
          </Field>
          <div className="field">
            <label>It can</label>
            <div className="stack tight">
              {Object.entries<any>(can).map(([k, x]) => (
                <Tick key={k} on={c.includes(k)} set={(v) => set((o) => (v ? [...o, k] : o.filter((y) => y !== k)))}>
                  <b className="b">{x.name}</b> <span className="m">{x.about}</span>
                </Tick>
              ))}
            </div>
          </div>
          <div className="cols half" style={{ gap: 16 }}>
            <Field label="Most credits a month" hint="Leave empty for no limit of its own.">
              {(i) => <input id={i} className="input" type="number" min={1} value={l} onChange={(e) => limit(e.target.value)} />}
            </Field>
            <Field label="Only these sites" hint="Leave empty for any site.">
              {(i) => <input id={i} className="input" value={s} onChange={(e) => sites(e.target.value)} placeholder="example.com" />}
            </Field>
          </div>
          <Wrong p={bad} />
        </div>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit">
            {start ? 'Save' : 'Make key'}
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};
export const Keys = () => {
  const q = useQuery();
  const { data: d, problem } = useData('/keys');
  const [open, set] = useState<any>(q.get('new') ? 'new' : null);
  const [key, show] = useState('');
  return (
    <Frame_
      on="keys"
      acts={
        <Btn kind="main" i={Plus} onClick={() => set('new')}>
          New key
        </Btn>
      }
    >
      {problem ? (
        <Sorry p={problem} />
      ) : !d ? (
        <Wait tall />
      ) : !d.keys.length ? (
        <Empty
          i={KeyRound}
          title="No keys yet"
          action={
            <Btn kind="main" onClick={() => set('new')}>
              Make a key
            </Btn>
          }
        >
          A key lets another app use this one. Give each app its own, so you can switch one off without breaking the rest.
        </Empty>
      ) : (
        <div className="table keys">
          <div className="tr th" style={{ gridTemplateColumns: KC }}>
            <span>Name</span>
            <span>This month</span>
            <span>Last used</span>
            <span />
          </div>
          {d.keys.map((k: any) => (
            <div key={k.id} className="tr go" style={{ gridTemplateColumns: KC }} onClick={() => set(k)}>
              <span className="name">
                <Tile i={KeyRound} />
                <div>
                  <div className="b cut">{k.name}</div>
                  <div className="m cut">
                    {k.start}…,{' '}
                    {k.can.length === Object.keys(d.can).length
                      ? 'can do everything'
                      : k.can.map((x: string) => d.can[x]?.name.toLowerCase()).join(', ')}
                    {k.sites.length ? `, only ${k.sites.join(', ')}` : ''}
                  </div>
                </div>
              </span>
              <span className="under">
                {num(k.used)}
                {k.month_limit ? ` of ${num(k.month_limit)}` : ''} {k.used === 1 && !k.month_limit ? 'credit' : 'credits'}
              </span>
              <span className="m under">{ago(k.last_used)}</span>
              <span className="end">
                <Btn
                  small
                  i={Trash2}
                  label="Switch off"
                  onClick={async () => {
                    if (await sure(`Switch off “${k.name}”?`, 'Anything using it stops working right away.', 'Switch off')) {
                      await api('DELETE', `/keys/${k.id}`);
                      changed();
                    }
                  }}
                />
              </span>
            </div>
          ))}
        </div>
      )}
      {open && d && (
        <KeyForm
          start={open === 'new' ? undefined : open}
          can={d.can}
          close={() => {
            set(null);
            setQuery({ new: null });
          }}
          done={(k) => {
            set(null);
            setQuery({ new: null });
            if (k) show(k);
            else say('Saved');
          }}
        />
      )}
      {key && (
        <Dialog title="Here’s your key" close={() => show('')} wide>
          <p className="m" style={{ marginBottom: 14 }}>
            Copy it now. We don’t keep it, so we can’t show it again.
          </p>
          <Code title="Your key" text={key} />
          <div className="acts">
            <Btn
              kind="main"
              i={Copy}
              onClick={async () => {
                await copyText(key);
                say('Copied');
                show('');
              }}
            >
              Copy and close
            </Btn>
          </div>
        </Dialog>
      )}
      {!!d?.keys.length && <Asked />}
    </Frame_>
  );
};
const KC = 'minmax(0,2.4fr) minmax(0,1fr) minmax(0,.8fr) 40px';

export const Services = () => {
  const { data: d, problem } = useData('/services');
  const me = useMe();
  const own = me.user?.role === 'owner';
  const [add, set] = useState<{ kind: 'ai' | 'search'; brand: string } | null>(null);
  if (problem)
    return (
      <SettingsFrame on="services">
        <Sorry p={problem} />
      </SettingsFrame>
    );
  if (!d)
    return (
      <SettingsFrame on="services">
        <Card>
          <Wait tall />
        </Card>
      </SettingsFrame>
    );
  const Part = ({ kind, title, about }: { kind: 'ai' | 'search'; title: string; about: string }) => {
    const l = d.list.filter((x: any) => x.kind === kind);
    return (
      <section className="card pad">
        <h2 className="sec">{title}</h2>
        <p className="m" style={{ margin: '8px 0 18px', maxWidth: 620 }}>
          {about}
        </p>
        {l.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            {l.map((p: any, i: number) => (
              <div
                key={p.id}
                className="row chan"
                style={{ padding: '14px 0', borderTop: '1px solid var(--line)', gap: 14, flexWrap: 'wrap' }}
              >
                <Tile i={kind === 'ai' ? Sparkles : Search} s={48} />
                <div className="grow">
                  <div className="b">
                    {p.name}
                    {l.length > 1 && (
                      <span className="m s" style={{ fontWeight: 400 }}>
                        {' '}
                        {i === 0 ? 'Used first' : 'If the one above fails'}
                      </span>
                    )}
                  </div>
                  <div className="m s">
                    {p.model ? `${p.model}. ` : ''}
                    {p.state === 'trouble' ? '' : p.calls ? `Used ${many(p.calls, 'time')}, about ${took(p.speed)} each` : 'Ready'}
                  </div>
                  {p.state === 'trouble' && (
                    <Dot level="bad">
                      <span className="s">{p.last_error}</span>
                    </Dot>
                  )}
                </div>
                {own && (
                  <>
                    {i > 0 && (
                      <Btn
                        small
                        i={ArrowUp}
                        label="Use this one first"
                        onClick={async () => {
                          await api('PATCH', `/services/${p.id}`, { up: true });
                          changed();
                        }}
                      />
                    )}
                    <Btn
                      small
                      i={RefreshCw}
                      label="Check that it works"
                      onClick={async () => {
                        const r = await post(`/services/${p.id}/test`);
                        changed();
                        say(r.ok ? 'It works' : r.why, r.ok ? undefined : 'bad');
                      }}
                    />
                    <Switch
                      label={`Use ${p.name}`}
                      on={p.state !== 'off'}
                      set={async (v) => {
                        await api('PATCH', `/services/${p.id}`, { state: v ? 'on' : 'off' });
                        changed();
                      }}
                    />
                    <Btn
                      small
                      i={Trash2}
                      label="Remove"
                      onClick={async () => {
                        if (await sure(`Remove ${p.name}?`, 'Its key is deleted from this app.', 'Remove')) {
                          await api('DELETE', `/services/${p.id}`);
                          changed();
                        }
                      }}
                    />
                  </>
                )}
              </div>
            ))}
          </div>
        )}
        {own && (
          <div className="cols half" style={{ gap: 8 }}>
            {Object.entries<any>(kind === 'ai' ? d.ai : d.search).map(([k, x]) => (
              <button key={k} type="button" className="card" style={{ padding: '18px 20px' }} onClick={() => set({ kind, brand: k })}>
                <span className="row">
                  <b className="b grow">{x.name}</b>
                  <Icon i={Plus} c="m" />
                </span>
                <span className="m s" style={{ display: 'block', marginTop: 2 }}>
                  {x.about}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    );
  };
  return (
    <SettingsFrame on="services">
      <Part
        kind="ai"
        title="AI models"
        about="Writes answers, finds details we can’t find by ourselves, and sums things up. You pay the company behind it directly, with your own key. Everything else works without one."
      />
      <Part
        kind="search"
        title="Web search"
        about="Searching the whole web needs a search service. Wikipedia, research papers and tech news are free and already on."
      />
      <p className="m s">Keys are locked away on this computer and never shown again. They only go to the service they belong to.</p>
      {add && <AddService o={add} brand={(add.kind === 'ai' ? d.ai : d.search)[add.brand]} close={() => set(null)} />}
    </SettingsFrame>
  );
};
const AddService = ({ o, brand, close }: { o: { kind: 'ai' | 'search'; brand: string }; brand: any; close: () => void }) => {
  const [k, key] = useState('');
  const [u, url] = useState(o.brand === 'local' ? brand.url : '');
  const [m, model] = useState('');
  const [l, list] = useState<string[] | null>(null);
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  const ai = o.kind === 'ai';
  const find = async () => {
    wait(true);
    fail(null);
    try {
      const r = await post('/services/models', { brand: o.brand, secret: k, url: u });
      list(r.models);
      model(r.models[0] ?? '');
      if (!r.models.length) fail({ reason: '', title: 'It didn’t list any models', body: 'Type the name of one below.' });
    } catch (e) {
      fail(troubleOf(e));
      if (['other', 'local'].includes(o.brand)) list([]);
    } finally {
      wait(false);
    }
  };
  return (
    <Dialog title={`Connect ${brand.name}`} close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (ai && !l) return find();
          wait(true);
          fail(null);
          try {
            const r = await post('/services', { ...o, secret: k || undefined, url: u || undefined, model: m || undefined });
            changed();
            if (r.ok) {
              say(`${brand.name} is connected`);
              close();
            } else {
              say(`Saved, but it didn’t work: ${r.why}`, 'bad');
              close();
            }
          } catch (x) {
            fail(troubleOf(x));
          } finally {
            wait(false);
          }
        }}
      >
        <div className="stack">
          {brand.needs.includes('url') && (
            <Field label="Address">
              {(i) => (
                <input
                  id={i}
                  className="input"
                  value={u}
                  onChange={(e) => {
                    url(e.target.value);
                    list(null);
                  }}
                  placeholder="https://"
                />
              )}
            </Field>
          )}
          {brand.needs.includes('secret') && (
            <Field
              label="Key"
              hint={
                o.brand === 'other'
                  ? 'Leave empty if it doesn’t need one.'
                  : brand.name === 'Claude'
                    ? 'Make one at platform.claude.com. It’s billed apart from a Claude plan.'
                    : brand.name === 'OpenAI'
                      ? 'Make one at platform.openai.com. It’s billed apart from a ChatGPT plan.'
                      : `You’ll find it in your ${brand.name} account.`
              }
            >
              {(i) => (
                <input
                  id={i}
                  className="input"
                  type="password"
                  autoComplete="off"
                  value={k}
                  onChange={(e) => {
                    key(e.target.value);
                    list(null);
                  }}
                />
              )}
            </Field>
          )}
          {ai && l && (
            <Field label="Model" hint="You can change it later.">
              {(i) =>
                l.length ? (
                  <Pick id={i} value={m} set={model} list={l.map((x) => ({ id: x, name: x }))} />
                ) : (
                  <input id={i} className="input" value={m} onChange={(e) => model(e.target.value)} />
                )
              }
            </Field>
          )}
          <Wrong p={bad} />
        </div>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit" busy={busy}>
            {ai && !l ? 'Next' : 'Connect'}
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};

const CH: Record<string, any> = { webhook: Webhook, slack: MessageSquare, discord: MessageSquare, telegram: Send, email: Mail };
const list = (l: string[]) => l.join(', ').replace(/, ([^,]*)$/, ' or $1');
const AlertsFrame = ({ children }: { children: ReactNode }) => {
  const me = useMe();
  const { data: w } = useData('/watching');
  return (
    <Screen title="Watching" soft="and where we tell you" most="xl">
      <div>
        <WatchTabs
          on="alerts"
          fresh={me.user && w ? w.changes.filter((c: any) => !c.seen).length + w.news.filter((c: any) => !c.seen).length : 0}
          pages={w?.watches.length}
        />
        <div style={{ paddingTop: 22 }}>
          {me.user?.role === 'owner' ? (
            children
          ) : (
            <Empty i={Bell} title="Only the owner can change this">
              You always see what’s new in the app.
            </Empty>
          )}
        </div>
      </div>
    </Screen>
  );
};
export const Alerts = () => {
  const { data: d, problem } = useData('/channels');
  const [add, set] = useState<string | null>(null);
  const [secret, show] = useState('');
  if (problem)
    return (
      <AlertsFrame>
        <Sorry p={problem} />
      </AlertsFrame>
    );
  if (!d)
    return (
      <AlertsFrame>
        <Wait tall />
      </AlertsFrame>
    );
  return (
    <AlertsFrame>
      <h2 className="title">Where should we tell you?</h2>
      <p className="m" style={{ margin: '10px 0 20px' }}>
        You always see it in the app, under What’s new. Add other places here.
      </p>
      {d.list.length > 0 && (
        <div style={{ marginBottom: 26 }}>
          {d.list.map((h: any, i: number) => (
            <div
              key={h.id}
              className="row chan"
              style={{ padding: '16px 0', gap: 14, borderTop: '1px solid var(--line)', flexWrap: 'wrap' }}
            >
              <Tile i={CH[h.kind]} s={48} />
              <div className="grow">
                <div className="b">{h.name}</div>
                <div className="m s">
                  {h.events.length
                    ? `When ${list(h.events.map((e: string) => d.events[e].replace(/^[A-Z]/, (x: string) => x.toLowerCase())))}`
                    : 'Everything'}
                  {h.last && h.last.state === 'sent' ? `. Last message ${mid(ago(h.last.at))}` : ''}
                </div>
                {h.last?.state === 'failed' && (
                  <Dot level="bad">
                    <span className="s">The last message didn’t get through: {h.last.error}</span>
                  </Dot>
                )}
              </div>
              <Btn
                small
                kind="line"
                onClick={async () => {
                  const r = await post(`/channels/${h.id}/test`);
                  changed();
                  say(
                    r.state === 'sent' ? 'Sent. Check that it arrived' : `It didn’t get through: ${r.error}`,
                    r.state === 'sent' ? undefined : 'bad',
                  );
                }}
              >
                Send a test
              </Btn>
              <Switch
                label={`Send to ${h.name}`}
                on={h.state === 'on'}
                set={async (v) => {
                  await api('PATCH', `/channels/${h.id}`, { state: v ? 'on' : 'off' });
                  changed();
                }}
              />
              <Btn
                small
                i={Trash2}
                label="Remove"
                onClick={async () => {
                  if (await sure(`Stop sending to ${h.name}?`, '', 'Remove')) {
                    await api('DELETE', `/channels/${h.id}`);
                    changed();
                  }
                }}
              />
            </div>
          ))}
        </div>
      )}
      <div className="cols c3" style={{ gap: 12 }}>
        {Object.entries<any>(d.kinds).map(([k, x]) => (
          <button key={k} type="button" className="card" style={{ padding: '18px 20px' }} onClick={() => set(k)}>
            <span className="row">
              <Icon i={CH[k]} c="m" />
              <b className="b grow">{x.name}</b>
              <Icon i={Plus} c="m" />
            </span>
            <span className="m s" style={{ display: 'block', marginTop: 4 }}>
              {x.about}
            </span>
          </button>
        ))}
      </div>
      {d.sent.length > 0 && (
        <section style={{ marginTop: 34 }}>
          <h2 className="sec" style={{ marginBottom: 6 }}>
            Messages we sent
          </h2>
          <div className="table slim">
            {d.sent.slice(0, 20).map((x: any) => (
              <div key={x.id} className="tr" style={{ gridTemplateColumns: 'minmax(0,1fr) 220px auto 110px' }}>
                <span className="cut">
                  {x.body?.title}
                  <span className="m s"> to {x.name}</span>
                </span>
                <span className="under">
                  {x.state === 'failed' ? (
                    <Dot level="bad">
                      <span className="cut">{x.error}</span>
                    </Dot>
                  ) : x.state === 'waiting' ? (
                    <span className="m">{x.tries ? `Trying again, ${many(x.tries, 'try', 'tries')} so far` : 'On its way'}</span>
                  ) : (
                    <span className="m">Got through</span>
                  )}
                </span>
                <span className="end skip">
                  {x.state === 'failed' && (
                    <Btn
                      small
                      kind="line"
                      onClick={async () => {
                        const r = await post(`/sent/${x.id}/again`);
                        changed();
                        say(r.state === 'sent' ? 'Sent' : 'It still doesn’t get through', r.state === 'sent' ? undefined : 'bad');
                      }}
                    >
                      Send again
                    </Btn>
                  )}
                </span>
                <span className="m end time nw">{ago(x.at)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      {add && (
        <AddChannel
          kind={add}
          k={d.kinds[add]}
          events={d.events}
          close={() => set(null)}
          done={(s) => {
            set(null);
            if (s) show(s);
          }}
        />
      )}
      {secret && (
        <Dialog title="Check that messages come from us" close={() => show('')} wide>
          <p className="m" style={{ marginBottom: 14 }}>
            Every message is signed with this secret. Copy it now, we don’t show it again.
          </p>
          <Code title="Signing secret" text={secret} />
          <div style={{ height: 12 }} />
          <Code
            title="How to check it, in JavaScript"
            text={`import { createHmac, timingSafeEqual } from "node:crypto";\n\nexport function isOurs(headers, body, secret) {\n  const id = headers["x-webhook-id"], at = headers["x-webhook-timestamp"];\n  if (Math.abs(Date.now() / 1000 - at) > 300) return false; // too old\n  const want = "v1=" + createHmac("sha256", secret).update(\`\${id}.\${at}.\${body}\`).digest("hex");\n  const got = headers["x-webhook-signature"] ?? "";\n  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));\n}`}
          />
          <div className="acts">
            <Btn kind="main" onClick={() => show('')}>
              Done
            </Btn>
          </div>
        </Dialog>
      )}
    </AlertsFrame>
  );
};
const AddChannel = ({
  kind,
  k,
  events,
  close,
  done,
}: {
  kind: string;
  k: any;
  events: Record<string, string>;
  close: () => void;
  done: (s?: string) => void;
}) => {
  const [c, set] = useState<Record<string, string>>(kind === 'email' ? { port: '587' } : {});
  const [ev, setEv] = useState<string[]>(['change', 'price', 'stock', 'failed', 'limit', 'service']);
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  return (
    <Dialog title={`Connect ${k.name.charAt(0) === 'Y' ? 'your own app' : k.name}`} close={close} wide={kind === 'email'}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          fail(null);
          try {
            const r = await post('/channels', { kind, conf: c, events: ev });
            const t = await post(`/channels/${r.id}/test`);
            changed();
            say(
              t.state === 'sent' ? 'Connected. We sent a test' : `Saved, but the test didn’t get through: ${t.error}`,
              t.state === 'sent' ? undefined : 'bad',
            );
            done(r.secret);
          } catch (x) {
            fail(troubleOf(x));
          } finally {
            wait(false);
          }
        }}
      >
        <div className="stack">
          <div className={kind === 'email' ? 'cols half' : 'stack'} style={{ gap: 16 }}>
            {k.fields.map((f: any) => (
              <Field key={f.key} label={f.label}>
                {(i) => (
                  <input
                    id={i}
                    className="input"
                    type={f.secret ? 'password' : 'text'}
                    autoComplete="off"
                    placeholder={f.hint}
                    value={c[f.key] ?? ''}
                    onChange={(e) => set((o) => ({ ...o, [f.key]: e.target.value }))}
                  />
                )}
              </Field>
            ))}
          </div>
          <div className="field">
            <label>Tell me when</label>
            <div className="stack tight">
              {Object.entries(events).map(([e, n]) => (
                <Tick key={e} on={ev.includes(e)} set={(v) => setEv((o) => (v ? [...o, e] : o.filter((x) => x !== e)))}>
                  {n}
                </Tick>
              ))}
            </div>
          </div>
          <Wrong p={bad} />
        </div>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit" busy={busy} disabled={!ev.length}>
            Connect
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};

/** What each key was used for, under the keys themselves. */
const Asked = () => {
  const q = useQuery();
  const only = q.get('only') ?? '';
  const { data: d, problem } = useData<any[]>(`/requests?only=${only}`);
  const { data: one } = useData(q.get('id') ? `/requests/${q.get('id')}` : null);
  return (
    <section style={{ marginTop: 34 }}>
      <div className="between wraps" style={{ marginBottom: 10 }}>
        <h2 className="sec">What they asked for</h2>
        <Seg
          label="Show"
          list={[
            { id: '', name: 'All' },
            { id: 'tool', name: 'Assistants' },
            { id: 'api', name: 'Apps' },
            { id: 'failed', name: 'Failed' },
          ]}
          on={only}
          set={(x) => setQuery({ only: x || null })}
        />
      </div>
      {problem ? (
        <Sorry p={problem} />
      ) : !d ? (
        <Wait tall />
      ) : !d.length ? (
        <p className="m">{only ? 'Nothing here. Try another filter.' : 'Nothing yet. Each request shows up here with its answer.'}</p>
      ) : (
        <div className="table slim">
          {d.map((r) => (
            <div
              key={r.id}
              className="tr go"
              style={{ gridTemplateColumns: 'minmax(0,1.1fr) minmax(0,1.6fr) 110px 120px' }}
              onClick={() => setQuery({ id: r.id })}
            >
              <span className="cut">
                <b className="b">{r.title ?? r.path}</b> <span className="m s">{r.key ?? 'You'}</span>
              </span>
              <span className="m cut under">
                {r.body?.url ?? r.body?.query ?? r.body?.question ?? r.body?.id ?? (r.body?.urls ? many(r.body.urls.length, 'link') : '')}
              </span>
              <span className="under">
                {r.status >= 400 ? <Dot level="bad">Failed</Dot> : <span className="m">{many(r.credits, 'credit')}</span>}
              </span>
              <span className="m end time nw">{ago(r.at)}</span>
            </div>
          ))}
        </div>
      )}
      {one && (
        <Dialog title={one.title ?? one.path} close={() => setQuery({ id: null })} wide>
          <p className="m" style={{ marginBottom: 14 }}>
            {one.key ?? 'You'}, {mid(when(one.at))}. {one.status < 400 ? 'It worked' : 'It failed'} and took {took(one.ms)}.
          </p>
          <div className="stack">
            <Code title={`${one.method ?? 'POST'} ${one.path}`} text={JSON.stringify(one.body, null, 2)} max={200} />
            <Code
              title={`Answer, ${one.status}`}
              text={typeof one.answer === 'string' ? one.answer : JSON.stringify(one.answer, null, 2)}
              max={300}
            />
          </div>
          <div className="acts">
            <Btn
              kind="main"
              i={RotateCw}
              onClick={async () => {
                const r = await post(`/requests/${one.id}/again`);
                changed();
                setQuery({ id: r.id });
                say('Ran it again');
              }}
            >
              Run it again
            </Btn>
          </div>
        </Dialog>
      )}
    </section>
  );
};

export const Docs = () => {
  const q = useQuery();
  const { data: d } = useData('/docs');
  const me = useMe();
  const on = q.get('on') ?? 'read_page';
  const [l, lang] = useState('terminal');
  const a = d?.actions.find((x: any) => x.tool === on);
  const [t, set] = useState('');
  const [r, put] = useState<any>(null);
  useEffect(() => {
    if (a) {
      set(JSON.stringify(a.example, null, 2));
      put(null);
    }
  }, [a?.tool]); // eslint-disable-line
  const groups = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const x of d?.actions ?? []) m.set(x.group, [...(m.get(x.group) ?? []), x]);
    return [...m];
  }, [d]);
  const s =
    a && (samples({ url: me.url, path: a.path.replace('{id}', a.example.id ?? 'ID'), method: a.method, body: a.example }) as any)[l];
  return (
    <Frame_
      on="docs"
      acts={
        <Btn href="/v1/openapi.json" i={Copy}>
          OpenAPI file
        </Btn>
      }
    >
      {!d || !a ? (
        <Wait tall />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '230px minmax(0,1fr)', gap: 40 }} className="docs">
          <nav aria-label="What you can ask for">
            {groups.map(([g, x]) => (
              <div key={g} style={{ marginBottom: 14 }}>
                <p className="m s" style={{ padding: '4px 14px' }}>
                  {g}
                </p>
                <div className="nav">
                  {x.map((y) => (
                    <a
                      key={y.tool}
                      href={`?on=${y.tool}`}
                      aria-current={y.tool === on ? 'page' : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        setQuery({ on: y.tool });
                      }}
                    >
                      {y.title}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </nav>
          <div className="stack" style={{ gap: 20 }}>
            <div>
              <h2 className="title">{a.title}</h2>
              <p className="lead m" style={{ marginTop: 4 }}>
                {a.about}
              </p>
            </div>
            <div>
              <Seg label="Language" list={LANGS} on={l} set={lang} />
              <div style={{ height: 10 }} />
              <Code title={`${a.method} /v1${a.path}`} text={s} />
            </div>
            {a.inputs.length > 0 && (
              <Card title="What you send" pad={false} className="padhead">
                <div className="scroll">
                  <table className="grid">
                    <tbody>
                      {a.inputs.map((i: any) => (
                        <tr key={i.name}>
                          <td className="nw">
                            <b className="b mono">{i.name}</b>
                            {i.needed && <span className="m s"> needed</span>}
                          </td>
                          <td className="m nw">{i.type.length > 34 ? 'choice' : i.type}</td>
                          <td>
                            {i.about}
                            {i.type.length > 34 && (
                              <span className="m s" style={{ display: 'block' }}>
                                {i.type.split(' | ').join(', ')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
            <p>
              <b className="b">What you get back.</b>{' '}
              <span className="m">
                {a.answers}. When something goes wrong you get an error with a code, a title and a message in plain words.
              </span>
            </p>
            {me.user?.role === 'owner' && (
              <Card title="Try it here">
                <p className="m s" style={{ marginTop: -8, marginBottom: 10 }}>
                  It runs for real and uses your credits. Samples are free.
                </p>
                <textarea
                  aria-label="What to send"
                  value={t}
                  onChange={(e) => set(e.target.value)}
                  style={{ fontFamily: 'Geist Mono Variable, monospace', fontSize: 14, minHeight: 130 }}
                  spellCheck={false}
                />
                <div style={{ margin: '10px 0' }}>
                  <Btn
                    kind="main"
                    i={Send}
                    onClick={async () => {
                      try {
                        put(await post('/docs/run', { tool: a.tool, input: JSON.parse(t || '{}') }));
                      } catch (e) {
                        if (e instanceof SyntaxError) say('That isn’t valid JSON', 'bad');
                        else throw e;
                      }
                    }}
                  >
                    Send
                  </Btn>
                </div>
                {r && (
                  <Code title={r.status < 400 ? 'Answer' : `It failed, ${r.status}`} text={JSON.stringify(r.body, null, 2)} max={420} />
                )}
              </Card>
            )}
          </div>
        </div>
      )}
    </Frame_>
  );
};

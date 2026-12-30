import { useEffect, useState, type ReactNode } from 'react';
import { Copy, Download, HeartPulse, Lock, Monitor, Moon, Plus, Sparkles, Sun, Trash2, User, Users } from 'lucide-react';
import { ago, api, changed, copyText, go, many, post, size, took, troubleOf, useData, when, type Problem, mid } from '../lib.ts';
import { Btn, Card, Code, Dialog, Dot, Empty, Field, Pick, say, Seg, Sorry, sure, Switch, Tabs, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen, setLook } from '../shell.tsx';

const TABS = [
  { id: 'general', name: 'You', i: User },
  { id: 'services', name: 'AI and search', i: Sparkles },
  { id: 'people', name: 'People', i: Users },
  { id: 'privacy', name: 'Privacy', i: Lock },
  { id: 'health', name: 'Health', i: HeartPulse },
];
const SOFT: Record<string, string> = {
  general: 'for you',
  services: 'for AI and search',
  people: 'and who can open this',
  privacy: 'for what we keep',
  health: 'and how it’s running',
};
export const SettingsFrame = ({ on, children, acts }: { on: string; children: ReactNode; acts?: ReactNode }) => (
  <Screen
    as="loose"
    title="Settings"
    soft={SOFT[on]}
    most="xl"
    acts={acts}
    under={
      <div style={{ marginTop: 26 }}>
        <Tabs list={TABS} on={on} set={(t) => go(t === 'general' ? '/settings' : `/settings/${t}`)} />
      </div>
    }
  >
    <div className="settings">{children}</div>
  </Screen>
);
const Frame = SettingsFrame;
const Empty_ = (p: Parameters<typeof Empty>[0]) => (
  <Card>
    <Empty {...p} />
  </Card>
);
const Line = ({ title, about, children }: { title: string; about?: ReactNode; children: ReactNode }) => (
  <div className="between setrow">
    <div style={{ maxWidth: 480 }}>
      <p className="b">{title}</p>
      {about && <p className="m">{about}</p>}
    </div>
    <div style={{ flex: 'none' }}>{children}</div>
  </div>
);

export const General = () => {
  const me = useMe();
  const [n, set] = useState(me.user?.name ?? '');
  const [theme, look] = useState(() => localStorage.getItem('theme') ?? 'system');
  const [pw, open] = useState(false);
  useEffect(() => {
    const f = () => look(localStorage.getItem('theme') ?? 'system');
    window.addEventListener('theme', f);
    return () => window.removeEventListener('theme', f);
  }, []);
  const { data: s } = useData('/settings');
  const own = me.user?.role === 'owner';
  return (
    <Frame on="general">
      <Card>
        <form
          className="row"
          style={{ alignItems: 'flex-end' }}
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api('PATCH', '/me', { name: n });
              window.dispatchEvent(new Event('me'));
              say('Saved');
            } catch (x) {
              say(troubleOf(x).title, 'bad');
            }
          }}
        >
          <div className="grow">
            <Field label="Your name">{(i) => <input id={i} className="input" value={n} onChange={(e) => set(e.target.value)} />}</Field>
          </div>
          <Btn kind="line" type="submit" disabled={!n.trim() || n === me.user?.name}>
            Save
          </Btn>
        </form>
      </Card>
      <Card>
        <Line title="Light or dark">
          <Seg
            label="Light or dark"
            list={[
              { id: 'light', name: 'Light', i: Sun },
              { id: 'dark', name: 'Dark', i: Moon },
              { id: 'system', name: 'Like my device', i: Monitor },
            ]}
            on={theme}
            set={(t) => {
              look(t);
              setLook(t as 'light');
            }}
          />
        </Line>
        {s && own && (
          <Line title="Language to ask for" about="Some sites show a different page for each language.">
            <Pick
              label="Language to ask for"
              value={s.language}
              set={async (v) => {
                await api('PATCH', '/settings', { language: v });
                changed();
              }}
              list={[
                ['', 'Whatever the site picks'],
                ['en-US', 'English'],
                ['es', 'Spanish'],
                ['fr', 'French'],
                ['de', 'German'],
                ['pt', 'Portuguese'],
                ['it', 'Italian'],
                ['hi', 'Hindi'],
                ['te', 'Telugu'],
                ['ja', 'Japanese'],
                ['zh-CN', 'Chinese'],
                ['ar', 'Arabic'],
              ].map(([id, name]) => ({ id, name }))}
            />
          </Line>
        )}
        <Line
          title="Password"
          about={me.locked ? `You sign in with ${me.user?.email}.` : 'This app only opens on this computer, so it doesn’t ask for one yet.'}
        >
          <Btn kind="line" onClick={() => open(true)}>
            {me.locked ? 'Change password' : 'Set a password'}
          </Btn>
        </Line>
        {me.locked && (
          <Line title="Sign out" about="On this device.">
            <Btn
              kind="line"
              onClick={async () => {
                await post('/sign-out');
                window.dispatchEvent(new Event('me'));
                go('/sign-in');
              }}
            >
              Sign out
            </Btn>
          </Line>
        )}
      </Card>
      {pw && <Password close={() => open(false)} />}
    </Frame>
  );
};
const Password = ({ close }: { close: () => void }) => {
  const me = useMe();
  const [f, set] = useState({ email: me.user?.email ?? '', old: '', pass: '' });
  const [bad, fail] = useState<Problem | null>(null);
  return (
    <Dialog title={me.locked ? 'Change password' : 'Set a password'} close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await post('/password', f);
            window.dispatchEvent(new Event('me'));
            say('Saved');
            close();
          } catch (x) {
            fail(troubleOf(x));
          }
        }}
      >
        <div className="stack">
          <Field label="Email" hint="Only used to sign in here.">
            {(i) => (
              <input
                id={i}
                className="input"
                type="email"
                autoComplete="username"
                value={f.email}
                onChange={(e) => set({ ...f, email: e.target.value })}
              />
            )}
          </Field>
          {me.locked && (
            <Field label="Current password">
              {(i) => (
                <input
                  id={i}
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={f.old}
                  onChange={(e) => set({ ...f, old: e.target.value })}
                />
              )}
            </Field>
          )}
          <Field label="New password" hint="At least 10 characters.">
            {(i) => (
              <input
                id={i}
                className="input"
                type="password"
                autoComplete="new-password"
                value={f.pass}
                onChange={(e) => set({ ...f, pass: e.target.value })}
              />
            )}
          </Field>
          <Wrong p={bad} />
        </div>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit">
            Save
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};

export const People = () => {
  const { data: d, problem } = useData('/people');
  const { data: s } = useData('/settings');
  const me = useMe();
  const own = me.user?.role === 'owner';
  const [add, set] = useState(false);
  const [link, show] = useState('');
  if (problem)
    return (
      <Frame on="people">
        <Card>
          <Sorry p={problem} />
        </Card>
      </Frame>
    );
  if (!d)
    return (
      <Frame on="people">
        <Card>
          <Wait tall />
        </Card>
      </Frame>
    );
  if (!d.locked)
    return (
      <Frame on="people">
        <Empty_ i={Users} title="Just you, for now">
          The app runs on this computer, so nobody else can open it. Put it on a server and you can invite others here.
        </Empty_>
        <Card title="How to share it">
          <ol className="steps" style={{ marginBottom: 18 }}>
            {[
              'Rent a small server that has Docker. 2 GB of memory is enough.',
              'Copy this app’s folder there, then paste the two lines below. In the file they make, fill in your address and a setup code you choose.',
              'Open your address, enter the setup code and pick a password. Then come back to this page and invite people.',
            ].map((h, i) => (
              <li key={h}>
                <span className="n">{i + 1}</span>
                <span style={{ paddingTop: 2 }}>{h}</span>
              </li>
            ))}
          </ol>
          <Code title="On the server" text={'cp .env.example .env\ndocker compose up -d'} />
        </Card>
      </Frame>
    );
  const roles = Object.entries<any>(d.roles).map(([id, r]) => ({ id, name: r.name }));
  return (
    <Frame
      on="people"
      acts={
        own && (
          <Btn kind="main" i={Plus} onClick={() => set(true)}>
            Invite someone
          </Btn>
        )
      }
    >
      <Card pad={false}>
        {d.people.map((p: any, i: number) => (
          <div
            key={p.id}
            className="row"
            style={{ padding: '16px 24px', borderBottom: i < d.people.length - 1 ? '1px solid var(--line)' : 0, gap: 16, flexWrap: 'wrap' }}
          >
            <span className="tile" style={{ width: 48, height: 48, borderRadius: '50%', fontSize: 18 }}>
              {p.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="grow">
              <div className="b">
                {p.name}
                {p.id === d.me && (
                  <span className="m" style={{ fontWeight: 400 }}>
                    {' '}
                    (you)
                  </span>
                )}
              </div>
              <div className="m s cut">
                {p.email ?? 'On this computer'}
                {p.last_seen ? `, here ${mid(ago(p.last_seen))}` : ''}
              </div>
            </div>
            {own && p.id !== d.me ? (
              <>
                <Pick
                  label={`What ${p.name} can do`}
                  value={p.role}
                  set={async (v) => {
                    try {
                      await api('PATCH', `/people/${p.id}`, { role: v });
                      changed();
                    } catch (e) {
                      say(troubleOf(e).title, 'bad');
                    }
                  }}
                  list={roles}
                />
                <Btn
                  small
                  i={Trash2}
                  label={`Remove ${p.name}`}
                  onClick={async () => {
                    if (await sure(`Remove ${p.name}?`, 'They’re signed out right away.', 'Remove')) {
                      await api('DELETE', `/people/${p.id}`);
                      changed();
                    }
                  }}
                />
              </>
            ) : (
              <span className="m">{d.roles[p.role].name}</span>
            )}
          </div>
        ))}
      </Card>
      {d.invites.length > 0 && (
        <Card title="Waiting to join" pad={false} className="padhead">
          {d.invites.map((v: any) => (
            <div key={v.id} className="row" style={{ padding: '14px 28px', borderTop: '1px solid var(--line)' }}>
              <span className="grow">
                {v.note || 'Someone'}{' '}
                <span className="m s">
                  {d.roles[v.role].name.toLowerCase()}, runs out {new Date(v.expires).toLocaleDateString('en-US', { weekday: 'long' })}
                </span>
              </span>
              {own && (
                <Btn
                  small
                  onClick={async () => {
                    await api('DELETE', `/people/invite/${v.id}`);
                    changed();
                  }}
                >
                  Cancel invite
                </Btn>
              )}
            </div>
          ))}
        </Card>
      )}
      <Card title="What each can do">
        {Object.entries<any>(d.roles).map(([k, r]) => (
          <div key={k} className="between" style={{ padding: '6px 0' }}>
            <span className="b">{r.name}</span>
            <span className="m end">{r.about}</span>
          </div>
        ))}
      </Card>
      {s && own && d.locked && (
        <Card>
          <div className="between">
            <div>
              <p className="b">Let visitors try one link</p>
              <p className="m">
                People who aren’t signed in can read up to 5 pages an hour on the front page. It uses your credits, and nothing is kept.
              </p>
            </div>
            <Switch
              label="Let visitors try one link"
              on={s.visitors}
              set={async (v) => {
                await api('PATCH', '/settings', { visitors: v });
                changed();
              }}
            />
          </div>
        </Card>
      )}
      {own && <Log />}
      {add && (
        <Invite
          roles={roles}
          close={() => set(false)}
          done={(l) => {
            set(false);
            show(l);
          }}
        />
      )}
      {link && (
        <Dialog title="Send them this link" close={() => show('')}>
          <p className="m" style={{ marginBottom: 12 }}>
            It works once, for 7 days. We don’t send email, so pass it on yourself.
          </p>
          <div className="row">
            <input className="input grow" readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
            <Btn
              kind="main"
              i={Copy}
              onClick={async () => {
                await copyText(link);
                say('Copied');
              }}
            >
              Copy
            </Btn>
          </div>
        </Dialog>
      )}
    </Frame>
  );
};
const Invite = ({ roles, close, done }: { roles: any[]; close: () => void; done: (l: string) => void }) => {
  const [n, set] = useState('');
  const [r, role] = useState('editor');
  const [bad, fail] = useState<Problem | null>(null);
  return (
    <Dialog title="Invite someone" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const x = await post('/people/invite', { note: n, role: r });
            changed();
            done(x.link);
          } catch (y) {
            fail(troubleOf(y));
          }
        }}
      >
        <div className="stack">
          <Field label="Who is it for?" hint="Just so you remember.">
            {(i) => <input id={i} className="input" value={n} onChange={(e) => set(e.target.value)} />}
          </Field>
          <Field label="They can">{(i) => <Pick id={i} value={r} set={role} list={roles} />}</Field>
          <Wrong p={bad} />
        </div>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit">
            Make a link
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};
const Log = () => {
  const { data: l } = useData<any[]>('/audit');
  return l && l.length ? (
    <Card title="Who did what" pad={false} className="padhead">
      {l.slice(0, 12).map((x) => (
        <div key={x.id} className="between" style={{ padding: '13px 28px', borderTop: '1px solid var(--line)' }}>
          <span>
            {x.what} <span className="m s">{x.who}</span>
          </span>
          <span className="m s nw">{when(x.at)}</span>
        </div>
      ))}
    </Card>
  ) : null;
};

export const Privacy = () => {
  const { data: s } = useData('/settings');
  const { data: h } = useData('/health');
  const me = useMe();
  const [del, open] = useState(false);
  if (me.user?.role !== 'owner')
    return (
      <Frame on="privacy">
        <Empty_ i={Lock} title="Only the owner can see this" />
      </Frame>
    );
  if (!s)
    return (
      <Frame on="privacy">
        <Card>
          <Wait tall />
        </Card>
      </Frame>
    );
  const put = async (b: any) => {
    await api('PATCH', '/settings', b);
    changed();
  };
  return (
    <Frame on="privacy">
      <Card>
        <p className="lead">
          Everything you read is kept in one folder on {/localhost|127\./.test(me.url) ? 'this computer' : 'your server'}.
        </p>
        <p className="m" style={{ marginTop: 6 }}>
          Nothing goes to us. Sites see a visit from your internet address, like when you open them yourself. If you connect an AI model or
          a search service, what you ask goes to that company, and the AI model also gets the parts of pages it needs.
        </p>
      </Card>
      <Card>
        <Line title="Keep pages for" about="Pages you watch or put in a collection always stay.">
          <Pick
            label="Keep pages for"
            value={String(s.keepDays)}
            set={(v) => void put({ keepDays: +v })}
            list={[
              ['0', 'As long as I want'],
              ['7', '7 days'],
              ['30', '30 days'],
              ['90', '90 days'],
              ['365', 'A year'],
            ].map(([id, name]) => ({ id, name }))}
          />
        </Line>
        <Line title="Use a saved copy when it’s newer than" about="Opening one is instant and free. You can always read a page again.">
          <Pick
            label="Use a saved copy when it’s newer than"
            value={String(s.savedCopyMinutes)}
            set={(v) => void put({ savedCopyMinutes: +v })}
            list={[
              ['0', 'Never, always ask the site'],
              ['15', '15 minutes'],
              ['60', 'An hour'],
              ['1440', 'A day'],
              ['10080', 'A week'],
            ].map(([id, name]) => ({ id, name }))}
          />
        </Line>
        <Line
          title="Follow the rules sites set"
          about="Many sites list pages that tools shouldn’t read. We stay out of them. We never get around sign-ins, paid pages or checks for people, whatever you choose here."
        >
          <Switch label="Follow the rules sites set" on={s.followRobots} set={(v) => void put({ followRobots: v })} />
        </Line>
      </Card>
      <Card title="Your data">
        <Line title="Take everything with you" about="Every page, answer, collection and automation, as plain files.">
          <Btn kind="line" i={Download} href="/api/everything" save>
            Download all
          </Btn>
        </Line>
        <Line
          title="Delete everything"
          about={h ? `${many(h.counts.pages, 'page')} and all their history, ${size(h.space.total)}.` : undefined}
        >
          <Btn kind="line" i={Trash2} onClick={() => open(true)}>
            Delete all
          </Btn>
        </Line>
      </Card>
      {del && <DeleteAll close={() => open(false)} />}
    </Frame>
  );
};
const DeleteAll = ({ close }: { close: () => void }) => {
  const [v, set] = useState('');
  const [bad, fail] = useState<Problem | null>(null);
  return (
    <Dialog title="Delete everything?" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api('DELETE', '/everything', { sure: v });
            changed();
            say('Everything is deleted');
            close();
            go('/');
          } catch (x) {
            fail(troubleOf(x));
          }
        }}
      >
        <p className="m" style={{ marginBottom: 14 }}>
          Pages, answers, collections, alerts, automations and backups all go. Your keys, people and settings stay. This can’t be undone.
        </p>
        <Field label="Type delete to confirm" wrong={bad?.body}>
          {(i) => <input id={i} className="input" value={v} onChange={(e) => set(e.target.value)} autoComplete="off" />}
        </Field>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="bad" type="submit" disabled={v !== 'delete'}>
            Delete everything
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};

export const Health = () => {
  const { data: d, problem, reload } = useData('/health', () => 10_000);
  const { data: s } = useData('/settings');
  const { data: b } = useData<any[]>('/backups');
  if (problem)
    return (
      <Frame on="health">
        <Card>
          <Sorry p={problem} retry={reload} />
        </Card>
      </Frame>
    );
  if (!d)
    return (
      <Frame on="health">
        <Card>
          <Wait tall />
        </Card>
      </Frame>
    );
  const wrong = [
    (!d.browser || d.trouble) && 'browser',
    d.disk && d.disk.free < 1e9 && 'disk',
    ...d.services.filter((x: any) => x.state === 'trouble').map(() => 'service'),
  ].filter(Boolean);
  return (
    <Frame
      on="health"
      acts={
        s && (
          <Btn
            onClick={async () => {
              await api('PATCH', '/settings', { paused: !s.paused });
              changed();
              say(s.paused ? 'Everything is running again' : 'Everything is paused');
            }}
          >
            {s.paused ? 'Start everything again' : 'Pause everything'}
          </Btn>
        )
      }
    >
      <Card>
        <p className="title">
          {s?.paused
            ? 'Everything is paused'
            : wrong.length
              ? wrong.length === 1 && wrong[0] === 'browser'
                ? d.trouble
                  ? 'Working, except for the browser'
                  : 'Working, with one thing to add'
                : 'Some things need a look'
              : 'Everything is working'}
        </p>
        <p className="m" style={{ marginTop: 4 }}>
          {s?.paused
            ? 'Nothing runs by itself until you start it again.'
            : `Running for ${took(d.up).replace('min', d.up > 3_600_000 ? 'minutes' : 'min')}. ${d.today.read ? `${many(d.today.read, 'page')} read in the last day${d.today.failed ? `, ${d.today.failed} couldn’t be` : ''}.` : 'Nothing read in the last day.'}`}
        </p>
      </Card>
      <Card
        title="The browser"
        right={
          d.browser && !d.trouble ? (
            <span className="m">Ready</span>
          ) : (
            <Dot level="change">{d.trouble ? 'Couldn’t start' : 'Not added yet'}</Dot>
          )
        }
      >
        {d.trouble && d.browser ? (
          <p className="m">
            {d.trouble === 'sandbox'
              ? 'This computer doesn’t let the free browser protect itself, which happens on some Linux systems. Install Google Chrome and restart the app. It uses Chrome by itself.'
              : 'It’s here, but it didn’t start. Add it again with npm run setup:browser, then restart the app.'}
          </p>
        ) : d.browser ? (
          <p className="m">Pages that need a browser open by themselves, and you can take pictures and press buttons.</p>
        ) : (
          <div className="stack">
            <p className="m">
              Some pages only fill in inside a browser. Pictures, pressing buttons and looking behind a page need it too. If Google Chrome
              is on this computer we use that. Otherwise add a free one, about 150 MB. Open a terminal in this app’s folder, paste this,
              then restart the app.
            </p>
            <Code title="In a terminal" text="npm run setup:browser" />
          </div>
        )}
      </Card>
      <Card title="Space">
        {[['Used by this app', size(d.space.total)], ...(d.disk ? [['Free on this computer', size(d.disk.free)]] : [])].map(([a, c]) => (
          <div key={a} className="between" style={{ padding: '6px 0' }}>
            <span className="m">{a}</span>
            <span>{c}</span>
          </div>
        ))}
      </Card>
      <Card
        title="Backups"
        right={
          <Btn
            small
            kind="line"
            i={Plus}
            onClick={async () => {
              await post('/backups');
              changed();
              say('Backup made');
            }}
          >
            Back up now
          </Btn>
        }
      >
        {!b?.length ? (
          <p className="m">None yet. One is made every day by itself.</p>
        ) : (
          b.map((x) => (
            <div key={x.name} className="between" style={{ padding: '6px 0' }}>
              <span>{when(x.at)}</span>
              <span className="row">
                <span className="m">{size(x.size)}</span>
                <Btn small i={Download} label="Download" href={`/api/backups/${x.name}`} save />
              </span>
            </div>
          ))
        )}
        <p className="m s" style={{ marginTop: 10 }}>
          A backup has your details, answers, collections, watches and settings. Pictures and saved copies of pages aren’t in it. To bring
          one back, stop the app, rename the backup to app.db and put it in the data folder.
        </p>
      </Card>
    </Frame>
  );
};

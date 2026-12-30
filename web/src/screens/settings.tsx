import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  Copy,
  Download,
  HardDrive,
  HeartPulse,
  Lock,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Server,
  Sun,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { ago, api, changed, copyText, go, many, num, post, size, took, troubleOf, useData, when, type Problem, mid } from '../lib.ts';
import { Btn, Card, Code, Dialog, Dot, Empty, Field, Icon, Pick, say, Seg, Sorry, sure, Switch, Tabs, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen } from '../shell.tsx';

const TABS = [
  { id: 'general', name: 'You', i: User },
  { id: 'people', name: 'People', i: Users },
  { id: 'privacy', name: 'Privacy', i: Lock },
  { id: 'hosting', name: 'Put it online', i: Server },
  { id: 'health', name: 'Health', i: HeartPulse },
];
const Frame = ({ on, children, acts }: { on: string; children: ReactNode; acts?: ReactNode }) => (
  <Screen title="Settings" acts={acts}>
    <div className="wrap mid">
      <Tabs list={TABS} on={on} set={(t) => go(t === 'general' ? '/settings' : `/settings/${t}`)} />
      <div className="stack" style={{ paddingTop: 24, gap: 20, maxWidth: on === 'health' ? undefined : 720 }}>
        {children}
      </div>
    </div>
  </Screen>
);
const Line = ({ title, about, children }: { title: string; about?: ReactNode; children: ReactNode }) => (
  <div className="between" style={{ padding: '14px 0', borderBottom: '1px solid var(--line)', alignItems: 'flex-start' }}>
    <div style={{ maxWidth: 480 }}>
      <p className="b">{title}</p>
      {about && <p className="m">{about}</p>}
    </div>
    <div style={{ flex: 'none' }}>{children}</div>
  </div>
);
export const setTheme = (t: string) => {
  if (t === 'system') {
    delete document.documentElement.dataset.theme;
    localStorage.removeItem('theme');
  } else {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('theme', t);
  }
  window.dispatchEvent(new Event('theme'));
};

export const General = () => {
  const me = useMe();
  const [n, set] = useState(me.user?.name ?? '');
  const [theme, look] = useState(() => localStorage.getItem('theme') ?? 'system');
  const [pw, open] = useState(false);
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
              setTheme(t);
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
  const [pw, open] = useState(false);
  if (problem)
    return (
      <Frame on="people">
        <Sorry p={problem} />
      </Frame>
    );
  if (!d)
    return (
      <Frame on="people">
        <Wait tall />
      </Frame>
    );
  const roles = Object.entries<any>(d.roles).map(([id, r]) => ({ id, name: r.name }));
  return (
    <Frame
      on="people"
      acts={
        own && (
          <Btn kind="main" i={Plus} onClick={() => (d.locked ? set(true) : open(true))}>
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
            style={{ padding: '14px 18px', borderBottom: i < d.people.length - 1 ? '1px solid var(--line)' : 0, gap: 14 }}
          >
            <span className="face" style={{ width: 32, height: 32, lineHeight: '32px', borderRadius: 16 }}>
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
            <div key={v.id} className="row" style={{ padding: '10px 18px', borderTop: '1px solid var(--line)' }}>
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
                People who aren’t signed in can read up to 5 pages an hour at /try. It uses your credits, and nothing is kept.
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
      {pw && (
        <Dialog title="Set your own password first" close={() => open(false)}>
          <p className="m">Other people will be able to open this app, so it has to know who’s who.</p>
          <div className="acts">
            <Btn onClick={() => open(false)}>Not now</Btn>
            <Btn
              kind="main"
              onClick={() => {
                open(false);
                go('/settings');
              }}
            >
              Set a password
            </Btn>
          </div>
        </Dialog>
      )}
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
        <div key={x.id} className="between" style={{ padding: '9px 20px', borderTop: '1px solid var(--line)' }}>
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
        <Empty i={Lock} title="Only the owner can see this" />
      </Frame>
    );
  if (!s)
    return (
      <Frame on="privacy">
        <Wait tall />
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
          Everything you read stays in one folder on {/localhost|127\./.test(me.url) ? 'this computer' : 'your server'}.
        </p>
        <p className="m" style={{ marginTop: 6 }}>
          Sites see a visit from this app, not from you. Nothing goes to us. If you connect an AI model or a search service, what you ask
          goes to that company.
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

export const Hosting = () => {
  const me = useMe();
  return (
    <Frame on="hosting">
      <Card>
        <p className="lead">
          {/localhost|127\./.test(me.url)
            ? 'This app runs on your own computer, and only you can open it.'
            : `This app runs at ${me.url.replace(/^https?:\/\//, '')}.`}
        </p>
        <p className="m" style={{ marginTop: 6 }}>
          Put it on a server when you want to open it from anywhere, share it with your team, or keep watching pages while your computer is
          off. You need a server with Docker. These steps are for whoever looks after it.
        </p>
      </Card>
      <Card title="1. Get it running">
        <div className="stack">
          <Code
            title="On the server"
            text={`# in the folder with the app\ncp .env.example .env   # then set PUBLIC_URL and SETUP_CODE in it\ndocker compose up -d`}
          />
          <p className="m">Its pages, keys and settings live in a Docker volume called data. The browser is already inside.</p>
        </div>
      </Card>
      <Card title="2. Give it an address">
        <div className="stack">
          <p className="m">Point your domain at the server and let a web server handle https. With Caddy it’s two lines.</p>
          <Code title="Caddyfile" text={`read.example.com {\n  reverse_proxy localhost:4310\n}`} />
        </div>
      </Card>
      <Card title="3. Make it yours">
        <p className="m">
          Open the address. It asks for your setup code, a name and a password. Until you’ve done that, nobody can use it. After that you
          can invite people.
        </p>
      </Card>
      <Card title="Good to know">
        {[
          ['Backups', 'It makes one every day and keeps the last 7. Download one from Health now and then.'],
          ['Updates', 'git pull, then docker compose up -d --build.'],
          ['Company network', 'Set OUTBOUND_PROXY to send every request through your own proxy.'],
          ['Size', '2 GB of memory is enough. Use 4 GB if you take many pictures of pages.'],
        ].map(([a, b]) => (
          <div key={a} className="row" style={{ padding: '8px 0', alignItems: 'flex-start' }}>
            <span className="b" style={{ width: 130, flex: 'none' }}>
              {a}
            </span>
            <span className="m">{b}</span>
          </div>
        ))}
      </Card>
    </Frame>
  );
};

export const Health = () => {
  const { data: d, problem, reload } = useData('/health', () => 10_000);
  const { data: s } = useData('/settings');
  const { data: b } = useData<any[]>('/backups');
  if (problem)
    return (
      <Frame on="health">
        <Sorry p={problem} retry={reload} />
      </Frame>
    );
  if (!d)
    return (
      <Frame on="health">
        <Wait tall />
      </Frame>
    );
  const wrong = [
    !d.browser && 'browser',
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
                ? 'Working, with one thing to add'
                : 'Some things need a look'
              : 'Everything is working'}
        </p>
        <p className="m" style={{ marginTop: 4 }}>
          {s?.paused
            ? 'Nothing runs by itself until you start it again.'
            : `Running for ${took(d.up).replace('min', d.up > 3_600_000 ? 'minutes' : 'min')}. ${d.today.read ? `${many(d.today.read, 'page')} read in the last day, ${d.today.failed} couldn’t be.` : 'Nothing read in the last day.'}`}
        </p>
      </Card>
      <Card title="The browser" right={d.browser ? <span className="m">Ready</span> : <Dot level="change">Not added yet</Dot>}>
        {d.browser ? (
          <p className="m">Pages that need a browser open by themselves, and you can take pictures and press buttons.</p>
        ) : (
          <div className="stack">
            <p className="m">
              Some pages only fill in inside a browser. Pictures, pressing buttons and looking behind a page need it too. It’s free and
              takes about 150 MB. Open a terminal in this app’s folder, paste this, then restart the app.
            </p>
            <Code title="In a terminal" text="npm run setup:browser" />
          </div>
        )}
      </Card>
      <div className="cols half">
        <Card title="Right now">
          {[
            ['Being read', num(d.line.working)],
            ['Waiting', num(d.line.waiting + d.waiting)],
            [
              'Sites being asked',
              d.line.sites.length
                ? d.line.sites
                    .map((x: any) => x.host)
                    .slice(0, 3)
                    .join(', ')
                : 'None',
            ],
          ].map(([a, c]) => (
            <div key={a} className="between" style={{ padding: '6px 0' }}>
              <span className="m">{a}</span>
              <span>{c}</span>
            </div>
          ))}
        </Card>
        <Card title="Space">
          {[
            ['Saved here', size(d.space.total)],
            ['Pages', `${num(d.counts.pages)}, with ${many(d.counts.versions, 'version')}`],
            ['Copies of pages', size(d.space.copies)],
            ['Pictures', size(d.space.pictures)],
            ...(d.disk ? [['Free on this disk', size(d.disk.free)]] : []),
          ].map(([a, c]) => (
            <div key={a} className="between" style={{ padding: '6px 0' }}>
              <span className="m">{a}</span>
              <span>{c}</span>
            </div>
          ))}
        </Card>
      </div>
      {d.slow.length > 0 && (
        <Card title="Sites this week" pad={false} className="padhead">
          <div className="scroll">
            <table className="grid">
              <thead>
                <tr>
                  <th>Site</th>
                  <th className="num">Read</th>
                  <th className="num">Couldn’t</th>
                  <th className="num">Usual wait</th>
                </tr>
              </thead>
              <tbody>
                {d.slow.map((x: any) => (
                  <tr key={x.host}>
                    <td>{x.host}</td>
                    <td className="num">{num(x.n - (x.bad ?? 0))}</td>
                    <td className="num">{num(x.bad ?? 0)}</td>
                    <td className="num">{took(x.ms ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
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
          To bring one back, stop the app, rename it to app.db and put it in the data folder.
        </p>
      </Card>
      <p className="m s">
        {d.system}, Node {d.node.slice(1)}, listening on {d.address}, {size(d.memory)} of memory.
      </p>
    </Frame>
  );
};
void Activity;
void HardDrive;
void RefreshCw;
void Icon;
void useEffect;

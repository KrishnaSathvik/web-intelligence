import { useEffect, useState } from 'react';
import { Bell, Download, FileText, Layers, MessageCircle, Search, Settings2 } from 'lucide-react';
import { api, changed, go, many, num, troubleOf, useData, when, type Problem } from '../lib.ts';
import { A, Bar, Btn, Card, Empty, Field, Icon, say, Sorry, Switch, Tile, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen } from '../shell.tsx';
import { DayBars } from '../chart.tsx';

const KIND: Record<string, { name: string; i: any; one: string; more?: string }> = {
  site: { name: 'Whole sites', i: Layers, one: 'page' },
  page: { name: 'Single pages', i: FileText, one: 'page' },
  watch: { name: 'Watching', i: Bell, one: 'look' },
  search: { name: 'Searches', i: Search, one: 'search', more: 'searches' },
  answer: { name: 'Answers', i: MessageCircle, one: 'page or answer', more: 'pages and answers' },
  file: { name: 'Files', i: FileText, one: 'file' },
};
const month = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'long' });
const day = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
export const Spending = () => {
  const { data: d, problem, reload } = useData('/spending');
  const me = useMe();
  const own = me.user?.role === 'owner';
  const set = async (v: boolean) => {
    await api('PATCH', '/settings', { limitOn: v });
    changed();
    say(v ? 'The limit is on' : 'The limit is off');
  };
  return (
    <Screen
      title="Spending"
      acts={
        <>
          <Btn i={Download} href="/api/spending/export" save>
            Export
          </Btn>
          {own && (
            <Btn kind="main" i={Settings2} to="/spending/limits">
              Change limit
            </Btn>
          )}
        </>
      }
    >
      {problem ? (
        <Sorry p={problem} retry={reload} />
      ) : !d ? (
        <div className="wrap">
          <Wait tall />
        </div>
      ) : (
        <div className="wrap">
          <div className="cols c2">
            <Card>
              <p className="m">{month(d.month)} so far</p>
              <div className="between" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <p className="big">
                  {num(d.used)} <small>{d.used === 1 ? 'credit' : 'credits'} used</small>
                </p>
                <p className="lead">
                  {d.left
                    ? `${num(d.left)} left ${d.limitOn && d.limit < d.monthly ? 'before your limit' : `until ${day(d.resets)}`}`
                    : d.limitOn && d.limit < d.monthly
                      ? 'You’re at your limit'
                      : 'None left'}
                </p>
              </div>
              <div className="meter">
                <i style={{ width: `${Math.min(100, (d.used / d.monthly) * 100)}%`, background: d.left ? undefined : 'var(--bad)' }} />
                {d.limitOn && d.limit < d.monthly && <b style={{ left: `${(d.limit / d.monthly) * 100}%` }} />}
              </div>
              <div className="s" style={{ position: 'relative', height: 20 }}>
                <span className="m">0</span>
                {d.limitOn && d.limit < d.monthly && (
                  <span
                    className="nw"
                    style={{
                      position: 'absolute',
                      left: `${Math.min(82, Math.max(16, (d.limit / d.monthly) * 100))}%`,
                      transform: 'translateX(-50%)',
                    }}
                  >
                    Your limit, {num(d.limit)}
                  </span>
                )}
                <span className="m" style={{ position: 'absolute', right: 0 }}>
                  {num(d.monthly)}
                </span>
              </div>
            </Card>
            <Card>
              <div className="between">
                <h2 className="sec">{d.limitOn ? `Stop at ${many(d.limit, 'credit')} a month` : 'No limit of your own'}</h2>
                <Switch label="Use a limit" on={d.limitOn} disabled={!own} set={set} />
              </div>
              <p className="m" style={{ margin: '8px 0 16px' }}>
                {d.limitOn
                  ? `Everything pauses when you get there, and we’ll tell you at ${num(Math.floor(d.cap * 0.8))}.`
                  : `Everything pauses when the ${num(d.monthly)} free credits run out.`}
              </p>
              {own ? (
                <Btn kind="line" to="/spending/limits">
                  Limits for each app
                </Btn>
              ) : (
                <p className="m s">Only the owner can change this.</p>
              )}
            </Card>
            <Card title="Each day">
              {d.used ? (
                <DayBars days={d.days} today={d.today} month={d.month} />
              ) : (
                <p className="m" style={{ padding: '44px 0', textAlign: 'center' }}>
                  Nothing used yet this month.
                </p>
              )}
              {d.pace !== null && d.pace > d.used && (
                <p className="m s" style={{ marginTop: 10 }}>
                  At this pace you’ll use about {num(d.pace)} by the end of {month(d.month)}.
                </p>
              )}
            </Card>
            <Card title="What it went on">
              {!d.kinds.filter((k: any) => k.credits).length ? (
                <p className="m">Nothing yet.</p>
              ) : (
                <div className="went">
                  {d.kinds
                    .filter((k: any) => k.credits)
                    .map((k: any) => {
                      const x = KIND[k.kind] ?? KIND.page;
                      return (
                        <div key={k.kind}>
                          <Icon i={x.i} c="m" />
                          <span>
                            {x.name} <span className="m s">{many(k.n, x.one, x.more)}</span>
                          </span>
                          <span>{num(k.credits)}</span>
                          <Bar wide share={k.credits / d.kinds[0].credits} label={x.name} />
                        </div>
                      );
                    })}
                </div>
              )}
              {d.watching > 0 && (
                <p className="m s" style={{ marginTop: 14 }}>
                  Watching uses up to {num(d.watching)} a month.
                </p>
              )}
              {d.savedCredits > 0 && (
                <p className="m s" style={{ marginTop: 6 }}>
                  Saved copies spared you {many(d.savedCredits, 'credit')}.
                </p>
              )}
            </Card>
          </div>
          <div className="sechead" style={{ marginTop: 28, justifyContent: 'flex-start' }}>
            <h2 className="sec">Latest</h2>
            <span className="m">Failed pages, samples and saved copies are free.</span>
          </div>
          {!d.recent.length ? (
            <Empty
              i={FileText}
              title="Nothing yet"
              action={
                <Btn kind="main" to="/">
                  Read a page
                </Btn>
              }
            >
              Everything that uses credits is listed here.
            </Empty>
          ) : (
            <div className="table slim">
              <div className="tr th" style={{ gridTemplateColumns: C }}>
                <span>Name</span>
                <span>What we did</span>
                <span>When</span>
                <span className="end">Credits</span>
              </div>
              {d.recent.map((u: any) => (
                <div
                  key={u.id}
                  className={`tr ${u.page_id ? 'go' : ''}`}
                  style={{ gridTemplateColumns: C }}
                  onClick={() => u.page_id && go(`/pages/${u.page_id}`)}
                >
                  <span className="row">
                    <Tile i={KIND[u.kind]?.i ?? FileText} s={22} />
                    <span className="b cut">{u.name || 'Deleted'}</span>
                  </span>
                  <span className="under">{u.what}</span>
                  <span className="m under nw">{when(u.at)}</span>
                  <span className={`end ${u.credits ? '' : 'm'}`}>{u.credits || 'Free'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Screen>
  );
};
const C = 'minmax(0,2.2fr) minmax(0,1.4fr) minmax(0,1fr) 80px';
export const Limits = () => {
  const { data: s } = useData('/settings');
  const { data: d } = useData('/spending');
  const [l, limit] = useState('');
  const [m, monthly] = useState('');
  const [bad, fail] = useState<Problem | null>(null);
  const me = useMe();
  const own = me.user?.role === 'owner';
  useEffect(() => {
    if (s) {
      limit(String(s.limit));
      monthly(String(s.monthly || s.monthlyDefault));
    }
  }, [s]);
  const pages = Math.max(0, +l || 0);
  return (
    <Screen path={[['Spending', '/spending']]} title="Limits">
      <div className="wrap read">
        {!s || !d ? (
          <Wait tall />
        ) : !own ? (
          <Empty i={Settings2} title="Only the owner can change limits" />
        ) : (
          <form
            className="stack"
            style={{ gap: 20 }}
            onSubmit={async (e) => {
              e.preventDefault();
              fail(null);
              try {
                await api('PATCH', '/settings', { limit: +l, monthly: +m });
                changed();
                say('Saved');
              } catch (x) {
                fail(troubleOf(x));
              }
            }}
          >
            <Card>
              <div className="between">
                <div>
                  <h2 className="sec">Stop when I reach a limit</h2>
                  <p className="m">
                    Nothing can go past it, not even a site that’s half read. Work pauses and carries on when you raise it.
                  </p>
                </div>
                <Switch
                  label="Use a limit"
                  on={s.limitOn}
                  set={async (v) => {
                    await api('PATCH', '/settings', { limitOn: v });
                    changed();
                  }}
                />
              </div>
              {s.limitOn && (
                <div style={{ marginTop: 18 }}>
                  <Field
                    label="Credits a month"
                    hint={`That’s up to ${many(pages, 'page')}. You’ve used ${num(d.used)} this month.${+l < d.used ? ' This is less than you’ve already used, so everything stays paused.' : ''}`}
                  >
                    {(i) => (
                      <input
                        id={i}
                        className="input"
                        type="number"
                        min={1}
                        value={l}
                        onChange={(e) => limit(e.target.value)}
                        style={{ maxWidth: 200 }}
                      />
                    )}
                  </Field>
                  <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
                    {[250, 500, 1000, 2000].map((n) => (
                      <button key={n} type="button" className={`chip ${+l === n ? 'on' : ''}`} onClick={() => limit(String(n))}>
                        {num(n)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Card>
            <Card>
              <Field
                label="Free credits every month"
                hint="You run this app yourself, so this number is yours to set. Credits only count work. Nobody is charged."
              >
                {(i) => (
                  <input
                    id={i}
                    className="input"
                    type="number"
                    min={1}
                    value={m}
                    onChange={(e) => monthly(e.target.value)}
                    style={{ maxWidth: 200 }}
                  />
                )}
              </Field>
            </Card>
            <Card title="Each app and assistant" pad={false} className="padhead">
              {!d.keys.length ? (
                <p className="m" style={{ padding: '0 20px 20px' }}>
                  No keys yet. Each key you make can have its own limit.
                </p>
              ) : (
                d.keys.map((k: any) => (
                  <A key={k.id} to="/connect/keys" className="kv">
                    <span className="k cut">{k.name}</span>
                    <span className="v">
                      <Bar wide share={k.month_limit ? k.used / k.month_limit : 0} label={k.name} />
                    </span>
                    <span className="m nw" style={{ paddingLeft: 16 }}>
                      {num(k.used)}
                      {k.month_limit ? ` of ${num(k.month_limit)}` : ', no limit'}
                    </span>
                  </A>
                ))
              )}
            </Card>
            <Wrong p={bad} />
            <div className="row">
              <Btn kind="main" type="submit">
                Save
              </Btn>
              <Btn to="/spending">Back</Btn>
            </div>
          </form>
        )}
      </div>
    </Screen>
  );
};

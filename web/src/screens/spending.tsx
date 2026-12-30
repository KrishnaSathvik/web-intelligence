import { useEffect, useState } from 'react';
import { Bell, Download, FileText, Layers, MessageCircle, Search } from 'lucide-react';
import { api, changed, go, many, num, setQuery, troubleOf, useData, useQuery, when, type Problem } from '../lib.ts';
import { Bar, Btn, Card, Dialog, Empty, Field, Icon, say, Sorry, Switch, Tile, useMe, Wait, Wrong } from '../ui.tsx';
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
// The month starts by the server's clock, so look at its middle.
const month = (t: number) => new Date(t + 10 * 86_400_000).toLocaleDateString('en-US', { month: 'long' });
const day = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
export const Spending = () => {
  const { data: d, problem, reload } = useData('/spending');
  const me = useMe();
  const own = me.user?.role === 'owner';
  const q = useQuery();
  return (
    <Screen
      title="Spending"
      acts={
        <>
          <Btn i={Download} href="/api/spending/export" save>
            Export
          </Btn>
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
              <h2 className="sec">{d.limitOn ? `Stop at ${many(d.limit, 'credit')} a month` : 'No limit of your own'}</h2>
              <p className="m" style={{ margin: '8px 0 16px' }}>
                {d.limitOn
                  ? `Everything pauses when you get there, and we’ll tell you at ${num(Math.floor(d.cap * 0.8))}.`
                  : `Everything pauses when the ${num(d.monthly)} free credits run out.`}
              </p>
              {own ? (
                <Btn kind="line" to="/spending?limit=1">
                  {d.limitOn ? 'Change limit' : 'Set a limit'}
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
      {own && d && q.get('limit') && <Limit used={d.used} close={() => setQuery({ limit: null })} />}
    </Screen>
  );
};
const C = 'minmax(0,2.2fr) minmax(0,1.4fr) minmax(0,1fr) 80px';
const Limit = ({ close, used }: { close: () => void; used: number }) => {
  const { data: s } = useData('/settings');
  const [on, turn] = useState(true);
  const [l, limit] = useState('');
  const [m, monthly] = useState('');
  const [bad, fail] = useState<Problem | null>(null);
  useEffect(() => {
    if (s) {
      limit(String(s.limit));
      monthly(String(s.monthly || s.monthlyDefault));
    }
  }, [s]);
  const n = Math.max(0, +l || 0);
  return (
    <Dialog title="Change limit" close={close}>
      {!s ? (
        <Wait />
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            fail(null);
            try {
              await api('PATCH', '/settings', { limitOn: on, limit: +l, monthly: +m });
              changed();
              say(on ? `We’ll stop at ${many(+l, 'credit')} a month` : 'The limit is off');
              close();
            } catch (x) {
              fail(troubleOf(x));
            }
          }}
        >
          <div className="stack" style={{ gap: 18 }}>
            <div className="between">
              <span className="b">Stop at a limit</span>
              <Switch label="Stop at a limit" on={on} set={turn} />
            </div>
            {on && (
              <div>
                <Field
                  label="Credits a month"
                  hint={
                    n < used
                      ? `You’ve already used ${num(used)} this month, so everything stays paused.`
                      : `About ${many(n, 'page')}. You’ve used ${num(used)} this month. Work pauses there and carries on when you raise it.`
                  }
                >
                  {(i) => <input id={i} className="input" type="number" min={1} value={l} onChange={(e) => limit(e.target.value)} />}
                </Field>
                <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
                  {[250, 500, 1000, 2000].map((x) => (
                    <button key={x} type="button" className={`chip ${+l === x ? 'on' : ''}`} onClick={() => limit(String(x))}>
                      {num(x)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <Field label="Free credits every month" hint="It’s your own app, so you choose. Credits only count work. Nobody is charged.">
              {(i) => <input id={i} className="input" type="number" min={1} value={m} onChange={(e) => monthly(e.target.value)} />}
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
      )}
    </Dialog>
  );
};

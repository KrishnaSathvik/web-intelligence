// The frame around every screen: what's on the left, the path on top, and the bar at the bottom on a phone.
import { useEffect, useState, type ReactNode } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Command,
  FileText,
  House,
  Menu as MenuIcon,
  MessageCircle,
  Plug,
  Plus,
  Search,
  Settings,
  Wallet,
  X,
  Globe,
  Layers,
  Palette,
  Workflow,
  Folder,
} from 'lucide-react';
import { changed, get, go, many, num, post, troubleOf, useData, usePath, type Problem } from './lib.ts';
import { A, Bar, Bit, Btn, Dialog, Fav, Field, Icon, Tile, useMe, Wrong } from './ui.tsx';

export const Mark = ({ s = 24 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 22 22" aria-hidden style={{ flex: 'none' }}>
    <rect width="22" height="22" rx="6" fill="var(--ink)" />
    {[
      [7, 7],
      [11, 7],
      [15, 7],
      [7, 11],
      [11, 11],
      [7, 15],
    ].map(([x, y]) => (
      <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" fill={x === 11 && y === 11 ? 'var(--acc)' : 'var(--bg)'} />
    ))}
  </svg>
);
export type Side = {
  collections: { id: string; name: string; color: string; n: number }[];
  credits: { used: number; cap: number; left: number; monthly: number; limitOn: boolean; limit: number; resets: number };
  counts: { pages: number; searches: number; watching: number; answers: number };
  unread: number;
  changes: number;
  working: any[];
  paused: boolean;
  ai: boolean;
  search: boolean;
};
let side: Side | null = null;
export const sideNow = () => side;
const AREA = (p: string) =>
  p === '/'
    ? 'home'
    : /^\/(pages|sites|jobs|bulk|brands|compare)/.test(p)
      ? 'pages'
      : /^\/(search|answers)/.test(p)
        ? 'search'
        : /^\/(watching|automations)/.test(p)
          ? 'watching'
          : /^\/collections\/([^/]+)/.test(p)
            ? p.split('/')[2]
            : /^\/connect/.test(p)
              ? 'connect'
              : /^\/help/.test(p)
                ? 'help'
                : /^\/spending/.test(p)
                  ? 'spending'
                  : /^\/settings/.test(p)
                    ? 'settings'
                    : '';

export const NewCollection = ({ close, then }: { close: () => void; then?: (id: string) => unknown }) => {
  const [name, set] = useState('');
  const [bad, fail] = useState<Problem | null>(null);
  return (
    <Dialog title="New collection" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await post('/collections', { name });
            changed();
            close();
            if (then) await then(r.id);
            else go(`/collections/${r.id}`);
          } catch (x) {
            fail(troubleOf(x));
          }
        }}
      >
        <Field label="Name" wrong={bad?.title}>
          {(id) => (
            <input
              id={id}
              className="input"
              value={name}
              onChange={(e) => set(e.target.value)}
              placeholder="Competitor prices"
              maxLength={80}
            />
          )}
        </Field>
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit" disabled={!name.trim()}>
            Make collection
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};

export const Shell = ({ children, find, setFind }: { children: ReactNode; find: boolean; setFind: (v: boolean) => void }) => {
  const me = useMe();
  const path = usePath();
  const on = AREA(path.split('?')[0]);
  const { data } = useData<Side>('/side', (d) => (d.working.length ? 2000 : 30_000));
  if (data) side = data;
  const d = data ?? side;
  const [open, setOpen] = useState(false);
  const [add, setAdd] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const link = (id: string, to: string, i: any, name: string, n?: ReactNode) => (
    <A to={to} key={id} {...({ 'aria-current': on === id ? 'page' : undefined } as any)}>
      <Icon i={i} />
      <span className="cut">{name}</span>
      {n}
    </A>
  );
  void link;
  const Item = ({ id, to, i, name, n }: { id: string; to: string; i?: any; name: ReactNode; n?: ReactNode }) => (
    <a
      href={to}
      aria-current={on === id ? 'page' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        setOpen(false);
        go(to);
      }}
    >
      {i ? <Icon i={i} /> : null}
      {typeof name === 'string' ? <span className="cut">{name}</span> : name}
      {n}
    </a>
  );
  const c = d?.counts;
  const count = (x?: number) => (x ? <em>{num(x)}</em> : null);
  const cr = d?.credits;
  const canEdit = me.user?.role !== 'viewer';
  return (
    <div className="app">
      <nav className={`side ${open ? 'open' : ''}`} aria-label="Main">
        <div className="brandrow">
          <Mark />
          <span className="cut">{me.app}</span>
          <button
            type="button"
            className="only-phone btn only"
            style={{ marginLeft: 'auto' }}
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          >
            <Icon i={X} s={20} />
          </button>
        </div>
        <button
          type="button"
          className="find"
          onClick={() => {
            setOpen(false);
            setFind(true);
          }}
        >
          <Icon i={Search} />
          Find anything
          <kbd className="row" style={{ gap: 3 }}>
            <Icon i={Command} s={11} />K
          </kbd>
        </button>
        <div className="nav">
          <Item id="home" to="/" i={House} name="Home" />
          <Item id="pages" to="/pages" i={FileText} name="Pages" n={count(c?.pages)} />
          <Item id="search" to="/search" i={Search} name="Search" n={count((c?.searches ?? 0) + (c?.answers ?? 0))} />
          <Item
            id="watching"
            to="/watching"
            i={Bell}
            name="Watching"
            n={
              d?.changes ? (
                <em className="new" aria-label={many(d.changes, 'new change')}>
                  {d.changes}
                </em>
              ) : (
                count(c?.watching)
              )
            }
          />
        </div>
        <h2>
          <span>Collections</span>
          {canEdit && (
            <button type="button" aria-label="New collection" onClick={() => setAdd(true)}>
              <Icon i={Plus} />
            </button>
          )}
        </h2>
        {d && !d.collections.length && <p className="hint">Group pages here once you have a few.</p>}
        <div className="nav">
          {d?.collections.map((x) => (
            <Item
              key={x.id}
              id={x.id}
              to={`/collections/${x.id}`}
              name={
                <>
                  <span className="sq" style={{ background: x.color }} />
                  <span className="cut">{x.name}</span>
                </>
              }
              n={count(x.n)}
            />
          ))}
        </div>
        <div className="low">
          <div className="nav">
            <Item id="connect" to="/connect" i={Plug} name="Connect apps" />
            <Item id="help" to="/help" i={CircleHelp} name="Help" />
          </div>
          <a
            className="spend"
            href="/spending"
            aria-current={on === 'spending' ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              setOpen(false);
              go('/spending');
            }}
          >
            <span className="row">
              <Icon i={Wallet} c="m" />
              Spending
              <span className="m s" style={{ marginLeft: 'auto', fontWeight: 400 }}>
                {cr ? `${num(cr.left)} left` : ''}
              </span>
            </span>
            <Bar share={cr ? cr.left / cr.cap : 0} label="Credits left" />
          </a>
          <div className="person">
            <span className="face" aria-hidden>
              {(me.user?.name ?? '?')
                .split(/\s+/)
                .map((x) => x[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </span>
            <span className="cut grow">{me.user?.name}</span>
            <Btn i={Settings} label="Settings" to="/settings" />
          </div>
        </div>
      </nav>
      <div className="main">{children}</div>
      <nav className="tabbar only-phone" aria-label="Main on phone">
        <Item id="home" to="/" i={House} name="Home" />
        <Item id="pages" to="/pages" i={FileText} name="Pages" />
        <Item id="search" to="/search" i={Search} name="Search" />
        <Item id="watching" to="/watching" i={Bell} name="Watching" />
        <button type="button" onClick={() => setOpen(true)}>
          <Icon i={MenuIcon} />
          More
        </button>
      </nav>
      {find && <Finder close={() => setFind(false)} />}
      {add && <NewCollection close={() => setAdd(false)} />}
    </div>
  );
};
/** The top line and the part that scrolls. */
export const Screen = ({
  path = [],
  title,
  icon,
  acts,
  children,
  fill,
  label,
}: {
  path?: [string, string][];
  title: ReactNode;
  icon?: ReactNode;
  acts?: ReactNode;
  children?: ReactNode;
  fill?: boolean;
  label?: string;
}) => {
  const me = useMe();
  const t = label ?? (typeof title === 'string' ? title : '');
  useEffect(() => {
    document.title = t && t !== 'Home' ? `${t} · ${me.app}` : me.app;
  }, [t, me.app]);
  return (
    <>
      <header className="head">
        <div className="crumb">
          {path.length > 0 && (
            <span className="back only-phone">
              <Btn i={ChevronLeft} label={`Back to ${path.at(-1)![0]}`} to={path.at(-1)![1]} />
            </span>
          )}
          {path.map(([n, to]) => (
            <span key={to} className="row" style={{ gap: 8 }}>
              <A to={to}>{n}</A>
              <Icon i={ChevronRight} s={14} />
            </span>
          ))}
          {icon}
          <h1 className="here cut">{title}</h1>
        </div>
        {acts && <div className="acts">{acts}</div>}
      </header>
      <main className="body" id="main" tabIndex={-1} data-fill={fill || undefined}>
        {children}
      </main>
    </>
  );
};

const TYPES: Record<string, { i: any; name: string; to: (id: string) => string }> = {
  collection: { i: Folder, name: 'Collection', to: (id) => `/collections/${id}` },
  answer: { i: MessageCircle, name: 'Answer', to: (id) => `/answers/${id}` },
  watch: { i: Bell, name: 'Watching', to: (id) => `/watching/${id}` },
  automation: { i: Workflow, name: 'Automation', to: (id) => `/automations/${id}` },
  brand: { i: Palette, name: 'Brand', to: (id) => `/brands/${id}` },
  search: { i: Search, name: 'Search', to: (id) => `/searches/${id}` },
};
export const typeOf = (t: string) => TYPES[t];
/** Find anything: type a few letters, press Enter. */
const Finder = ({ close }: { close: () => void }) => {
  const [q, set] = useState('');
  const [d, put] = useState<any>(null);
  const [at, move] = useState(0);
  useEffect(() => {
    let live = true;
    const t = setTimeout(
      () =>
        get(`/find?q=${encodeURIComponent(q)}`)
          .then((x) => live && (put(x), move(0)))
          .catch(() => {}),
      q ? 140 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  const seen = new Set((d?.pages ?? []).map((p: any) => p.id));
  const rows: { key: string; to: string; pic: ReactNode; name: string; sub: ReactNode }[] = [
    ...(q.trim() && /\S+\.\S+/.test(q.trim()) && !/\s/.test(q.trim())
      ? [
          {
            key: 'read',
            to: `/?read=${encodeURIComponent(q.trim())}`,
            pic: <Tile i={Globe} />,
            name: `Read ${q.trim()}`,
            sub: 'A new page',
          },
        ]
      : []),
    ...(d?.pages ?? []).map((p: any) => ({
      key: p.id,
      to: `/pages/${p.id}`,
      pic: <Fav host={p.host} icon={p.icon} />,
      name: p.title,
      sub: p.host,
    })),
    ...(d?.others ?? []).map((o: any) => ({
      key: o.id,
      to: TYPES[o.type].to(o.id),
      pic: o.color ? <span className="sq" style={{ background: o.color, margin: '0 7px' }} /> : <Tile i={TYPES[o.type].i} />,
      name: o.title,
      sub: TYPES[o.type].name,
    })),
    ...(d?.passages ?? [])
      .filter((p: any) => !seen.has(p.page_id))
      .slice(0, 5)
      .map((p: any, i: number) => ({
        key: `t${i}`,
        to: `/pages/${p.page_id}?tab=text`,
        pic: <Fav host={p.host} icon={p.icon} />,
        name: p.title,
        sub: <Bit t={p.bit} />,
      })),
    ...(q.trim()
      ? [
          {
            key: 'all',
            to: `/find?q=${encodeURIComponent(q.trim())}`,
            pic: <Tile i={Search} />,
            name: `See everything about “${q.trim()}”`,
            sub: 'In your pages',
          },
        ]
      : []),
  ];
  const open = (i: number) => {
    const r = rows[i];
    if (r) {
      close();
      go(r.to);
    }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [close]);
  return (
    <div className="veil" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dialog wide" role="dialog" aria-modal aria-label="Find anything" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="row" style={{ padding: '0 18px', borderBottom: '1px solid var(--line)' }}>
          <Icon i={Search} c="m" />
          <input
            autoFocus
            value={q}
            onChange={(e) => set(e.target.value)}
            placeholder="Find pages, answers, collections"
            aria-label="Find anything"
            style={{ flex: 1, height: 54, border: 0, outline: 0, background: 'none', fontSize: 16 }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                move(Math.min(at + 1, rows.length - 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                move(Math.max(0, at - 1));
              }
              if (e.key === 'Enter') open(at);
            }}
          />
        </div>
        <div role="listbox" aria-label="Results" style={{ maxHeight: 420, overflow: 'auto', padding: 8 }}>
          {d && !rows.length && (
            <p className="m" style={{ padding: 14 }}>
              Nothing saved yet. Read a page and it’ll show up here.
            </p>
          )}
          {!q && !!rows.length && (
            <p className="m s" style={{ padding: '6px 10px' }}>
              Lately
            </p>
          )}
          {rows.map((r, i) => (
            <button
              key={r.key}
              type="button"
              role="option"
              aria-selected={i === at}
              onMouseMove={() => move(i)}
              onClick={() => open(i)}
              className="row"
              style={{ width: '100%', gap: 12, padding: '9px 10px', borderRadius: 8, background: i === at ? 'var(--on)' : undefined }}
            >
              {r.pic}
              <span className="grow">
                <span className="cut b" style={{ display: 'block' }}>
                  {r.name}
                </span>
                <span className="cut m s" style={{ display: 'block' }}>
                  {r.sub}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
export { Layers };

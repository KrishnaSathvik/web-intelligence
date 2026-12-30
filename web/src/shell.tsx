// The frame around every screen: the menu, everything behind More, and the headline each screen opens with.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  FileText,
  Folder,
  Gauge,
  Globe,
  House,
  LayoutGrid,
  MessageCircle,
  Moon,
  Palette,
  Plug,
  Plus,
  Search,
  Settings,
  Sun,
  Workflow,
} from 'lucide-react';
import { changed, get, go, many, num, post, troubleOf, useData, usePath, type Problem } from './lib.ts';
import { A, Bit, Btn, Dialog, Fav, Field, Icon, Thumb, Tile, useMe } from './ui.tsx';

/** Nine small dots, one of them the thing you were looking for. */
export const Mark = ({ s = 24 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden style={{ flex: 'none' }}>
    {[4, 12, 20].flatMap((x) =>
      [4, 12, 20].map((y) => (
        <circle
          key={`${x}${y}`}
          cx={x}
          cy={y}
          r={x === 12 && y === 12 ? 4.4 : 2}
          fill={x === 12 && y === 12 ? 'var(--coral)' : 'currentColor'}
        />
      )),
    )}
  </svg>
);
/** How much is left this month, as a small ring. */
export const Left = ({ share, s = 26 }: { share: number; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 26 26" aria-hidden>
    {Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
      const on = i / 24 < share;
      return (
        <line
          key={i}
          x1={13 + Math.cos(a) * 7.6}
          y1={13 + Math.sin(a) * 7.6}
          x2={13 + Math.cos(a) * 12}
          y2={13 + Math.sin(a) * 12}
          stroke={on ? 'var(--ink)' : 'var(--soft)'}
          strokeWidth={on ? 1.8 : 1.2}
          strokeLinecap="round"
        />
      );
    })}
  </svg>
);
export const dark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
};
export const setLook = (t: 'light' | 'dark' | 'system') => {
  if (t === 'system') {
    delete document.documentElement.dataset.theme;
    localStorage.removeItem('theme');
  } else {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('theme', t);
  }
  window.dispatchEvent(new Event('theme'));
};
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

const initials = (n: string) =>
  n
    .split(/\s+/)
    .map((x) => x[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export const Shell = ({ children, find, setFind }: { children: ReactNode; find: boolean; setFind: (v: boolean) => void }) => {
  const me = useMe();
  const path = usePath();
  const on = AREA(path.split('?')[0]);
  const { data } = useData<Side>('/side', (d) => (d.working.length ? 2000 : 30_000));
  if (data) side = data;
  const d = data ?? side;
  const [open, setOpen] = useState(false);
  const [add, setAdd] = useState(false);
  const [night, setNight] = useState(dark);
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    setNight(dark());
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      more.current?.focus();
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [open]);
  const to = (href: string) => ({
    href,
    onClick: (e: React.MouseEvent) => {
      if (e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      setOpen(false);
      go(href);
    },
  });
  const here = (id: string) => ({ 'aria-current': on === id ? ('page' as const) : undefined });
  const cr = d?.credits;
  const canEdit = me.user?.role !== 'viewer';
  const top = (id: string, href: string, i: any, name: string, extra?: ReactNode) => (
    <a {...to(href)} {...here(id)}>
      <Icon i={i} s={20} />
      {name}
      {extra}
    </a>
  );
  const row = (id: string, href: string, i: any, name: string, n?: ReactNode) => (
    <a {...to(href)} {...here(id)}>
      <Icon i={i} s={20} />
      {name}
      {n ? <em>{n}</em> : null}
    </a>
  );
  const elsewhere = !['home', 'pages', 'search', 'watching', ''].includes(on);
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" {...to('/')} aria-label={`${me.app}, home`}>
          <Mark />
          <span className="cut">{me.app}</span>
        </a>
        <div className="topright">
          <button type="button" className="round" aria-label="Find anything" title="Find anything" onClick={() => setFind(true)}>
            <Icon i={Search} s={20} />
          </button>
          <a
            className="left"
            {...to('/spending')}
            {...here('spending')}
            aria-label={cr ? `Spending, ${num(cr.left)} credits left` : 'Spending'}
          >
            <Left share={cr ? cr.left / cr.cap : 0} />
            <span>{cr ? `${num(cr.left)} left` : 'Spending'}</span>
          </a>
          <a className="round only-desk" {...to('/settings')} {...here('settings')} aria-label="Settings" title="Settings">
            {initials(me.user?.name ?? '?')}
          </a>
        </div>
      </header>
      <nav className="navpill" aria-label="Main">
        {top('home', '/', House, 'Home')}
        {top('pages', '/pages', FileText, 'Pages')}
        {top('search', '/search', Globe, 'Search')}
        {top(
          'watching',
          '/watching',
          Bell,
          'Watching',
          d?.changes ? (
            <>
              <i className="new" />
              <span className="sr">, {many(d.changes, 'new change')}</span>
            </>
          ) : null,
        )}
        <button
          type="button"
          ref={more}
          aria-expanded={open}
          aria-controls="more"
          aria-current={elsewhere && !open ? 'true' : undefined}
          onClick={() => setOpen(!open)}
        >
          <Icon i={LayoutGrid} s={20} />
          More
          <Icon i={ChevronDown} s={16} c="v" />
        </button>
      </nav>
      {open && (
        <>
          <div className="scrim" onPointerDown={() => setOpen(false)} />
          <nav className="morepanel" id="more" aria-label="More">
            <section>
              <h2>Collections</h2>
              {d && !d.collections.length && (
                <p className="m s" style={{ padding: '4px 12px 12px' }}>
                  Keep pages about the same thing together.
                </p>
              )}
              {d?.collections.slice(0, 5).map((x) => (
                <a key={x.id} {...to(`/collections/${x.id}`)} {...here(x.id)}>
                  <span className="sq" style={{ background: x.color }} />
                  <span className="cut">{x.name}</span>
                  {x.n ? <em>{num(x.n)}</em> : null}
                </a>
              ))}
              {(d?.collections.length ?? 0) > 5 && row('all', '/pages?type=collections', Folder, 'All collections', d!.collections.length)}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setAdd(true);
                  }}
                >
                  <Icon i={Plus} s={20} />
                  New collection
                </button>
              )}
            </section>
            <section>
              <h2>Tools</h2>
              {row('brands', '/pages?type=brands', Palette, 'Brands')}
              {row('automations', '/watching?tab=automations', Workflow, 'Automations')}
              {row('connect', '/connect', Plug, 'Connect apps')}
            </section>
            <section>
              <h2>Yours</h2>
              {row('spending', '/spending', Gauge, 'Spending', cr ? `${num(cr.left)} left` : null)}
              {row('settings', '/settings', Settings, 'Settings')}
              {row('help', '/help', CircleHelp, 'Help')}
              <button
                type="button"
                onClick={() => {
                  setLook(night ? 'light' : 'dark');
                  setNight(!night);
                }}
              >
                <Icon i={night ? Sun : Moon} s={20} />
                {night ? 'Light screen' : 'Dark screen'}
              </button>
            </section>
          </nav>
        </>
      )}
      <div className="main">{children}</div>
      {find && <Finder close={() => setFind(false)} />}
      {add && <NewCollection close={() => setAdd(false)} />}
    </div>
  );
};
export const useTitle = (t: string) => {
  const me = useMe();
  useEffect(() => {
    document.title = t && t !== 'Home' ? `${t} · ${me.app}` : me.app;
  }, [t, me.app]);
};
/** The bigger the news, the shorter it should be: long headlines step down so they never fill the screen. */
const sizeOf = (t: string, most: 'xl' | 'lg' | 'md') => {
  const s = t.length > 90 ? 'title' : t.length > 40 ? 'md' : t.length > 22 ? 'lg' : 'xl';
  const order = ['title', 'md', 'lg', 'xl'];
  return order[Math.min(order.indexOf(s), order.indexOf(most))];
};
export const Head = ({
  path = [],
  title,
  soft,
  icon,
  acts,
  about,
  most = 'lg',
  under,
}: {
  path?: [string, string][];
  title: ReactNode;
  /** The quieter second half of the headline. */
  soft?: ReactNode;
  icon?: ReactNode;
  acts?: ReactNode;
  /** One line above the headline, when there is no way back to show. */
  about?: ReactNode;
  most?: 'xl' | 'lg' | 'md';
  under?: ReactNode;
}) => {
  const words = (typeof title === 'string' ? title : '') + (typeof soft === 'string' ? soft : '');
  return (
    <header className="head">
      <div className="t">
        {(path.length > 0 || about || icon) && (
          <div className="crumb">
            {path
              .map(([n, to], i) => (
                <A key={to} to={to} label={i === path.length - 1 ? `Back to ${n}` : undefined}>
                  {i === path.length - 1 && <Icon i={ChevronLeft} s={17} />}
                  {n}
                </A>
              ))
              .flatMap((x, i) => (i ? [<Icon key={`s${i}`} i={ChevronRight} s={14} />, x] : [x]))}
            {icon}
            {about}
          </div>
        )}
        <h1 className={sizeOf(words || 'something here', most)}>
          {title}
          {soft && (
            <>
              {' '}
              <em>{soft}</em>
            </>
          )}
        </h1>
        {under}
      </div>
      {acts && <div className="acts">{acts}</div>}
    </header>
  );
};
/** Every screen: its headline, what you can do, and what it holds.
 *  Plain screens are one white panel. Loose ones let each card stand on the color. Bare ones bring their own headline. */
export const Screen = ({
  path = [],
  title,
  soft,
  icon,
  about,
  acts,
  children,
  under,
  most,
  as = 'plain',
  label,
}: {
  path?: [string, string][];
  title: ReactNode;
  soft?: ReactNode;
  icon?: ReactNode;
  about?: ReactNode;
  acts?: ReactNode;
  children?: ReactNode;
  under?: ReactNode;
  most?: 'xl' | 'lg' | 'md';
  as?: 'plain' | 'loose' | 'bare';
  label?: string;
}) => {
  useTitle(label ?? (typeof title === 'string' ? title : ''));
  const head = <Head {...{ path, title, soft, icon, about, acts, most, under }} />;
  return (
    <main className={`body ${as}`} id="main" tabIndex={-1}>
      {as === 'loose' ? <div className="headpanel">{head}</div> : as === 'plain' ? head : null}
      {as === 'plain' ? <div className="wrap">{children}</div> : children}
    </main>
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
            pic: <Tile i={Globe} s={42} />,
            name: `Read ${q.trim()}`,
            sub: 'A new page',
          },
        ]
      : []),
    ...(d?.pages ?? []).map((p: any) => ({
      key: p.id,
      to: `/pages/${p.id}`,
      pic: <Thumb image={p.image} host={p.host} icon={p.icon} s={42} />,
      name: p.title,
      sub: p.host,
    })),
    ...(d?.others ?? []).map((o: any) => ({
      key: o.id,
      to: TYPES[o.type].to(o.id),
      pic: o.color ? (
        <span className="tile" style={{ width: 42, height: 42, borderRadius: 11 }}>
          <span className="sq" style={{ background: o.color }} />
        </span>
      ) : (
        <Tile i={TYPES[o.type].i} s={42} />
      ),
      name: o.title,
      sub: TYPES[o.type].name,
    })),
    ...(d?.passages ?? [])
      .filter((p: any) => !seen.has(p.page_id))
      .slice(0, 5)
      .map((p: any, i: number) => ({
        key: `t${i}`,
        to: `/pages/${p.page_id}?tab=text`,
        pic: <Fav host={p.host} icon={p.icon} s={42} />,
        name: p.title,
        sub: <Bit t={p.bit} />,
      })),
    ...(q.trim()
      ? [
          {
            key: 'all',
            to: `/find?q=${encodeURIComponent(q.trim())}`,
            pic: <Tile i={Search} s={42} />,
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
        <div className="row" style={{ padding: '0 24px', borderBottom: '1px solid var(--line)' }}>
          <Icon i={Search} c="m" />
          <input
            autoFocus
            value={q}
            onChange={(e) => set(e.target.value)}
            placeholder="Find pages, answers, collections"
            aria-label="Find anything"
            style={{ flex: 1, minWidth: 0, height: 68, border: 0, outline: 0, background: 'none', fontSize: 21, letterSpacing: '-.03em' }}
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
        <div role="listbox" aria-label="Results" style={{ maxHeight: 'min(520px, 60svh)', overflow: 'auto', padding: 10 }}>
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
              style={{ width: '100%', gap: 14, padding: '9px 12px', borderRadius: 18, background: i === at ? 'var(--on)' : undefined }}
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

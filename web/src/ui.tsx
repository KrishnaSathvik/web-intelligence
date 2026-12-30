// The parts every screen is built from.
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Copy,
  FileText,
  Gauge,
  Globe,
  Hand,
  KeyRound,
  Sparkles,
  Unplug,
  X,
  type LucideIcon,
} from 'lucide-react';
import { copyText, go, picture, troubleOf, type Problem } from './lib.ts';

export const Icon = ({ i: I, s = 18, c }: { i: LucideIcon; s?: number; c?: string }) => (
  <I size={s} strokeWidth={s > 22 ? 1.4 : 1.6} className={`ic ${c ?? ''}`} aria-hidden />
);
type BtnProps = {
  children?: ReactNode;
  i?: LucideIcon;
  after?: LucideIcon;
  kind?: 'main' | 'line' | 'plain' | 'bad';
  onClick?: () => unknown;
  to?: string;
  href?: string;
  disabled?: boolean;
  busy?: boolean;
  type?: 'submit' | 'button';
  label?: string;
  small?: boolean;
  save?: boolean;
};
export const Btn = ({
  children,
  i,
  after,
  kind = 'plain',
  onClick,
  to,
  href,
  disabled,
  busy,
  type = 'button',
  label,
  small,
  save,
}: BtnProps) => {
  const [own, set] = useState(false);
  const wait = busy || own;
  const cls = `btn ${kind}${small ? ' small' : ''}${!children ? ' only' : ''}`;
  const inner = (
    <>
      {wait ? <span className="spin" /> : i && <Icon i={i} />}
      {children && <span>{children}</span>}
      {after &&
        (kind === 'main' && after === ArrowRight ? (
          <i className="arrow">
            <Icon i={after} s={22} />
          </i>
        ) : (
          <Icon i={after} />
        ))}
    </>
  );
  if (href)
    return (
      <a
        className={cls}
        href={href}
        download={save || undefined}
        aria-label={label}
        title={label}
        {...(save ? {} : { target: '_blank', rel: 'noreferrer noopener' })}
      >
        {inner}
      </a>
    );
  if (to)
    return (
      <a
        className={cls}
        href={to}
        aria-label={label}
        title={label}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey) return;
          e.preventDefault();
          go(to);
        }}
      >
        {inner}
      </a>
    );
  return (
    <button
      type={type}
      className={cls}
      disabled={disabled || wait}
      aria-label={label}
      title={label}
      aria-busy={wait || undefined}
      onClick={
        onClick &&
        (async (e) => {
          e.stopPropagation();
          const r = onClick();
          if (r instanceof Promise) {
            set(true);
            try {
              await r;
            } catch (x) {
              say(troubleOf(x).title, 'bad');
            } finally {
              set(false);
            }
          }
        })
      }
    >
      {inner}
    </button>
  );
};
export const A = ({ to, children, className, label }: { to: string; children: ReactNode; className?: string; label?: string }) => (
  <a
    href={to}
    className={className}
    aria-label={label}
    onClick={(e) => {
      if (e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      go(to);
    }}
  >
    {children}
  </a>
);
export const Card = ({
  children,
  className = '',
  title,
  right,
  pad = true,
  style,
}: {
  children?: ReactNode;
  className?: string;
  title?: ReactNode;
  right?: ReactNode;
  pad?: boolean;
  style?: CSSProperties;
}) => (
  <section className={`card ${pad ? 'pad' : ''} ${className}`} style={style}>
    {(title || right) && (
      <div className="cardhead">
        <h2>{title}</h2>
        {right}
      </div>
    )}
    {children}
  </section>
);

const COLORS = ['#34383F', '#C24A2B', '#2F6B5E', '#B4892B', '#5B616B', '#7A2230', '#0C6F70', '#8A6B3E', '#3F6A8A', '#4F7A4A'];
const KNOWN: Record<string, string> = {
  'brightdesk.example': '#34383F',
  'ostrahome.example': '#C24A2B',
  'norrvik.example': '#2F6B5E',
  'lapalmakitchen.example': '#B4892B',
  'quillkit.example': '#5B616B',
  'dailyharbor.example': '#7A2230',
  'tallyroom.example': '#0C6F70',
  'fieldnest.example': '#8A6B3E',
};
export const Fav = ({ host = '', icon, s = 24 }: { host?: string; icon?: string | null; s?: number }) => {
  const [bad, set] = useState(false);
  useEffect(() => set(false), [icon]);
  const h = host.replace(/^www\./, '');
  if (!h && !icon) return <Tile i={FileText} s={s} />;
  const bg = KNOWN[h] ?? COLORS[[...h].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];
  return icon && !bad ? (
    <img className="fav" src={picture(icon)} alt="" width={s} height={s} style={{ borderRadius: s * 0.28 }} onError={() => set(true)} />
  ) : (
    <span
      className="fav"
      aria-hidden
      style={{ width: s, height: s, borderRadius: s * 0.28, background: bg, fontSize: s * 0.54, lineHeight: `${s}px` }}
    >
      {(h[0] ?? '?').toUpperCase()}
    </span>
  );
};
/** The page's own picture, or its icon on a quiet square when it has none. */
export const Thumb = ({
  image,
  host,
  icon,
  s = 52,
  i,
}: {
  image?: string | null;
  host?: string;
  icon?: string | null;
  s?: number;
  i?: LucideIcon;
}) => {
  const [bad, set] = useState(false);
  useEffect(() => set(false), [image]);
  const r = Math.round(s * 0.27);
  if (image && !bad)
    return (
      <span className="thumb" style={{ width: s, height: s, borderRadius: r }}>
        <img className="big" src={picture(image)} alt="" loading="lazy" onError={() => set(true)} />
      </span>
    );
  if (i) return <Tile i={i} s={s} />;
  return icon ? (
    <span className="thumb" style={{ width: s, height: s, borderRadius: r, display: 'grid', placeItems: 'center' }}>
      <Fav host={host} icon={icon} s={Math.round(s * 0.62)} />
    </span>
  ) : (
    <Fav host={host} s={s} />
  );
};
export const Tile = ({ i, s = 24 }: { i: LucideIcon; s?: number }) => (
  <span className="tile" style={{ width: s, height: s, borderRadius: s * 0.28 }}>
    <Icon i={i} s={Math.round(s < 34 ? s * 0.58 : s * 0.42)} />
  </span>
);
export const Dot = ({ level, children }: { level: 'change' | 'bad'; children: ReactNode }) => (
  <span className="status">
    <i className={`dot ${level}`} />
    {children}
  </span>
);
export const Bar = ({ share, wide, label }: { share: number; wide?: boolean; label?: string }) => (
  <span
    className={`bar ${wide ? 'wide' : ''}`}
    role="progressbar"
    aria-valuenow={Math.round(share * 100)}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-label={label ?? 'Progress'}
  >
    <i style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
  </span>
);

/** On a phone a long row of choices slides sideways. The chosen one should never start out of sight. */
const useInView = (on: string) => {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = box.current,
      s = e?.querySelector('[aria-selected="true"],[aria-checked="true"]');
    if (!e || !s || e.scrollWidth <= e.clientWidth) return;
    const a = e.getBoundingClientRect(),
      b = s.getBoundingClientRect();
    if (b.right > a.right - 8) e.scrollLeft += b.right - a.right + 28;
    else if (b.left < a.left + 8) e.scrollLeft -= a.left - b.left + 28;
  }, [on]);
  return box;
};
export const Tabs = ({
  list,
  on,
  set,
  right,
  label = 'Views',
}: {
  list: { id: string; name: string; i?: LucideIcon; n?: number; fresh?: boolean }[];
  on: string;
  set: (id: string) => void;
  right?: ReactNode;
  label?: string;
}) => {
  const box = useInView(on + list.map((t) => t.name + ('n' in t ? t.n : '')).join());
  return (
    <div className="tabs">
      <div ref={box} role="tablist" aria-label={label}>
        {list.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={t.id === on} onClick={() => set(t.id)}>
            {t.i && <Icon i={t.i} />}
            {t.name}
            {t.n ? <em className={t.fresh ? 'new' : ''}>{t.n}</em> : null}
          </button>
        ))}
      </div>
      {right && <span className="right">{right}</span>}
    </div>
  );
};
export const Seg = ({
  list,
  on,
  set,
  label,
}: {
  list: { id: string; name: string; i?: LucideIcon }[];
  on: string;
  set: (id: string) => void;
  label: string;
}) => {
  const box = useInView(on + list.map((t) => t.name + ('n' in t ? t.n : '')).join());
  return (
    <div ref={box} className="seg" role="radiogroup" aria-label={label}>
      {list.map((t) => (
        <button key={t.id} role="radio" type="button" aria-checked={t.id === on} onClick={() => set(t.id)}>
          {t.i && <Icon i={t.i} />}
          {t.name}
        </button>
      ))}
    </div>
  );
};
export const Switch = ({ on, set, label, disabled }: { on: boolean; set: (v: boolean) => void; label: string; disabled?: boolean }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" disabled={disabled} onClick={() => set(!on)}>
    <i />
  </button>
);
export const Tick = ({ on, set, children, label }: { on: boolean; set: (v: boolean) => void; children?: ReactNode; label?: string }) => (
  <label className="tick">
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} aria-label={label} />
    <span className="box">
      <Check size={12} strokeWidth={3} />
    </span>
    {children && <span>{children}</span>}
  </label>
);
export const Field = ({
  label,
  hint,
  children,
  wrong,
}: {
  label: string;
  hint?: ReactNode;
  children: (id: string) => ReactNode;
  wrong?: string;
}) => {
  const id = useId();
  return (
    <div className={`field ${wrong ? 'wrong' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {wrong ? (
        <p className="err" role="alert">
          {wrong}
        </p>
      ) : (
        hint && <p className="m s">{hint}</p>
      )}
    </div>
  );
};
export const Pick = ({
  id,
  value,
  set,
  list,
  label,
}: {
  id?: string;
  value: string;
  set: (v: string) => void;
  list: { id: string; name: string }[];
  label?: string;
}) => (
  <span className="select">
    <select id={id} value={value} aria-label={label} onChange={(e) => set(e.target.value)}>
      {list.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
    <Icon i={ChevronDown} s={14} />
  </span>
);

/** A menu that opens under its button. */
export const Menu = ({
  label,
  i,
  children,
  kind = 'plain',
  list,
  align = 'right',
  small,
}: {
  label: string;
  i?: LucideIcon;
  children?: ReactNode;
  kind?: BtnProps['kind'];
  list: (
    | { name: string; i?: LucideIcon; to?: string; href?: string; save?: boolean; do?: () => unknown; about?: string; bad?: boolean }
    | null
    | false
    | undefined
  )[];
  align?: 'left' | 'right';
  small?: boolean;
}) => {
  const [open, set] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) set(false);
    };
    const key = (e: KeyboardEvent) => {
      const l = [...(box.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
      const n = l.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') {
        set(false);
        box.current?.querySelector('button')?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        l[(n + 1) % l.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        l[(n - 1 + l.length) % l.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', off);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="menu" ref={box} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className={`btn ${kind}${children ? '' : ' only'}${small ? ' small' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={children ? undefined : label}
        onClick={() => set(!open)}
      >
        {i && <Icon i={i} />}
        {children && <span>{children}</span>}
      </button>
      {open && (
        <div role="menu" className={`pop ${align}`}>
          {list
            .filter((x) => !!x)
            .map((x) => {
              const body = (
                <>
                  {x.i && <Icon i={x.i} />}
                  <span>
                    {x.name}
                    {x.about && <small>{x.about}</small>}
                  </span>
                </>
              );
              return x.href ? (
                <a
                  key={x.name}
                  role="menuitem"
                  href={x.href}
                  download={x.save || undefined}
                  {...(x.save ? {} : { target: '_blank', rel: 'noreferrer noopener' })}
                  onClick={() => set(false)}
                >
                  {body}
                </a>
              ) : (
                <button
                  key={x.name}
                  type="button"
                  role="menuitem"
                  className={x.bad ? 'badtext' : ''}
                  onClick={async () => {
                    set(false);
                    if (x.to) go(x.to);
                    else
                      try {
                        await x.do?.();
                      } catch (e) {
                        say(troubleOf(e).title, 'bad');
                      }
                  }}
                >
                  {body}
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
};
export const Dialog = ({ title, children, close, wide }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) => {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const shut = useRef(close);
  shut.current = close;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const f = () =>
      [...(box.current?.querySelectorAll<HTMLElement>('input,button,select,textarea,a[href]') ?? [])].filter((e) => !(e as any).disabled);
    (box.current?.querySelector<HTMLElement>('[autofocus],input:not([type=file]),textarea') ?? box.current)?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') shut.current();
      if (e.key === 'Tab') {
        const l = f();
        const a = document.activeElement;
        if (e.shiftKey && a === l[0]) {
          e.preventDefault();
          l.at(-1)?.focus();
        } else if (!e.shiftKey && a === l.at(-1)) {
          e.preventDefault();
          l[0]?.focus();
        }
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      before?.focus?.();
    };
  }, []);
  return (
    <div className="veil" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal aria-labelledby={id} className={`dialog ${wide ? 'wide' : ''}`} ref={box} tabIndex={-1}>
        <header>
          <h2 id={id}>{title}</h2>
          <Btn i={X} label="Close" onClick={close} />
        </header>
        {children}
      </div>
    </div>
  );
};

// ---- short messages at the bottom
type Note = { id: number; text: string; bad?: boolean; undo?: () => void };
let push: ((n: Note) => void) | null = null;
let seq = 0;
export const say = (text: string, kind?: 'bad') => push?.({ id: ++seq, text, bad: kind === 'bad' });
export const Notes = () => {
  const [l, set] = useState<Note[]>([]);
  useEffect(() => {
    push = (n) => {
      set((x) => [...x.slice(-2), n]);
      setTimeout(() => set((x) => x.filter((y) => y.id !== n.id)), n.bad ? 6000 : 2800);
    };
    return () => {
      push = null;
    };
  }, []);
  return (
    <div className="notes" role="status" aria-live="polite">
      {l.map((n) => (
        <div key={n.id} className="note">
          {n.bad ? <Icon i={CircleAlert} c="bad" /> : <Icon i={Check} />}
          {n.text}
        </div>
      ))}
    </div>
  );
};
export const copy = async (t: string, what = 'Copied') => {
  say((await copyText(t)) ? what : 'Your browser didn’t let us copy that', undefined);
};
export const CopyBtn = ({ text, label = 'Copy', kind = 'plain' }: { text: string; label?: string; kind?: BtnProps['kind'] }) => {
  const [ok, set] = useState(false);
  return (
    <button
      type="button"
      className={`btn ${kind} only small`}
      aria-label={label}
      title={label}
      onClick={async (e) => {
        e.stopPropagation();
        if (await copyText(text)) {
          set(true);
          setTimeout(() => set(false), 1500);
        }
      }}
    >
      <Icon i={ok ? Check : Copy} s={17} />
    </button>
  );
};

// ---- waiting, nothing here, and trouble
export const Wait = ({ rows = 6, tall }: { rows?: number; tall?: boolean }) => (
  <div className={`wait ${tall ? 'tall' : ''}`} role="status" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} style={{ width: `${92 - ((i * 37) % 40)}%` }} />
    ))}
  </div>
);
/** Three rings of dots around one sign. A gap in the rings means something is in the way. */
export const Halo = ({ i, kind = '' }: { i: LucideIcon; kind?: '' | 'no' | 'full' | 'live' }) => (
  <div className={`halo ${kind}`} aria-hidden>
    <svg viewBox="0 0 220 220">
      {[0, 1, 2].flatMap((r) =>
        Array.from({ length: 36 }, (_, k) => {
          const t = ((k + r * 0.5) / 36) * Math.PI * 2,
            d = 60 + r * 17;
          const gap = kind === 'no' && Math.cos(t) > 0.62;
          const near = kind === 'no' && !gap && Math.cos(t) > 0.36;
          const lit = kind === 'full' || near || (kind === 'live' && k < 12);
          return gap ? null : (
            <circle
              key={`${r}-${k}`}
              cx={110 + Math.cos(t) * d}
              cy={110 + Math.sin(t) * d}
              r={[2.6, 2, 1.4][r]}
              fill={lit ? 'var(--coral)' : r ? 'var(--lagoon)' : 'var(--ink)'}
              opacity={[1, 0.7, 0.45][r]}
            />
          );
        }),
      )}
    </svg>
    <span>
      <Icon i={i} s={30} />
    </span>
  </div>
);
export const Empty = ({ i, title, children, action }: { i: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="empty">
    <Halo i={i} />
    <h2>{title}</h2>
    {children && <p className="m">{children}</p>}
    {action && <div className="acts">{action}</div>}
  </div>
);
const SIGN: Record<string, LucideIcon> = {
  offline: Unplug,
  over_limit: Gauge,
  needs_ai: Sparkles,
  needs_search: Globe,
  refused: Hand,
  robots: Hand,
  bot_check: Hand,
  sign_in: KeyRound,
};
export const Sorry = ({ p, retry, children }: { p: Problem; retry?: () => unknown; children?: ReactNode }) => (
  <div className="empty" role="alert">
    <Halo i={SIGN[p.reason] ?? CircleAlert} kind={p.reason === 'over_limit' ? 'full' : /^needs_/.test(p.reason) ? '' : 'no'} />
    <h2>{p.title}</h2>
    <p className="m">{p.body}</p>
    <div className="acts">
      {p.reason === 'over_limit' && (
        <Btn kind="main" to="/spending?limit=1">
          Change limit
        </Btn>
      )}
      {p.reason === 'needs_ai' && (
        <Btn kind="main" to="/settings/services">
          Connect an AI model
        </Btn>
      )}
      {p.reason === 'needs_search' && (
        <Btn kind="main" to="/settings/services">
          Connect a search service
        </Btn>
      )}
      {retry && (
        <Btn kind="line" onClick={retry}>
          Try again
        </Btn>
      )}
      {children}
    </div>
  </div>
);
export const Wrong = ({ p }: { p: Problem | null }) =>
  p ? (
    <p className="err" role="alert">
      <Icon i={CircleAlert} s={15} />{' '}
      <span>
        <b>{p.title}.</b> {p.body}
        {p.reason === 'over_limit' && (
          <>
            {' '}
            <A to="/spending?limit=1">Change limit</A>
          </>
        )}
        {(p.reason === 'needs_ai' || p.reason === 'needs_search') && (
          <>
            {' '}
            <A to="/settings/services">Connect one</A>
          </>
        )}
      </span>
    </p>
  ) : null;

// ---- code, colored by hand so nothing extra has to load
const paint = (l: string): ReactNode[] => {
  const o: ReactNode[] = [];
  const re =
    /("(?:[^"\\]|\\.)*"(?=\s*:))|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|((?:^|\s)(?:#|\/\/).*$|\/\*.*?\*\/|<!--.*?-->)|(--[\w-]+(?=\s*:))|\b(import|from|const|let|await|async|return|print|for|in|export|new|def|with|as|if|else|static|enum|final|class)\b/g;
  let at = 0,
    m: RegExpExecArray | null;
  while ((m = re.exec(l))) {
    if (m.index > at) o.push(l.slice(at, m.index));
    const c = m[1] || m[4] ? 'k' : m[2] ? 'q' : m[3] ? 'c' : 'k';
    o.push(
      <span key={m.index} className={c}>
        {m[0]}
      </span>,
    );
    at = m.index + m[0].length;
    if (!m[0]) break;
  }
  o.push(l.slice(at));
  return o;
};
export const Code = ({ title, text, max }: { title: ReactNode; text: string; max?: number }) => {
  const lines = text.replace(/\n$/, '').split('\n');
  const cut = lines.length > 1200;
  return (
    <div className="code">
      <header>
        <span>{title}</span>
        <CopyBtn text={text} label="Copy this" />
      </header>
      <pre style={max ? { maxHeight: max } : undefined} tabIndex={0}>
        {lines.slice(0, 1200).map((l, i) => (
          <div key={i}>
            <i>{i + 1}</i>
            <code>{paint(l)}</code>
          </div>
        ))}
        {cut && (
          <div>
            <i />
            <code className="c">… and {lines.length - 1200} more lines. Export to get all of it.</code>
          </div>
        )}
      </pre>
    </div>
  );
};

/** Addresses can have brackets of their own, and a note after them, as on Wikipedia. */
const GOES = String.raw`\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)`;
const MARKS = () =>
  new RegExp(
    String.raw`!\[([^\]]*)\]${GOES}|\[(?!\^)((?:[^\][]|\[[^\]]*\])*)\]${GOES}|\*\*([^*]+)\*\*|__([^_]+)__|(?<!\w)[*_]([^*_\n]+)[*_](?!\w)|` +
      '`([^`]+)`' +
      String.raw`|\[\^([^\]\s]+)\]`,
    'g',
  );
/** Page text as people read it. Only plain formatting: nothing in it can run. */
const inline = (s: string, k = ''): ReactNode[] => {
  const o: ReactNode[] = [];
  const re = MARKS();
  let at = 0,
    m: RegExpExecArray | null,
    i = 0;
  while ((m = re.exec(s))) {
    if (m.index > at) o.push(s.slice(at, m.index));
    const key = `${k}${i++}`;
    if (m[2]) o.push(<img key={key} src={picture(m[2])} alt={m[1]} loading="lazy" onError={(e) => e.currentTarget.remove()} />);
    else if (m[4])
      o.push(
        /^https?:/.test(m[4]) ? (
          <a key={key} href={m[4]} target="_blank" rel="noreferrer noopener">
            {inline(m[3], `${key}-`)}
          </a>
        ) : (
          <span key={key}>{inline(m[3], `${key}-`)}</span>
        ),
      );
    else if (m[5] ?? m[6]) o.push(<b key={key}>{inline(m[5] ?? m[6], `${key}-`)}</b>);
    else if (m[7]) o.push(<em key={key}>{m[7]}</em>);
    else if (m[8]) o.push(<code key={key}>{m[8]}</code>);
    else o.push(<sup key={key}>{m[9]}</sup>);
    at = m.index + m[0].length;
  }
  o.push(s.slice(at).replace(/\\([\\`*_{}[\]()#+.!|>~-])/g, '$1'));
  return o;
};
const Block = ({ b }: { b: string }) => {
  const h = /^(#{1,6})\s+([\s\S]+)$/.exec(b);
  if (h) {
    const T = `h${Math.min(6, h[1].length + 1)}` as 'h2';
    return <T>{inline(h[2].replace(/\n/g, ' '))}</T>;
  }
  const note = /^\[\^([^\]]+)\]:\s*([\s\S]*)$/.exec(b);
  if (note)
    return (
      <p className="m s">
        <sup>{note[1]}</sup> {inline(note[2].replace(/\n\s*/g, ' '))}
      </p>
    );
  if (/^```/.test(b)) return <pre>{b.replace(/^```.*\n?/, '').replace(/\n?```$/, '')}</pre>;
  if (/^(-{3,}|\*{3,})$/.test(b.trim())) return <hr />;
  if (/^>/.test(b)) return <blockquote>{inline(b.replace(/^>\s?/gm, ''))}</blockquote>;
  const L = b.split('\n');
  if (L.length > 1 && L[0].includes('|') && /^\s*\|?[\s:|-]+\|?\s*$/.test(L[1])) {
    const row = (l: string) =>
      l
        .trim()
        .replace(/^\||\|$/g, '')
        .split(/(?<!\\)\|/)
        .map((c) => c.trim());
    return (
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {row(L[0]).map((c, i) => (
                <th key={i}>{inline(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {L.slice(2, 400).map((l, i) => (
              <tr key={i}>
                {row(l).map((c, j) => (
                  <td key={j}>{inline(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (/^\s*([-*+]|\d+[.)])\s/.test(b)) {
    const items: { d: number; t: string }[] = [];
    for (const l of L) {
      const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l);
      if (m) items.push({ d: Math.floor(m[1].length / 2), t: m[3] });
      else if (items.length) items.at(-1)!.t += ` ${l.trim()}`;
    }
    const T = /^\s*\d/.test(b) ? 'ol' : 'ul';
    return (
      <T>
        {items.map((x, i) => (
          <li key={i} style={x.d ? { marginLeft: x.d * 18 } : undefined}>
            {inline(x.t)}
          </li>
        ))}
      </T>
    );
  }
  return <p>{inline(b.replace(/ {2}\n/g, '\n'))}</p>;
};
export const Reading = ({ text, max = 60_000 }: { text: string; max?: number }) => {
  const t = text.slice(0, max);
  const parts: string[] = [];
  let code = '';
  for (const b of t.split(/\n{2,}/)) {
    if (code) {
      code += `\n\n${b}`;
      if (/```\s*$/.test(b)) {
        parts.push(code);
        code = '';
      }
    } else if (/^```/.test(b) && !/\n```\s*$/.test(b)) code = b;
    else if (b.trim()) parts.push(b);
  }
  if (code) parts.push(code);
  return (
    <div className="reading">
      {parts.map((b, i) => (
        <Block key={i} b={b} />
      ))}
      {text.length > max && <p className="m">This page goes on. Export it to get the rest.</p>}
    </div>
  );
};
/** Text with the words someone looked for picked out. */
export const Bit = ({ t }: { t: string }) => (
  <>
    {t
      .replace(/[#*_`|]/g, '')
      .split(/(\u0001[^\u0002]*\u0002)/)
      .map((x, i) => (x[0] === '\u0001' ? <mark key={i}>{x.slice(1, -1)}</mark> : x))}
  </>
);

export type Me = {
  app: string;
  url: string;
  setup: boolean;
  locked: boolean;
  visitors: boolean;
  welcomed: boolean;
  theme: string;
  node?: string;
  folder?: string;
  user: { id: string; name: string; email?: string; role: 'owner' | 'editor' | 'viewer' } | null;
};
export const MeContext = createContext<Me>(null as any);
export const useMe = () => useContext(MeContext);
export { ChevronRight };
// ---- asking before something can't be undone
let askSure: ((q: { title: string; body?: string; yes: string; done: (v: boolean) => void }) => void) | null = null;
export const sure = (title: string, body = '', yes = 'Delete') =>
  new Promise<boolean>((done) => (askSure ? askSure({ title, body, yes, done }) : done(false)));
export const Sure = () => {
  const [q, set] = useState<any>(null);
  useEffect(() => {
    askSure = set;
    return () => {
      askSure = null;
    };
  }, []);
  if (!q) return null;
  const end = (v: boolean) => {
    set(null);
    q.done(v);
  };
  return (
    <Dialog title={q.title} close={() => end(false)}>
      {q.body && <p className="m">{q.body}</p>}
      <div className="acts">
        <Btn onClick={() => end(false)}>Cancel</Btn>
        <Btn kind="bad" onClick={() => end(true)}>
          {q.yes}
        </Btn>
      </div>
    </Dialog>
  );
};

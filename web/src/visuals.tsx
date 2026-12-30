// The big pictures: the ring, the fan, many pages into one answer, a site in orbit, a price through time.
// Each one draws real things. They move once, when there's something to show, and hold still for anyone who asks for less motion.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { calm, date, many, money, num, phone, picture } from './lib.ts';
import { Fav, Icon } from './ui.tsx';
import { Frame, type Spot } from './frame.tsx';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** How big a box is, and again whenever that changes. */
export const useSize = (r: RefObject<HTMLElement | null>, w = 0, h = 0) => {
  const [s, set] = useState({ w, h });
  useLayoutEffect(() => {
    const e = r.current;
    if (!e || typeof ResizeObserver === 'undefined') return;
    const f = () => set((o) => (o.w === e.clientWidth && o.h === e.clientHeight ? o : { w: e.clientWidth || w, h: e.clientHeight || h }));
    f();
    const o = new ResizeObserver(f);
    o.observe(e);
    return () => o.disconnect();
  }, [r]); // eslint-disable-line
  return s;
};
/** Runs on every frame, only while its box can be seen. */
const useFrames = (r: RefObject<HTMLElement | null>, f: (dt: number, t: number) => void, on = true) => {
  const g = useRef(f);
  g.current = f;
  useEffect(() => {
    const e = r.current;
    if (!e || !on || calm() || typeof IntersectionObserver === 'undefined') return;
    let id = 0,
      last = 0,
      seen = false;
    const go = (t: number) => {
      g.current(Math.min(50, last ? t - last : 16), t);
      last = t;
      if (seen) id = requestAnimationFrame(go);
    };
    const o = new IntersectionObserver(([x]) => {
      const now = x.isIntersecting;
      if (now && !seen) {
        seen = true;
        last = 0;
        id = requestAnimationFrame(go);
      } else if (!now) {
        seen = false;
        cancelAnimationFrame(id);
      }
    });
    o.observe(e);
    return () => {
      o.disconnect();
      seen = false;
      cancelAnimationFrame(id);
    };
  }, [r, on]);
};

/* ---------- the ring of pages on the front page ---------- */
export type Shown = { id: string; img: string; name: string; gives: string; shape: number };
export const Ring = ({
  list,
  pick,
  onPick,
  children,
}: {
  list: Shown[];
  pick: number;
  onPick: (i: number) => void;
  children: ReactNode;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const orb = useRef<HTMLDivElement>(null);
  const s = useRef({ a: Math.PI / 2 - 0.12, v: 0, target: null as number | null, born: 0, mx: 0, my: 0, rx: 500, ry: 260, moved: 0 });
  const drag = useRef<{ x: number; a: number } | null>(null);
  const said = useRef(pick);
  const { w, h } = useSize(box, 1200, 800);
  const draw = useCallback(() => {
    const o = s.current;
    const B = orb.current?.children;
    if (!B) return;
    const e = 1 - (1 - o.born) ** 4;
    for (let i = 0; i < B.length; i++) {
      const t = o.a + (i / B.length) * Math.PI * 2,
        c = Math.cos(t),
        n = Math.sin(t),
        d = (n + 1) / 2;
      const x = c * o.rx * e + o.mx * d * 16,
        y = (n * o.ry - c * o.ry * 0.13) * e + o.my * d * 10,
        k = (0.56 + 0.58 * d) * (0.4 + 0.6 * e);
      const b = B[i] as HTMLElement;
      b.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) perspective(900px) rotateY(${(c * 30).toFixed(1)}deg) rotateZ(${(c * -3).toFixed(1)}deg) scale(${k.toFixed(3)})`;
      b.style.zIndex = String(Math.round(d * 50));
      b.style.opacity = String(e);
      if (n > 0.985 && o.target === null && said.current !== i) {
        said.current = i;
        onPick(i);
      }
    }
  }, [onPick]);
  const p = w <= 760;
  const u = p ? clamp(w / 3.7, 84, 120) : clamp(w / 7.6, 120, 196);
  useLayoutEffect(() => {
    s.current.rx = p ? w * 0.56 : Math.min(w * 0.44, 700);
    s.current.ry = h * (p ? 0.33 : 0.335);
    if (calm()) s.current.born = 1;
    draw();
  }, [w, h, p, draw]);
  useFrames(box, (dt) => {
    const o = s.current;
    o.born = Math.min(1, o.born + dt / 1500);
    if (o.target !== null) {
      const g = o.target - o.a;
      o.a += g * Math.min(1, dt / 170);
      if (Math.abs(g) < 0.002) o.a = o.target;
    } else if (!drag.current) {
      o.a += (0.00006 + o.v) * dt;
      o.v *= 0.94;
    }
    draw();
  });
  const rest = useRef(0);
  const front = (i: number) => {
    const o = s.current;
    let t = Math.PI / 2 - (i / list.length) * Math.PI * 2;
    while (t - o.a > Math.PI) t -= Math.PI * 2;
    while (t - o.a < -Math.PI) t += Math.PI * 2;
    o.target = t;
    said.current = i;
    onPick(i);
    clearTimeout(rest.current);
    rest.current = window.setTimeout(() => (o.target = null), 4200);
    if (calm()) {
      o.a = t;
      draw();
    }
  };
  useEffect(() => () => clearTimeout(rest.current), []);
  return (
    <section
      className="panel ringbox"
      ref={box}
      onPointerDown={(e) => {
        if ((e.target as Element).closest('form,a,.corner button')) return;
        drag.current = { x: e.clientX, a: s.current.a };
        s.current.moved = 0;
        s.current.v = 0;
        s.current.target = null;
      }}
      onPointerMove={(e) => {
        const o = s.current;
        const g = drag.current;
        if (!g) {
          if (e.pointerType === 'mouse') {
            o.mx = (e.clientX / innerWidth) * 2 - 1;
            o.my = (e.clientY / innerHeight) * 2 - 1;
          }
          return;
        }
        const d = e.clientX - g.x;
        o.moved = Math.max(o.moved, Math.abs(d));
        const n = g.a - (d / o.rx) * 0.9;
        o.v = clamp((n - o.a) / 16, -0.0016, 0.0016);
        o.a = n;
        draw();
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
    >
      <div className="orb" ref={orb}>
        {list.map((x, i) => (
          <button
            key={x.id}
            type="button"
            aria-label={`${x.name}: ${x.gives}`}
            tabIndex={-1}
            style={
              {
                '--w': `${u * (x.shape > 1 ? 1.16 : x.shape === 1 ? 1.02 : 0.94)}px`,
                '--ht': `${(u * (x.shape > 1 ? 1.16 : x.shape === 1 ? 1.02 : 0.94)) / x.shape}px`,
              } as CSSProperties
            }
            onClick={() => s.current.moved < 6 && front(i)}
          >
            <img src={x.img} alt="" draggable={false} />
          </button>
        ))}
      </div>
      {children}
    </section>
  );
};

/* ---------- a page goes in, its details come out ---------- */
export const InOut = ({ img, name, facts }: { img: string; name: string; facts: [string, string][] }) => {
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(box, 1100, 600);
  const p = w <= 700;
  const [lines, set] = useState<{ d: string; x: number; y: number }[]>([]);
  const at = (i: number): CSSProperties & { y: number; l: boolean } => {
    const l = i % 2 === 0,
      r = i >> 1;
    const y = p ? 360 + r * 92 + (l ? 0 : 40) : h * [0.16, 0.5, 0.84][r] + (l ? 0 : -14);
    const o = p ? 0 : w * [0.055, 0, 0.1][r];
    return { top: y, y, l, ...(l ? { left: o } : { right: o, textAlign: 'right' }) };
  };
  useLayoutEffect(() => {
    const e = box.current;
    if (!e) return;
    const o = e.getBoundingClientRect();
    set(
      [...e.querySelectorAll('.fact')].map((f, i) => {
        const b = f.getBoundingClientRect(),
          { y, l } = at(i),
          r = i >> 1;
        const sg = l ? -1 : 1;
        if (p) {
          const sx = w / 2 + sg * (5 + (2 - r) * 9),
            ex = l ? b.right - o.left + 14 : b.left - o.left - 14;
          return { d: `M${sx} 272 V${y - 46} C${sx} ${y - 12},${sx + (ex - sx) * 0.35} ${y},${ex} ${y}`, x: ex, y };
        }
        const ex = l ? b.right - o.left + 20 : b.left - o.left - 20,
          sx = w / 2 + sg * 138,
          sy = h / 2 + [-90, 6, 104][r];
        return { d: `M${sx} ${sy} C${sx + sg * 130} ${sy},${ex - sg * 110} ${y},${ex} ${y}`, x: ex, y };
      }),
    );
  }, [w, h, p, name, facts]); // eslint-disable-line
  return (
    <div className="io" ref={box}>
      <div className="glow" />
      <svg aria-hidden>
        {lines.map((l, i) => (
          <g key={`${name}${i}`}>
            <path d={l.d} fill="none" stroke="var(--rule)" strokeWidth={1.3} />
            <circle cx={l.x} cy={l.y} r={4} fill="var(--ink)" />
            {!calm() && (
              <circle r={4.5} fill="var(--coral)" opacity={0}>
                <animateMotion
                  path={l.d}
                  dur="2.8s"
                  begin={`${i * 0.4}s`}
                  repeatCount="indefinite"
                  calcMode="spline"
                  keyTimes="0;1"
                  keySplines=".4 0 .4 1"
                />
                <animate attributeName="opacity" values="0;1;1;0" dur="2.8s" begin={`${i * 0.4}s`} repeatCount="indefinite" />
              </circle>
            )}
          </g>
        ))}
      </svg>
      <img key={img} src={img} alt={name} />
      {facts.map(([n, v], i) => {
        const { y: _, l: __, ...st } = at(i);
        return (
          <div key={name + n} className="fact" style={st}>
            <small>{n}</small>
            <span>{v}</span>
          </div>
        );
      })}
    </div>
  );
};

/* ---------- a row of ticks you can slide along ---------- */
export type Point = { day: number; when: string; amount: number; note: string };
export const Dial = ({ list, days, start, img }: { list: Point[]; days: number; start: number; img: string }) => {
  const box = useRef<HTMLDivElement>(null);
  const c = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(box, 1100, 300);
  const pos = useRef(days);
  const dir = useRef(-1);
  const auto = useRef(true);
  const [cur, set] = useState(list.length - 1);
  const [v, put] = useState(days);
  const p = w <= 700;
  const day = (d: number) => date(start + d * 86_400_000);
  const draw = () => {
    const pad = p ? 18 : 56,
      X = (d: number) => pad + (d / days) * (w - pad * 2),
      px = X(pos.current);
    let i = 0;
    list.forEach((e, n) => pos.current >= e.day - 0.01 && (i = n));
    if (i !== cur) set(i);
    const n = card.current;
    if (n) n.style.transform = `translateX(${clamp(px - n.offsetWidth / 2, 14, Math.max(14, w - n.offsetWidth - 14))}px)`;
    const e = c.current,
      x = e?.getContext?.('2d');
    if (!e || !x) return;
    e.width = w * 2;
    e.height = h * 2;
    x.setTransform(2, 0, 0, 2, 0, 0);
    x.lineCap = 'round';
    const base = h - 58;
    for (let k = 0; k <= days * 2; k++) {
      const q = X(k / 2),
        g = Math.exp(-((q - px) ** 2) / (2 * (w * 0.075) ** 2)),
        big = k % 2 === 0;
      x.strokeStyle = `rgba(255,255,255,${(0.28 + 0.72 * g) * (big ? 1 : 0.6)})`;
      x.lineWidth = big ? 1.6 : 1;
      x.beginPath();
      x.moveTo(q, base);
      x.lineTo(q, base - (big ? 13 : 6) - g * (big ? 74 : 46));
      x.stroke();
    }
    for (const t of list) {
      const q = X(t.day),
        g = Math.exp(-((q - px) ** 2) / (2 * (w * 0.075) ** 2));
      x.fillStyle = '#ff8d7c';
      x.beginPath();
      x.arc(q, base - 26 - g * 76, 4.5 + g * 2, 0, 7);
      x.fill();
    }
    x.fillStyle = '#ffffffd0';
    x.font = `400 ${p ? 14 : 16}px Host`;
    x.textAlign = 'center';
    for (const d of p ? [4, days / 2, days - 5] : [0, days * 0.25, days / 2, days * 0.75, days - 1])
      x.fillText(day(Math.round(d)), X(d), h - 24);
  };
  useEffect(draw, [w, h]); // eslint-disable-line
  useFrames(box, (dt) => {
    if (!auto.current) return;
    pos.current += (dir.current * dt) / 330;
    if (pos.current < 1) dir.current = 1;
    if (pos.current > days - 1) dir.current = -1;
    draw();
  });
  const e = list[cur];
  return (
    <div className="dial" ref={box}>
      <canvas ref={c} aria-hidden />
      <div className="dialnote" ref={card} aria-live="off">
        <img src={img} alt="" />
        <div>
          <small>
            {e.when}, {e.note}
          </small>
          <b>{cur ? `${money(list[cur - 1].amount)} to ${money(e.amount)}` : money(e.amount)}</b>
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={days}
        step={0.5}
        value={v}
        aria-label="Slide through the days"
        aria-valuetext={`${day(v)}, ${money(e.amount)}`}
        onChange={(x) => {
          auto.current = false;
          pos.current = +x.target.value;
          put(+x.target.value);
          draw();
        }}
      />
    </div>
  );
};

/* ---------- a turning world of dots ---------- */
export const Globe = () => {
  const c = useRef<HTMLCanvasElement>(null);
  const { w, h } = useSize(c, 1200, 700);
  const r = useRef(0);
  const P = useMemo(
    () =>
      Array.from({ length: 3600 }, (_, i) => {
        const y = 1 - (2 * (i + 0.5)) / 3600,
          q = Math.sqrt(1 - y * y),
          t = i * 2.399963;
        return [Math.cos(t) * q, y, Math.sin(t) * q];
      }),
    [],
  );
  const draw = () => {
    const e = c.current,
      x = e?.getContext?.('2d');
    if (!e || !x || !w) return;
    e.width = w * 2;
    e.height = h * 2;
    x.setTransform(2, 0, 0, 2, 0, 0);
    const p = w <= 760,
      R = p ? w * 0.86 : Math.min(w * 0.5, 760),
      cx = w / 2,
      cy = h * (p ? 0.6 : 0.54) + R,
      A = 0.42;
    const night = getComputedStyle(document.documentElement).colorScheme.includes('dark');
    const S = night
      ? [
          [60, 160, 152],
          [143, 216, 204],
          [255, 190, 176],
          [255, 111, 94],
        ]
      : [
          [6, 58, 64],
          [18, 124, 122],
          [246, 150, 134],
          [255, 111, 94],
        ];
    for (const [a, b, d] of P) {
      const X = a * Math.cos(r.current) + d * Math.sin(r.current),
        Z = d * Math.cos(r.current) - a * Math.sin(r.current),
        Y = b * Math.cos(A) - Z * Math.sin(A),
        z = Z * Math.cos(A) + b * Math.sin(A);
      if (z < -0.15) continue;
      const sx = cx + X * R,
        sy = cy - Y * R;
      if (sy > h + 4) continue;
      const q = clamp((X + 1) / 2 + Math.sin(a * 5 + b * 4) * 0.16, 0, 1) ** 1.2 * 2.999,
        j = q | 0,
        m = S[j].map((v, i) => (v + (S[j + 1][i] - v) * (q - j)) | 0),
        lift = Math.max(0, Math.sin(a * 4 + r.current * 3) * Math.sin(d * 5)) * 0.5;
      x.fillStyle = `rgba(${m},${clamp(0.22 + z * 0.95, 0, 1)})`;
      x.beginPath();
      x.arc(sx, sy, 1.1 + z * 1.7 + lift * 1.5, 0, 7);
      x.fill();
    }
  };
  useEffect(() => {
    draw();
    window.addEventListener('theme', draw);
    return () => window.removeEventListener('theme', draw);
  }, [w, h]); // eslint-disable-line
  useFrames(c as any, (dt) => {
    r.current += dt * 0.00009;
    draw();
  });
  return <canvas ref={c} aria-hidden />;
};

/* ---------- pages held like cards in a hand ---------- */
export type FanCard = { id: string; name: string; sub: string; img?: string | null; src?: string; open: () => unknown };
export const Fan = ({ list, small }: { list: FanCard[]; small?: boolean }) => {
  const mid = Math.min(Math.floor(list.length / 2), 3);
  const [cur, set] = useState(mid);
  const box = useRef<HTMLDivElement>(null);
  const [vw, wide] = useState(() => window.innerWidth);
  useEffect(() => {
    const f = () => wide(window.innerWidth);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const p = vw <= 760;
  const w = p ? 128 : clamp(vw * (small ? 0.118 : 0.155), small ? 128 : 150, small ? 186 : 250),
    h = w * 1.32;
  const at = Math.min(cur, list.length - 1);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  // Further out they'd sit behind the box, where nobody can press them.
  const reach = small && !p ? 1 : p ? 2 : 3;
  const c = list[at];
  const [bad, fail] = useState<string[]>([]);
  if (!c) return null;
  return (
    <>
      <div className="fancap" aria-live="polite">
        {c.name}
        <span>{c.sub}</span>
      </div>
      <div
        className="fan"
        ref={box}
        style={{ ...(small && !p ? { left: '84%' } : {}), '--w': `${w}px`, '--ht': `${h}px`, touchAction: 'pan-y' } as CSSProperties}
        onPointerDown={(e) => (drag.current = { x: e.clientX, moved: false })}
        onPointerMove={(e) => {
          const g = drag.current;
          if (!g || e.pointerType === 'mouse') return;
          const d = e.clientX - g.x;
          if (Math.abs(d) > 42) {
            set(clamp(at - Math.sign(d), 0, list.length - 1));
            drag.current = { x: e.clientX, moved: true };
          }
        }}
      >
        {list.map((x, i) => {
          const d = i - at;
          const img = x.img && !bad.includes(x.id);
          return (
            <button
              key={x.id}
              type="button"
              aria-label={`${x.name}, ${x.sub}`}
              tabIndex={Math.abs(d) > reach ? -1 : 0}
              onPointerEnter={(e) => e.pointerType === 'mouse' && set(i)}
              onFocus={(e) => e.target.matches?.(':focus-visible') && set(i)}
              onClick={() => {
                if (drag.current?.moved) return;
                if (i !== at) set(i);
                else void x.open();
              }}
              style={{
                transform: `rotate(${d * (p ? 6.2 : small ? 8.4 : 9.5)}deg) translateY(${(p ? 22 : small ? -h * 0.06 : -h * 0.26) - (d ? 0 : p ? 34 : h * 0.16)}px)`,
                zIndex: 20 - Math.abs(d),
                opacity: Math.abs(d) > reach ? 0 : 1,
                pointerEvents: Math.abs(d) > reach ? 'none' : undefined,
              }}
            >
              {img ? (
                <img
                  src={picture(x.img)}
                  alt=""
                  draggable={false}
                  onError={() => fail((l) => [...l, x.id])}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : x.src ? (
                <Frame src={x.src} base={620} still title={x.name} />
              ) : (
                <span
                  style={{
                    display: 'grid',
                    placeItems: 'end start',
                    height: '100%',
                    padding: 14,
                    color: '#fff',
                    background: 'linear-gradient(150deg,#04343a,#0c6f70 60%,#ff8d7c)',
                    lineHeight: 1.1,
                  }}
                >
                  {x.name.slice(0, 60)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
};

/* ---------- many pages, one answer ---------- */
export const DotRing = ({ share, r0 = 58, n = 32, live }: { share: number; r0?: number; n?: number; live?: boolean }) => (
  <svg viewBox="0 0 180 180" aria-hidden style={live && !calm() ? { animation: 'spin 16s linear infinite' } : undefined}>
    {[0, 1, 2].flatMap((r) =>
      Array.from({ length: n }, (_, i) => {
        const t = ((i + r * 0.5) / n) * Math.PI * 2 - Math.PI / 2,
          d = r0 + r * 12,
          lit = i / n < share;
        return (
          <circle
            key={`${r}-${i}`}
            cx={90 + Math.cos(t) * d}
            cy={90 + Math.sin(t) * d}
            r={[2.3, 1.7, 1.1][r]}
            fill={lit ? (r ? 'var(--lagoon)' : 'var(--ink)') : 'var(--soft)'}
            opacity={lit ? [1, 0.8, 0.6][r] : 0.32}
          />
        );
      }),
    )}
  </svg>
);
export type From = { id: string; name: string; host?: string; icon?: string | null; image?: string | null; used: boolean; read?: boolean };
export const Many = ({
  list,
  on,
  pick,
  play,
  busy,
  count,
  of,
  children,
}: {
  list: From[];
  on?: string | null;
  pick?: (id: string) => void;
  /** Draws the lines in one after another, once. */
  play?: boolean;
  busy?: boolean;
  count: number;
  of?: number;
  children: ReactNode;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(box, 1200, 460);
  const shown = list.slice(0, phone() ? 6 : 8);
  const [d, set] = useState<{ l: { d: string; x: number; y: number }[]; out: string }>({ l: [], out: '' });
  const key = shown.map((x) => x.id + x.name).join();
  useLayoutEffect(() => {
    const e = box.current;
    if (!e) return;
    const o = e.getBoundingClientRect(),
      hub = e.querySelector('.hub')!.getBoundingClientRect(),
      a = e.querySelector('.said,.saidbox')?.getBoundingClientRect();
    const p = window.innerWidth <= 760;
    const hx = hub.left - o.left + hub.width / 2,
      hy = hub.top - o.top + hub.height / 2,
      gap = p ? 40 : 50;
    set({
      l: [...e.querySelectorAll('.src')].map((s) => {
        const b = s.getBoundingClientRect();
        if (p && !busy && a) {
          // On a phone the answer comes first, and its pages hang underneath.
          const x = b.left - o.left + b.width / 2,
            y = b.top - o.top - 5,
            t = a.bottom - o.top;
          return { d: `M${x} ${y} C${x} ${y - 34},${w / 2} ${t + 44},${w / 2} ${t}`, x, y };
        }
        if (p) {
          const x = b.left - o.left + b.width / 2,
            y = b.bottom - o.top + 5;
          return { d: `M${x} ${y} C${x} ${y + 44},${hx} ${hy - 110},${hx} ${hy - gap}`, x, y };
        }
        const x = b.right - o.left + 12,
          y = b.top - o.top + b.height / 2;
        return { d: `M${x} ${y} C${x + (hx - x) * 0.55} ${y},${hx - 150} ${hy},${hx - gap} ${hy}`, x, y };
      }),
      out: !a || (p && !busy) ? '' : p ? `M${hx} ${hy + gap}V${a.top - o.top - 2}` : `M${hx + gap} ${hy}H${a.left - o.left - 2}`,
    });
  }, [w, h, key, busy]);
  const go = play && !calm();
  return (
    <div className={`many ${go ? 'play' : ''} ${busy ? 'busy' : ''}`} ref={box}>
      <svg aria-hidden>
        {d.l.map((l, i) => {
          const s = shown[i];
          if (!s) return null;
          const hot = on === s.id;
          return (
            <g key={s.id}>
              <path
                d={l.d}
                fill="none"
                pathLength={1}
                stroke={hot ? 'var(--coral)' : 'var(--ink)'}
                strokeOpacity={hot ? 1 : busy ? (s.read ? 0.5 : 0.14) : s.used ? 0.62 : 0.14}
                strokeWidth={hot ? 2.5 : 1.4}
                style={{ '--n': i } as CSSProperties}
              />
              <circle cx={l.x} cy={l.y} r={3.5} fill={hot ? 'var(--coral)' : 'var(--ink)'} opacity={s.used || hot || busy ? 1 : 0.3} />
              {busy && s.read && !calm() && (
                <circle r={4} fill="var(--coral)" opacity={0}>
                  <set attributeName="opacity" to="1" begin={`${i * 0.23}s`} />
                  <animateMotion path={l.d} dur="1.8s" begin={`${i * 0.23}s`} repeatCount="indefinite" />
                </circle>
              )}
            </g>
          );
        })}
        {d.out && <path className="out" d={d.out} fill="none" pathLength={1} stroke="var(--ink)" strokeWidth={1.6} />}
      </svg>
      <div className="srcs">
        {shown.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`src ${s.used || (busy && s.read) ? 'used' : ''} ${on === s.id ? 'sel' : ''}`}
            title={s.used || busy ? s.name : `${s.name}. Read, but it had nothing about this`}
            onClick={() => pick?.(s.id)}
          >
            <Fav host={s.host} icon={s.icon} s={28} />
            <span className="cut">{s.name}</span>
          </button>
        ))}
        {list.length > shown.length && (
          <span className="m s" style={{ paddingLeft: 12 }}>
            and {num(list.length - shown.length)} more
          </span>
        )}
      </div>
      <div className="hub" aria-label={of ? `${count} of ${of} pages read` : `${many(count, 'page')} read`} role="img">
        <DotRing share={of ? count / of : count ? 1 : 0} live={busy} />
        <b>{num(count)}</b>
      </div>
      {children}
    </div>
  );
};

/* ---------- a site, with every page around it ---------- */
export type Node = {
  id: string;
  name: string;
  image?: string | null;
  color?: string;
  state?: 'ok' | 'wait' | 'bad' | 'dim';
  open?: () => void;
};
/** How many things fit on each ring, so three pages look deliberate and two hundred still fit. */
export const rings = (n: number, tile: number, m: number, sun = 0) => {
  // Nothing touches the middle, and nothing is cut off at the edge.
  const inner = Math.max(m * 0.46, sun + tile / 2 + 8),
    outer = Math.min(m * 0.93, m - tile / 2 - 6);
  if (inner > outer) return null;
  for (let k = 1; k < 9; k++) {
    const rs = Array.from({ length: k }, (_, i) =>
      k === 1 ? Math.min(outer, Math.max(inner, m * 0.72)) : inner + ((outer - inner) * i) / (k - 1),
    );
    const cap = rs.map((r) => Math.floor((Math.PI * 2 * r) / (tile * 1.22)));
    const all = cap.reduce((a, b) => a + b, 0);
    if (all >= n && (k === 1 || (outer - inner) / (k - 1) > tile * 0.92)) {
      let left = n;
      const share = n / all;
      return rs.map((r, i) => {
        const c = i === k - 1 ? left : Math.min(left, Math.max(1, Math.round(cap[i] * share)));
        left -= c;
        return { r, c };
      });
    }
    if (k > 1 && (outer - inner) / (k - 1) < tile * 0.92) return null;
  }
  return null;
};
export const Orbit = ({ list, turn, children }: { list: Node[]; turn?: boolean; children: ReactNode }) => {
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(box, 700, 600);
  const at = useRef(0);
  const els = useRef<Map<string, HTMLElement | SVGElement>>(new Map());
  const p = w <= 560;
  const m = Math.min(w, h) / 2;
  const plan = useMemo(() => {
    const pics = list.filter((x) => x.image);
    const show = new Set((pics.length ? pics : []).slice(0, p ? 14 : 24).map((x) => x.id));
    const n = list.length;
    // Try bigger tiles first; go down until everything fits.
    const sizes = show.size
      ? p
        ? [58, 50, 42, 34, 28, 22, 17]
        : [96, 84, 72, 62, 54, 46, 38, 30, 24]
      : p
        ? [22, 18, 15, 12, 10, 8]
        : [30, 25, 21, 18, 15, 12, 10, 8];
    let t = sizes.at(-1)!,
      rs = null as { r: number; c: number }[] | null;
    for (const s of sizes) {
      rs = rings(n, s, m, p ? 52 : 86);
      if (rs) {
        t = s;
        break;
      }
    }
    rs ??= rings(n, 6, m) ?? [{ r: m * 0.9, c: n }];
    // Pictures sit where there is most room; plain pages fill in between them.
    const order = [...list].sort((a, b) => Number(show.has(b.id)) - Number(show.has(a.id)));
    const spots: { ring: number; r: number; t: number }[] = [];
    rs.forEach((g, k) => {
      for (let i = 0; i < g.c; i++) spots.push({ ring: k, r: g.r, t: (i / g.c) * Math.PI * 2 + k * 0.7 });
    });
    const every = show.size ? Math.max(1, spots.length / show.size) : 1;
    const used = new Set<number>();
    const place = new Map<string, number>();
    [...show].forEach((id, i) => {
      let k = Math.floor(i * every);
      while (used.has(k) && k < spots.length) k++;
      used.add(k);
      place.set(id, k);
    });
    let k = 0;
    for (const x of order) {
      if (place.has(x.id)) continue;
      while (used.has(k)) k++;
      used.add(k);
      place.set(x.id, k);
    }
    return { rs, t, show, spots, place };
  }, [list, m, p]);
  const draw = () => {
    for (const x of list) {
      const e = els.current.get(x.id),
        s = plan.spots[plan.place.get(x.id) ?? 0];
      if (!e || !s) continue;
      const a = s.t + at.current * (s.ring % 2 ? -1 : 1) * (1 - s.ring * 0.12),
        cx = w / 2 + Math.cos(a) * s.r,
        cy = h / 2 + Math.sin(a) * s.r;
      if (e instanceof SVGElement) e.setAttribute('transform', `translate(${cx.toFixed(1)} ${cy.toFixed(1)})`);
      else e.style.transform = `translate3d(${(cx - plan.t / 2).toFixed(1)}px,${(cy - plan.t / 2).toFixed(1)}px,0)`;
    }
  };
  useLayoutEffect(draw);
  useFrames(
    box,
    (dt) => {
      at.current += dt * 0.00005;
      draw();
    },
    turn,
  );
  const keep = (id: string) => (e: any) => {
    if (e) els.current.set(id, e);
    else els.current.delete(id);
  };
  return (
    <div className="orbit" ref={box} role="img" aria-label={`${many(list.length, 'page')} on this site`}>
      <svg aria-hidden>
        {plan.rs.map((g) => (
          <circle
            key={g.r}
            cx={w / 2}
            cy={h / 2}
            r={g.r}
            fill="none"
            stroke="var(--rule)"
            strokeDasharray="1 7"
            strokeWidth={2}
            strokeLinecap="round"
          />
        ))}
        {list
          .filter((x) => !plan.show.has(x.id))
          .map((x) => {
            const r = Math.min(plan.t * (plan.show.size ? 0.22 : 0.42), 14);
            return (
              <g
                key={x.id}
                ref={keep(x.id)}
                opacity={x.state === 'dim' ? 0.3 : 1}
                onClick={x.open}
                style={{ cursor: x.open ? 'pointer' : undefined }}
              >
                <title>{x.name}</title>
                {x.state === 'bad' ? (
                  <circle r={r - 1} fill="none" stroke="var(--bad)" strokeWidth={2} />
                ) : x.state === 'wait' ? (
                  <circle r={r * 0.6} fill="var(--soft)" opacity={0.55} />
                ) : (
                  <circle r={x.state === 'dim' ? r * 0.6 : r} fill={x.state === 'dim' ? 'var(--soft)' : (x.color ?? 'var(--lagoon)')} />
                )}
              </g>
            );
          })}
      </svg>
      {list
        .filter((x) => plan.show.has(x.id))
        .map((x) => (
          <button
            key={x.id}
            ref={keep(x.id)}
            type="button"
            tabIndex={-1}
            title={x.name}
            className={`n ${x.state === 'dim' ? 'dim' : x.state === 'bad' ? 'no' : ''}`}
            onClick={x.open}
            style={{ width: plan.t, height: plan.t, borderRadius: plan.t * 0.22 }}
          >
            <img src={picture(x.image)} alt="" draggable={false} />
          </button>
        ))}
      {children}
    </div>
  );
};
export const Sun = ({ n, children }: { n: ReactNode; children?: ReactNode }) => (
  <div className="sun">
    <b>{n}</b>
    {children && <span>{children}</span>}
  </div>
);

/* ---------- a price through time ---------- */
export type Seen = { at: number; amount: number; image?: string | null; id?: string };
export const Pins = ({
  list,
  currency = 'USD',
  below,
  start,
  height,
}: {
  list: Seen[];
  currency?: string;
  below?: number;
  /** Which one is in focus when it opens. The latest, if nobody says. */
  start?: number;
  height?: number;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const p = phone();
  const H = height ?? (p ? 330 : 400);
  const { w } = useSize(box, 900, H);
  const [own, set] = useState(start !== undefined && start >= 0 ? start : list.length - 1);
  const cur = Math.min(own, list.length - 1);
  if (!list.length) return null;
  const L = p ? 26 : 84,
    R = p ? 30 : 100,
    top = p ? 40 : 96,
    foot = p ? 104 : 118;
  const t0 = list[0].at,
    t1 = Math.max(Date.now(), list.at(-1)!.at + 3_600_000);
  const am = [...list.map((x) => x.amount), ...(below ? [below] : [])];
  let lo = Math.min(...am),
    hi = Math.max(...am);
  if (hi - lo < hi * 0.02) {
    hi += hi * 0.05 || 1;
    lo -= lo * 0.05;
  }
  const X = (t: number) => L + ((t - t0) / (t1 - t0)) * (w - L - R),
    Y = (v: number) => top + ((hi - v) / (hi - lo)) * (H - top - foot);
  const c = list[cur];
  // Cards only where there's room for them. The first, the last and the one in focus come first.
  const cards: number[] = [];
  if (!p && list.some((x) => x.image))
    for (const i of [...new Set([cur, list.length - 1, 0, ...list.map((_, i) => i).reverse()])])
      if (cards.length < 6 && cards.every((k) => Math.abs(X(list[k].at) - X(list[i].at)) > (k === cur || i === cur ? 132 : 104)))
        cards.push(i);
  const days = clamp(Math.round((t1 - t0) / 86_400_000), 2, 60);
  const n = Math.max(days, p ? 34 : 60);
  const label = (t: number) => (t1 - t < 43_200_000 ? 'Today' : date(t));
  const marks = t1 - t0 < 2 * 86_400_000 ? [t0, t1] : [t0, t0 + (t1 - t0) / 2, t1];
  let d = `M${X(t0)} ${Y(list[0].amount)}`;
  for (const x of list.slice(1)) d += `H${X(x.at)}V${Y(x.amount)}`;
  d += `H${X(t1)}`;
  return (
    <div className="pins" ref={box} style={{ height: H }}>
      <svg role="img" aria-label={`Price from ${money(list[0].amount, currency)} to ${money(list.at(-1)!.amount, currency)}`}>
        {Array.from({ length: n + 1 }, (_, i) => {
          const q = L + (i / n) * (w - L - R),
            g = Math.exp(-((q - X(c.at)) ** 2) / (2 * (w * 0.045) ** 2));
          return (
            <path
              key={i}
              d={`M${q} ${H - 34}V${H - 42 - g * 30}`}
              stroke="var(--ink)"
              strokeOpacity={0.18 + g * 0.8}
              strokeWidth={1.2}
              strokeLinecap="round"
            />
          );
        })}
        {marks.map((t, i) => (
          <text key={i} x={X(t)} y={H - 8} textAnchor={i === 0 ? 'start' : i === marks.length - 1 ? 'end' : 'middle'}>
            {label(t)}
          </text>
        ))}
        {!!below && (
          <g>
            <path d={`M${L} ${Y(below)}H${w - R}`} stroke="var(--lagoon)" strokeWidth={1.6} strokeDasharray="1 7" strokeLinecap="round" />
            <text x={L} y={Y(below) - 10}>
              Tell me below {money(below, currency)}
            </text>
          </g>
        )}
        <path d={d} fill="none" stroke="var(--ink)" strokeOpacity={0.6} strokeWidth={1.7} strokeLinejoin="round" />
        <path d={`M${X(c.at)} ${Y(c.amount)}V${H - 34}`} stroke="var(--coral)" strokeWidth={2} />
        {list.map((x, i) => (
          <g key={i} onClick={() => set(i)} style={{ cursor: 'pointer' }}>
            <circle cx={X(x.at)} cy={Y(x.amount)} r={22} fill="transparent" />
            <circle
              cx={X(x.at)}
              cy={Y(x.amount)}
              r={i === cur ? 9 : 6}
              fill={i === cur ? 'var(--coral)' : 'var(--pan)'}
              stroke={i === cur ? 'var(--coral)' : 'var(--ink)'}
              strokeWidth={1.6}
            />
          </g>
        ))}
        {!cards.length && (
          <text
            x={clamp(X(c.at), L + 40, w - R - 20)}
            y={Y(c.amount) - 20}
            textAnchor={X(c.at) > w * 0.7 ? 'end' : X(c.at) < w * 0.2 ? 'start' : 'middle'}
            style={{ fill: 'var(--ink)', fontSize: 22, letterSpacing: '-.04em' }}
          >
            {money(c.amount, currency)}
          </text>
        )}
      </svg>
      {cards.map((i) => {
        const x = list[i];
        const src = x.image ?? list.find((y) => y.image)?.image;
        return (
          <button
            key={i}
            type="button"
            className="pin"
            aria-pressed={i === cur}
            aria-label={`${money(x.amount, currency)}, ${date(x.at)}`}
            style={{ left: X(x.at), top: Y(x.amount) }}
            onClick={() => set(i)}
          >
            {src && i === cur && <img src={picture(src)} alt="" />}
            <b>{money(x.amount, currency)}</b>
            <small>{label(x.at)}</small>
          </button>
        );
      })}
    </div>
  );
};

/* ---------- before and after, under one handle ---------- */
export const Slide = ({ a, b, la, lb, start = 50 }: { a: ReactNode; b: ReactNode; la: string; lb: string; start?: number }) => {
  const [v, set] = useState(start);
  return (
    <div className="cmp">
      <div className="lay">{a}</div>
      <div className="lay" style={{ clipPath: `inset(0 0 0 ${v}%)` }}>
        {b}
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={v}
        onChange={(e) => set(+e.target.value)}
        aria-label="Slide between before and after"
        aria-valuetext={`${100 - v}% after`}
      />
      <i className="grip" style={{ left: `${v}%` }}>
        <span>
          <Icon i={ArrowLeftRight} s={20} />
        </span>
      </i>
      <span className="lab a">{la}</span>
      <span className="lab b">{lb}</span>
    </div>
  );
};

/* ---------- the line from a detail to its place on the page ---------- */
export const Thread = ({ spot, on }: { spot: Spot; on: string }) => {
  const s = useRef<SVGSVGElement>(null);
  const [d, set] = useState('');
  const [end, put] = useState<[number, number] | null>(null);
  useLayoutEffect(() => {
    const e = s.current,
      box = e?.parentElement;
    if (!e || !box) return;
    const f = () => {
      const w = box.querySelector('.window .frame,.window .in'),
        r = box.querySelector('.kv.on');
      if (!w || !r || !spot?.seen || window.innerWidth <= 760) return (set(''), put(null));
      const o = box.getBoundingClientRect(),
        a = w.getBoundingClientRect(),
        b = r.getBoundingClientRect(),
        g = w.closest('.stage')!.getBoundingClientRect();
      const x1 = a.right - o.left + 1,
        y1 = a.top - o.top + spot.y,
        x2 = b.left - o.left - 14,
        y2 = b.top - o.top + b.height / 2;
      if (y1 + o.top > g.bottom - 6 || b.bottom < 60 || b.top > innerHeight) return (set(''), put(null));
      set(`M${x1} ${y1} C${x1 + (x2 - x1) * 0.6} ${y1},${x2 - (x2 - x1) * 0.6} ${y2},${x2} ${y2}`);
      put([x2, y2]);
    };
    f();
    window.addEventListener('scroll', f, { passive: true });
    window.addEventListener('resize', f);
    return () => {
      window.removeEventListener('scroll', f);
      window.removeEventListener('resize', f);
    };
  }, [spot?.y, spot?.seen, on]);
  return (
    <svg className="thread" ref={s} aria-hidden>
      {d && <path d={d} fill="none" stroke="var(--coral)" strokeWidth={2.5} />}
      {end && <circle cx={end[0]} cy={end[1]} r={5.5} fill="var(--coral)" />}
    </svg>
  );
};

/* ---------- how much is left, as a row of ticks ---------- */
export const Gauge = ({ share, label }: { share: number; label: string }) => {
  const box = useRef<HTMLDivElement>(null);
  const { w } = useSize(box, 700, 120);
  const n = clamp(Math.round(w / 11), 28, 90),
    s = clamp(share, 0, 1);
  return (
    <div ref={box} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s * 100)}>
      <svg width={w} height={112} style={{ display: 'block', maxWidth: '100%' }}>
        {Array.from({ length: n + 1 }, (_, i) => {
          const q = i / n,
            g = Math.exp(-((q - s) ** 2) / 0.0032),
            lit = q <= s;
          return (
            <line
              key={i}
              x1={2 + q * (w - 4)}
              x2={2 + q * (w - 4)}
              y1={108}
              y2={108 - 26 - g * 70}
              stroke={Math.abs(q - s) < 0.5 / n ? 'var(--coral)' : lit ? 'var(--ink)' : 'var(--soft)'}
              strokeOpacity={lit ? 0.5 + g * 0.5 : 0.4}
              strokeWidth={Math.abs(q - s) < 0.5 / n ? 3 : 1.6}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
    </div>
  );
};

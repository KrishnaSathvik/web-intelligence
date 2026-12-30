// Two small charts, drawn by hand: a price over time, and credits by day. Grey, with teal only on the one in focus.
import { useState } from 'react';
import { date, money, num } from './lib.ts';

const steps = (max: number, n = 3) => {
  const raw = max / n;
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const s = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= raw) ?? raw;
  return Array.from({ length: Math.ceil(max / s) + 1 }, (_, i) => Math.round(i * s * 100) / 100);
};
/** On a phone a chart is drawn smaller, so its words stay readable. */
const small = () => typeof window !== 'undefined' && window.innerWidth <= 760;
export const PriceLine = ({
  list,
  currency = 'USD',
  until = Date.now(),
  below,
  w = small() ? 360 : 700,
  h = small() ? 210 : 240,
}: {
  list: { at: number; amount: number }[];
  currency?: string;
  until?: number;
  below?: number;
  w?: number;
  h?: number;
}) => {
  const [on, set] = useState<number | null>(null);
  if (!list.length) return null;
  const L = 54,
    R = 16,
    T = 16,
    B = 28;
  const all = [...list.map((p) => p.amount), ...(below ? [below] : [])];
  let lo = Math.min(...all),
    hi = Math.max(...all);
  const pad = Math.max((hi - lo) * 0.25, hi * 0.06, 1);
  lo = Math.max(0, lo - pad);
  hi += pad;
  const t0 = list[0].at,
    t1 = Math.max(until, list.at(-1)!.at + 3_600_000);
  const x = (t: number) => L + ((t - t0) / Math.max(1, t1 - t0)) * (w - L - R),
    y = (a: number) => T + (1 - (a - lo) / (hi - lo)) * (h - T - B);
  const d =
    list.map((p, i) => `${i ? `H${x(p.at).toFixed(1)}V${y(p.amount).toFixed(1)}` : `M${x(p.at)} ${y(p.amount)}`}`).join('') + `H${x(t1)}`;
  const span = hi - lo;
  const s = steps(span, 3)[1] || span;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / s) * s; v <= hi; v += s) ticks.push(v);
  const i = on ?? list.length - 1;
  const p = list[i];
  const days = Math.max(1, (t1 - t0) / 86_400_000);
  const xs =
    days < 2
      ? [t0, t1]
      : Array.from(
          { length: Math.min(small() ? 3 : 5, Math.ceil(days) + 1) },
          (_, k, n = Math.min(small() ? 3 : 5, Math.ceil(days) + 1)) => t0 + ((t1 - t0) * k) / (n - 1),
        );
  const right = x(p.at) > w * 0.72;
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`Price from ${money(list[0].amount, currency)} to ${money(list.at(-1)!.amount, currency)}`}
      onMouseLeave={() => set(null)}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const t = t0 + ((((e.clientX - r.left) / r.width) * w - L) / (w - L - R)) * (t1 - t0);
        let k = 0;
        list.forEach((q, n) => {
          if (q.at <= t) k = n;
        });
        set(k);
      }}
    >
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} />
          <text x={L - 10} y={y(v) + 4} textAnchor="end">
            {money(v, currency)}
          </text>
        </g>
      ))}
      {below && (
        <g>
          <line x1={L} x2={w - R} y1={y(below)} y2={y(below)} strokeDasharray="4 4" style={{ stroke: 'var(--acc)' }} />
          <text x={w - R} y={y(below) - 7} textAnchor="end" style={{ fill: 'var(--acc)' }}>
            Tell me below {money(below, currency)}
          </text>
        </g>
      )}
      <path d={d} fill="none" stroke="var(--bar)" strokeWidth={2} strokeLinejoin="round" />
      {list.map((q, n) => n !== i && <circle key={n} cx={x(q.at)} cy={y(q.amount)} r={3} fill="var(--bar)" />)}
      <circle cx={x(p.at)} cy={y(p.amount)} r={5} fill="var(--acc)" stroke="var(--pan)" strokeWidth={2} />
      <text className="strong" x={x(p.at) + (right ? -8 : 8)} y={y(p.amount) - 12} textAnchor={right ? 'end' : 'start'}>
        {money(p.amount, currency)} on {date(p.at)}
      </text>
      {xs.map((t, k) => (
        <text key={k} x={x(t)} y={h - 6} textAnchor={k === 0 ? 'start' : k === xs.length - 1 ? 'end' : 'middle'}>
          {k === xs.length - 1 ? 'Today' : date(t)}
        </text>
      ))}
    </svg>
  );
};
export const DayBars = ({ days, today, month }: { days: number[]; today: number; month: number }) => {
  const [on, set] = useState<number | null>(null);
  const w = small() ? 330 : 640,
    h = small() ? 190 : 220,
    L = 36,
    B = 26,
    T = 24;
  const max = Math.max(4, ...days);
  const t = steps(max, 3);
  const top = t.at(-1)!;
  const sl = (w - L) / days.length;
  const y = (v: number) => T + (1 - v / top) * (h - T - B);
  const i = on ?? today - 1;
  const x0 = (k: number) => L + k * sl + sl / 2 > w * 0.68;
  // The month starts by the server's clock, which can be hours away from this one's.
  const mid = new Date(month + 10 * 86_400_000);
  const label = (d: number) => date(new Date(mid.getFullYear(), mid.getMonth(), d).getTime());
  // Keep the words above the tallest bar they would cross.
  const near = days.slice(Math.max(0, i - (x0(i) ? 7 : 0)), i + (x0(i) ? 1 : 8));
  const up = Math.max(...near, 0);
  const x = L + i * sl + sl / 2;
  const right = x0(i);
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`Credits used each day. ${num(days[today - 1] ?? 0)} today`}
      onMouseLeave={() => set(null)}
    >
      {t.map((v) => (
        <g key={v}>
          <line className={v ? '' : 'base'} x1={L} x2={w} y1={y(v)} y2={y(v)} />
          <text x={L - 10} y={y(v) + 4} textAnchor="end">
            {num(v)}
          </text>
        </g>
      ))}
      {days.map((v, k) => (
        <g key={k} onMouseEnter={() => set(k)}>
          <rect x={L + k * sl} y={T} width={sl} height={h - T - B} fill="transparent" />
          {v > 0 && (
            <rect
              x={L + k * sl + sl * 0.2}
              y={y(v)}
              width={sl * 0.6}
              height={Math.max(2, h - B - y(v))}
              rx={2.5}
              fill={k === i ? 'var(--acc)' : 'var(--bar)'}
            />
          )}
        </g>
      ))}
      {(small() ? [1, 15, days.length] : [1, 8, 15, 22, days.length])
        .filter((d) => Math.abs(d - today) > (small() ? 5 : 2))
        .map((d) => (
          <text key={d} x={L + (d - 0.5) * sl} y={h - 6} textAnchor={d === days.length ? 'end' : 'middle'}>
            {label(d)}
          </text>
        ))}
      <text
        className="strong"
        x={L + (today - 0.5) * sl}
        y={h - 6}
        textAnchor={today > days.length - 2 ? 'end' : today < 3 ? 'start' : 'middle'}
      >
        Today
      </text>
      {(days[i] > 0 || on !== null) && (
        <text className="strong" x={x + (right ? sl * 0.3 : -sl * 0.3)} y={y(up) - 8} textAnchor={right ? 'end' : 'start'}>
          {num(days[i])} {days[i] === 1 ? 'credit' : 'credits'} {i === today - 1 ? 'today' : `on ${label(i + 1)}`}
        </text>
      )}
    </svg>
  );
};

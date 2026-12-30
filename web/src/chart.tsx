// Credits by day, drawn by hand. Quiet bars, with color only on the one in focus.
import { useState } from 'react';
import { date, num } from './lib.ts';

const steps = (max: number, n = 3) => {
  const raw = max / n;
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const s = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= raw) ?? raw;
  return Array.from({ length: Math.ceil(max / s) + 1 }, (_, i) => Math.round(i * s * 100) / 100);
};
/** On a phone a chart is drawn smaller, so its words stay readable. */
const small = () => typeof window !== 'undefined' && window.innerWidth <= 760;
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
              rx={Math.min(6, sl * 0.3)}
              fill={k === i ? 'var(--coral)' : 'var(--ink)'}
              opacity={k === i ? 1 : 0.32}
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

// Shows the saved copy of a page. It looks like the page, runs nothing, and can mark the spot a detail came from.
import { useEffect, useRef, useState } from 'react';

export type Spot = { y: number; seen: boolean } | null;
export const Frame = ({
  src,
  mark,
  onPick,
  onSpot,
  base = 1080,
  top,
  still,
  title = 'The page',
}: {
  src: string;
  mark?: string | null;
  onPick?: (id: string, text: string) => void;
  /** Says how far down the frame the marked spot sits, so a line can start there. */
  onSpot?: (s: Spot) => void;
  base?: number;
  top?: number;
  /** A picture of the page to look at, not to scroll. */
  still?: boolean;
  title?: string;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const f = useRef<HTMLIFrameElement>(null);
  const [w, size] = useState({ w: 660, h: 700 });
  const [ready, set] = useState(0);
  const [wide, widen] = useState(0);
  const pick = useRef(onPick);
  pick.current = onPick;
  const tell = useRef(onSpot);
  tell.current = onSpot;
  useEffect(() => {
    const e = box.current;
    if (!e || typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(() => size({ w: e.clientWidth, h: e.clientHeight }));
    o.observe(e);
    size({ w: e.clientWidth || 660, h: e.clientHeight || 700 });
    return () => o.disconnect();
  }, []);
  // On a phone the page is laid out the way it would be on that phone. If it refuses to get that narrow, it gets the room it needs.
  const narrow = w.w < 520 && base > 700 && !still;
  const real = narrow ? Math.max(430, Math.min(wide || 430, base)) : base;
  const k = w.w / real;
  useEffect(() => {
    const d = f.current?.contentDocument;
    if (!ready || !narrow || !d?.documentElement) return;
    const n = d.documentElement.scrollWidth;
    if (n > real + 24) widen(n);
  }, [ready, narrow]); // eslint-disable-line
  useEffect(() => {
    const d = f.current?.contentDocument;
    if (!d || !ready) return;
    for (const x of d.querySelectorAll('[data-w-on]')) x.removeAttribute('data-w-on');
    const e = mark ? d.querySelector(`[data-w="${mark.replace(/[^\w-]/g, '')}"]`) : null;
    if (!e) return tell.current?.(null);
    e.setAttribute('data-w-on', '');
    const v = d.defaultView!;
    const r = e.getBoundingClientRect();
    if (r.top < 40 || r.bottom > v.innerHeight - 40)
      v.scrollTo?.({ top: Math.max(0, r.top + v.scrollY - v.innerHeight / 3), behavior: still ? ('instant' as ScrollBehavior) : 'smooth' });
    const where = () => {
      const q = e.getBoundingClientRect();
      const y = q.top + Math.min(q.height, v.innerHeight) / 2;
      tell.current?.({ y: y * k, seen: y > 0 && y < v.innerHeight });
    };
    where();
    v.addEventListener('scroll', where, { passive: true });
    const later = [120, 420, 900].map((t) => setTimeout(where, t));
    return () => {
      v.removeEventListener('scroll', where);
      later.forEach(clearTimeout);
    };
  }, [mark, ready, k, w.h]); // eslint-disable-line
  useEffect(() => {
    const d = f.current?.contentDocument;
    if (!d || !ready || !onPick) return;
    const s = d.createElement('style');
    s.textContent =
      '*{pointer-events:auto!important;cursor:crosshair!important}[data-w-near]{outline:2px dashed #FF6F5E!important;outline-offset:3px}';
    d.head?.append(s);
    const near = (e: Event) => (e.target as Element)?.closest?.('[data-w]');
    const over = (e: Event) => {
      for (const x of d.querySelectorAll('[data-w-near]')) x.removeAttribute('data-w-near');
      near(e)?.setAttribute('data-w-near', '');
    };
    const click = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      const x = near(e);
      if (x)
        pick.current?.(
          x.getAttribute('data-w')!,
          (x.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || (x.tagName === 'IMG' ? 'Picture' : ''),
        );
    };
    d.addEventListener('mouseover', over);
    d.addEventListener('click', click, true);
    return () => {
      s.remove();
      d.removeEventListener('mouseover', over);
      d.removeEventListener('click', click, true);
      for (const x of d.querySelectorAll('[data-w-near]')) x.removeAttribute('data-w-near');
    };
  }, [ready, !!onPick]);
  return (
    <div className={`frame ${onPick ? 'picking' : ''}`} ref={box}>
      <iframe
        ref={f}
        src={src}
        title={title}
        sandbox="allow-same-origin"
        tabIndex={-1}
        loading={still ? 'lazy' : undefined}
        onLoad={() => {
          const d = f.current?.contentDocument;
          // Pages saved before the new look mark things in the old color.
          if (d?.head && !d.getElementById('w-look')) {
            const s = d.createElement('style');
            s.id = 'w-look';
            s.textContent = `[data-w-on]{outline:3px solid #FF6F5E!important;outline-offset:5px!important;border-radius:6px!important;background-color:rgba(255,111,94,.14)!important}${still ? 'html{overflow:hidden!important}' : ''}`;
            d.head.append(s);
          }
          set((n) => n + 1);
          if (top) f.current?.contentWindow?.scrollTo?.({ top, behavior: 'instant' });
        }}
        style={{ width: real, height: w.h / k, transform: `scale(${k})`, pointerEvents: still ? 'none' : undefined }}
      />
    </div>
  );
};

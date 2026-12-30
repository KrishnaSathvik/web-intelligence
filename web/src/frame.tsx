// Shows the saved copy of a page. It looks like the page, runs nothing, and can mark the spot a detail came from.
import { useEffect, useRef, useState } from 'react';

export const Frame = ({
  src,
  mark,
  onPick,
  base = 1080,
  top,
  title = 'The page',
}: {
  src: string;
  mark?: string | null;
  onPick?: (id: string, text: string) => void;
  base?: number;
  top?: number;
  title?: string;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const f = useRef<HTMLIFrameElement>(null);
  const [w, size] = useState({ w: 660, h: 700 });
  const [ready, set] = useState(0);
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    const e = box.current;
    if (!e || typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(() => size({ w: e.clientWidth, h: e.clientHeight }));
    o.observe(e);
    size({ w: e.clientWidth || 660, h: e.clientHeight || 700 });
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    const d = f.current?.contentDocument;
    if (!d || !ready) return;
    for (const x of d.querySelectorAll('[data-w-on]')) x.removeAttribute('data-w-on');
    if (!mark) return;
    const e = d.querySelector(`[data-w="${mark.replace(/[^\w-]/g, '')}"]`);
    if (e) {
      e.setAttribute('data-w-on', '');
      const r = e.getBoundingClientRect();
      const v = d.defaultView!;
      if (r.top < 40 || r.bottom > v.innerHeight - 40)
        v.scrollTo?.({ top: Math.max(0, r.top + v.scrollY - v.innerHeight / 3), behavior: 'smooth' });
    }
  }, [mark, ready]);
  useEffect(() => {
    const d = f.current?.contentDocument;
    if (!d || !ready || !onPick) return;
    const s = d.createElement('style');
    s.textContent =
      '*{pointer-events:auto!important;cursor:crosshair!important}[data-w-near]{outline:2px dashed #0B7A75!important;outline-offset:3px}';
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
  const real = w.w < 520 && base > 700 ? Math.max(700, base * 0.75) : base;
  const k = w.w / real;
  return (
    <div className={`frame ${onPick ? 'picking' : ''}`} ref={box}>
      <iframe
        ref={f}
        src={src}
        title={title}
        sandbox="allow-same-origin"
        tabIndex={-1}
        onLoad={() => {
          set((n) => n + 1);
          if (top) f.current?.contentWindow?.scrollTo?.(0, top);
        }}
        style={{ width: real, height: w.h / k, transform: `scale(${k})` }}
      />
    </div>
  );
};

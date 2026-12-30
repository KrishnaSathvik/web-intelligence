// The facts a page states about itself for machines: JSON-LD and microdata, brought into one shape.
import type { Doc, El } from './dom.ts';
import { absolute, squash, textOf } from './dom.ts';

const typeOf = (o: any): string[] =>
  [o?.['@type']]
    .flat()
    .filter(Boolean)
    .map((t: string) => String(t).replace(/^https?:\/\/schema\.org\//, ''));
export const is = (o: any, ...t: string[]) => typeOf(o).some((x) => t.includes(x));

export const readSchema = (d: Doc, base: string): any[] => {
  const out: any[] = [];
  const add = (o: any, depth = 0) => {
    if (!o || typeof o !== 'object' || depth > 4 || out.length > 300) return;
    if (Array.isArray(o)) return o.forEach((x) => add(x, depth + 1));
    if (o['@graph']) add(o['@graph'], depth + 1);
    if (o['@type']) out.push(o);
    if (o.mainEntity) add(o.mainEntity, depth + 1);
  };
  for (const s of d.querySelectorAll('script[type="application/ld+json"]')) {
    const t = (s.textContent ?? '')
      .trim()
      .replace(/^<!--|-->$/g, '')
      .replace(/^\s*\/\*.*?\*\/|\/\*.*?\*\/\s*$/gs, '');
    try {
      add(JSON.parse(t));
    } catch {
      try {
        add(JSON.parse(t.replace(/[\u0000-\u001f]+/g, ' ').replace(/,\s*([}\]])/g, '$1')));
      } catch {
        /* a site's mistake, not ours */
      }
    }
  }
  const item = (e: El): any => {
    const o: any = { '@type': (e.getAttribute('itemtype') ?? '').split('/').pop(), _micro: true };
    const walk = (n: El) => {
      for (const c of n.children) {
        const p = c.getAttribute('itemprop');
        if (p) {
          const v = c.hasAttribute('itemscope')
            ? item(c)
            : (c.getAttribute('content') ??
              (c.tagName === 'IMG'
                ? absolute(c.getAttribute('src'), base)
                : c.tagName === 'A' || c.tagName === 'LINK'
                  ? absolute(c.getAttribute('href'), base)
                  : c.tagName === 'TIME'
                    ? (c.getAttribute('datetime') ?? textOf(c))
                    : textOf(c)));
          for (const k of p.split(/\s+/)) {
            if (o[k] === undefined) o[k] = v;
            else o[k] = [o[k], v].flat();
            if (typeof v === 'string') (o._els ??= {})[k] ??= c.getAttribute('data-w');
          }
        }
        if (!c.hasAttribute('itemscope')) walk(c);
      }
    };
    walk(e);
    return o;
  };
  for (const e of d.querySelectorAll('[itemscope][itemtype]'))
    if (!e.parentElement?.closest('[itemscope]') || !e.hasAttribute('itemprop')) {
      const o = item(e);
      if (o['@type']) out.push(o);
    }
  return out;
};
export const str = (v: any): string => {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(str).filter(Boolean).join(', ');
  if (typeof v === 'object') return str(v.name ?? v['@value'] ?? v.url ?? v.text ?? '');
  return squash(
    String(v)
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&#39;|&rsquo;/g, '’')
      .replace(/&quot;/g, '"')
      .replace(/&nbsp;/g, ' '),
  );
};
export const first = (v: any) => (Array.isArray(v) ? v[0] : v);

import { parseHTML } from 'linkedom';
import { Stop } from './stop.ts';

export type Doc = Document;
export type El = Element;
/** Reads HTML without running anything in it. */
export const parse = (html: string): Doc => {
  let depth = 0,
    deepest = 0;
  // A page nested thousands of levels deep is an attack on the reader, not a page.
  for (const m of html.matchAll(/<(\/?)(div|span|ul|ol|li|table|section|b|i|font|a|p|td|tr)\b/gi)) {
    depth += m[1] ? -1 : 1;
    if (depth > deepest) deepest = depth;
    if (deepest > 4000) throw new Stop('too_big');
  }
  const h = /<html[\s>]/i.test(html) ? html : `<!doctype html><html><head></head><body>${html}</body></html>`;
  return parseHTML(h).document as unknown as Doc;
};
export const squash = (s: string | null | undefined) => (s ?? '').replace(/[\s\u00a0\u200b]+/g, ' ').trim();
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'svg', 'HEAD', 'IFRAME']);
const BLOCK =
  /^(P|DIV|LI|UL|OL|TR|TD|TH|SECTION|ARTICLE|H[1-6]|BR|DD|DT|DL|TABLE|HEADER|FOOTER|MAIN|NAV|ASIDE|FIGURE|BUTTON|LABEL|OPTION|FORM|BLOCKQUOTE|PRE)$/i;
export const textOf = (n: Node | null | undefined): string => {
  let o = '';
  const go = (x: any) => {
    if (x.nodeType === 3) {
      o += x.data;
      return;
    }
    if (x.nodeType !== 1 && x.nodeType !== 9 && x.nodeType !== 11) return;
    if (
      SKIP.has(x.tagName) ||
      (x.getAttribute?.('hidden') !== null && x.hasAttribute?.('hidden')) ||
      (x.getAttribute?.('aria-hidden') === 'true' && !x.querySelector?.('img'))
    )
      return;
    const b = BLOCK.test(x.tagName ?? '');
    if (b) o += ' ';
    for (const c of x.childNodes) go(c);
    if (b) o += ' ';
  };
  if (n) go(n);
  return squash(o).replace(/\s*¶$/, '');
};
/** The words directly inside an element, not those of its children. */
export const ownText = (e: El) =>
  squash(
    [...e.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n: any) => n.data)
      .join(' '),
  );
export const absolute = (u: string | null | undefined, base: string): string => {
  if (!u) return '';
  try {
    const x = new URL(u.trim(), base);
    return /^https?:$/.test(x.protocol) ? x.href : '';
  } catch {
    return '';
  }
};
export const inside = (e: El, sel: string) => !!e.closest(sel);
/** Numbers every element, so a value can always be pointed at on the saved copy. */
export const number = (d: Doc) => {
  let i = 0;
  for (const e of d.querySelectorAll('body *')) if (!SKIP.has(e.tagName)) e.setAttribute('data-w', (i++).toString(36));
};
export const idOf = (e: El | null | undefined) => e?.getAttribute('data-w') ?? undefined;
export const pickImage = (img: El, base: string): string => {
  const a = (n: string) => img.getAttribute(n);
  let u = a('data-src') || a('data-original') || a('data-lazy-src') || a('data-image') || '';
  const set = a('srcset') || a('data-srcset');
  if (!u && set)
    u =
      set
        .split(/,\s+/)
        .map((s) => s.trim().split(/\s+/))
        .sort((x, y) => parseFloat(y[1] ?? '1') - parseFloat(x[1] ?? '1'))[0]?.[0] ?? '';
  const src = a('src');
  if (!u || (src && !/^data:|placeholder|blank|spacer|1x1/i.test(src) && !set)) u = src || u;
  return absolute(u, base);
};

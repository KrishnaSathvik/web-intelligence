// Reads a site's own stylesheets and works out the design system behind it: colors, type, spacing, shapes and components.
import * as csstree from 'css-tree';
import type { Sheet } from './copy.ts';
import { idOf, textOf, type Doc, type El } from './dom.ts';

export type Color = { hex: string; name: string; role: string; uses: number; variable?: string };
export type TypeStyle = {
  role: string;
  family: string;
  size: number;
  weight: number;
  line: number;
  spacing: string;
  phone?: number;
  sample: string;
};
export type Part = {
  name: string;
  el?: string;
  count: number;
  look: Record<string, string>;
  hover?: Record<string, string>;
  focus?: Record<string, string>;
};
export type Design = {
  colors: Color[];
  gradients: string[];
  fonts: { family: string; stack: string; uses: string; source: string; weights: number[] }[];
  type: TypeStyle[];
  space: number[];
  spaceBase: number;
  radii: { value: number; uses: number }[];
  shadows: string[];
  borders: string[];
  breakpoints: number[];
  containers: number[];
  variables: { name: string; value: string; dark?: string }[];
  parts: Part[];
  motion: { transitions: string[]; animations: string[] };
  dark: boolean;
  contrast: { text: string; on: string; ratio: number; ok: boolean; where: string }[];
  notes: string[];
  sheets: number;
  rules: number;
};
type Rule = {
  sel: string;
  base: string;
  state: string;
  spec: number;
  order: number;
  min: number;
  max: number;
  decl: Record<string, string>;
  dark: boolean;
};

// ---- colors
const NAMED: Record<string, string> = {
  white: '#ffffff',
  black: '#000000',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  navy: '#000080',
  orange: '#ffa500',
  yellow: '#ffff00',
  purple: '#800080',
  teal: '#008080',
  maroon: '#800000',
  whitesmoke: '#f5f5f5',
  gold: '#ffd700',
  tomato: '#ff6347',
  crimson: '#dc143c',
  coral: '#ff7f50',
  lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3',
  darkgray: '#a9a9a9',
  dimgray: '#696969',
  gainsboro: '#dcdcdc',
  ivory: '#fffff0',
  beige: '#f5f5dc',
  indigo: '#4b0082',
  pink: '#ffc0cb',
  salmon: '#fa8072',
  slategray: '#708090',
  steelblue: '#4682b4',
  royalblue: '#4169e1',
  dodgerblue: '#1e90ff',
};
const h2 = (n: number) =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
const hex = (r: number, g: number, b: number) => `#${h2(r)}${h2(g)}${h2(b)}`;
const num = (s: string, of = 1) => (s.endsWith('%') ? (parseFloat(s) / 100) * of : parseFloat(s));
const hsl = (h: number, s: number, l: number) => {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return hex(f(0), f(8), f(4));
};
const oklab = (L: number, a: number, b: number) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const g = (x: number) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - 0.055);
  return hex(
    g(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    g(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  );
};
export const toHex = (v: string): string | null => {
  const s = v.trim().toLowerCase();
  if (NAMED[s]) return NAMED[s];
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    const x = m[1];
    if (x.length === 3 || x.length === 4) return x[3] === '0' ? null : `#${[...x.slice(0, 3)].map((c) => c + c).join('')}`;
    if (x.length === 6 || x.length === 8) return x.slice(6) === '00' ? null : `#${x.slice(0, 6)}`;
    return null;
  }
  m = /^(rgba?|hsla?|oklch|oklab)\(([^()]+)\)$/.exec(s);
  if (!m) return null;
  const p = m[2].split(/[\s,/]+/).filter(Boolean);
  if (p.length < 3 || (p[3] !== undefined && num(p[3]) < 0.35)) return null;
  let o: string;
  if (m[1].startsWith('rgb')) o = hex(num(p[0], 255), num(p[1], 255), num(p[2], 255));
  else if (m[1].startsWith('hsl')) o = hsl(parseFloat(p[0]), num(p[1]), num(p[2]));
  else if (m[1] === 'oklch') {
    const c = num(p[1], 0.4),
      h = (parseFloat(p[2]) * Math.PI) / 180;
    o = oklab(num(p[0]), c * Math.cos(h), c * Math.sin(h));
  } else o = oklab(num(p[0]), num(p[1], 0.4), num(p[2], 0.4));
  return /nan/i.test(o) ? null : o;
};
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((x) => {
    const v = x / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const x = lum(a),
    y = lum(b);
  return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100;
};
const sat = (h: string) => {
  const c = rgb(h);
  const mx = Math.max(...c),
    mn = Math.min(...c);
  return mx ? ((mx - mn) / mx) * (mx > 40 ? 1 : 0.4) : 0;
};
const far = (a: string, b: string) => {
  const x = rgb(a),
    y = rgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
/** Everyday names, so nobody has to read a code to know which color is meant. */
export const colorName = (h: string): string => {
  const [r, g, b] = rgb(h).map((x) => x / 255);
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    l = (mx + mn) / 2,
    d = mx - mn;
  if (l > 0.985) return 'White';
  if (l < 0.06) return 'Black';
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d < 0.05 || s < 0.09)
    return l > 0.9 ? 'Off-white' : l > 0.7 ? 'Light gray' : l > 0.4 ? 'Gray' : l > 0.18 ? 'Dark gray' : 'Near black';
  const hue = (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  const n =
    hue < 14 || hue >= 345
      ? l > 0.72
        ? 'pink'
        : 'red'
      : hue < 40
        ? l < 0.4
          ? 'brown'
          : l > 0.82
            ? 'cream'
            : s < 0.45
              ? 'tan'
              : 'orange'
        : hue < 66
          ? l > 0.86
            ? 'cream'
            : l < 0.38
              ? 'olive'
              : 'yellow'
          : hue < 160
            ? 'green'
            : hue < 195
              ? 'teal'
              : hue < 255
                ? 'blue'
                : hue < 290
                  ? 'purple'
                  : 'pink';
  const w = l > 0.86 ? 'Pale ' : l > 0.68 ? 'Light ' : l < 0.24 ? 'Very dark ' : l < 0.36 ? 'Dark ' : '';
  const o = w + n;
  return o[0].toUpperCase() + o.slice(1);
};

// ---- stylesheets into rules
const MEDIA = (q: string): { min: number; max: number; dark: boolean; skip: boolean } => {
  const px = (v: string, u: string) => Math.round(parseFloat(v) * (u === 'px' ? 1 : 16));
  let min = 0,
    max = Infinity;
  for (const m of q.matchAll(/min-width\s*:\s*([\d.]+)(px|em|rem)/g)) min = Math.max(min, px(m[1], m[2]));
  for (const m of q.matchAll(/max-width\s*:\s*([\d.]+)(px|em|rem)/g)) max = Math.min(max, px(m[1], m[2]));
  for (const m of q.matchAll(/width\s*(>=|<=|>|<)\s*([\d.]+)(px|em|rem)/g)) {
    const v = px(m[2], m[3]);
    if (m[1][0] === '>') min = Math.max(min, v);
    else max = Math.min(max, v);
  }
  return { min, max, dark: /prefers-color-scheme\s*:\s*dark/.test(q), skip: /print|speech/.test(q) && !/screen/.test(q) };
};
const specOf = (s: string) =>
  (s.match(/#[\w-]+/g)?.length ?? 0) * 10000 +
  (s.match(/\.[\w\\-]+|\[[^\]]+\]|:(?!:|where|is|not)[\w-]+/g)?.length ?? 0) * 100 +
  (s.match(/(^|[\s>+~(,])[a-z][\w-]*/gi)?.length ?? 0);
const split4 = (v: string) => {
  const p = v.trim().split(/\s+(?![^(]*\))/);
  return [p[0], p[1] ?? p[0], p[2] ?? p[0], p[3] ?? p[1] ?? p[0]];
};
const rulesOf = (sheets: Sheet[]) => {
  const rules: Rule[] = [];
  const faces: { family: string; src: string; weight: string }[] = [];
  const frames: string[] = [];
  let order = 0;
  const widths = new Map<number, number>();
  for (const s of sheets) {
    let ast: any;
    try {
      ast = csstree.parse(s.css.slice(0, 1_800_000), { parseCustomProperty: false, parseValue: false, onParseError: () => {} });
    } catch {
      continue;
    }
    const walk = (list: any, m: { min: number; max: number; dark: boolean }, parent = '') =>
      list?.forEach((n: any) => {
        if (order > 30_000) return;
        if (n.type === 'Atrule') {
          const q = n.prelude ? csstree.generate(n.prelude) : '';
          if (n.name === 'media') {
            const x = MEDIA(q);
            if (x.skip) return;
            if (x.min) widths.set(x.min, (widths.get(x.min) ?? 0) + 1);
            if (x.max < Infinity) {
              const w = x.max % 2 ? x.max + 1 : x.max;
              widths.set(w, (widths.get(w) ?? 0) + 1);
            }
            walk(n.block?.children, { min: Math.max(m.min, x.min), max: Math.min(m.max, x.max), dark: m.dark || x.dark }, parent);
          } else if (/^(layer|supports|container|scope)$/.test(n.name)) walk(n.block?.children, m, parent);
          else if (n.name === 'font-face') {
            const d: any = {};
            n.block?.children.forEach((x: any) => {
              if (x.type === 'Declaration') d[x.property] = csstree.generate(x.value);
            });
            if (d['font-family'])
              faces.push({
                family: d['font-family'].replace(/["']/g, ''),
                src: /url\("?([^)"]+)/.exec(d.src ?? '')?.[1] ?? '',
                weight: d['font-weight'] ?? '400',
              });
          } else if (/keyframes$/.test(n.name)) frames.push(q);
          return;
        }
        if (n.type !== 'Rule' || !n.block) return;
        const decl: Record<string, string> = {};
        n.block.children.forEach((x: any) => {
          if (x.type === 'Declaration') {
            const v = csstree.generate(x.value).trim();
            const p = x.property.startsWith('--') ? x.property : x.property.toLowerCase();
            if (!(x.important === false && decl[`!${p}`])) decl[p] = v;
          }
        });
        const sels = csstree.generate(n.prelude);
        if (Object.keys(decl).length)
          for (const raw of sels.split(/,(?![^(]*\))/)) {
            const sel = parent ? raw.replace(/&/g, parent) : raw;
            const state = /:(hover|focus-visible|focus|active|disabled)/.exec(sel)?.[1] ?? '';
            const base =
              sel
                .replace(
                  /::?(hover|focus-visible|focus-within|focus|active|disabled|before|after|placeholder|visited|link|enabled|checked|-webkit-[\w-]+|-moz-[\w-]+)/g,
                  '',
                )
                .trim() || '*';
            if (/::(before|after|placeholder|selection|marker|-webkit|-moz)/.test(sel)) continue;
            const dark = m.dark || /(\.dark\b|\[data-(theme|mode|color-scheme)=["']?dark|\.theme-dark)/.test(sel);
            rules.push({ sel, base, state, spec: specOf(sel), order: order++, min: m.min, max: m.max, decl, dark });
          }
        n.block.children.forEach((x: any) => {
          if (x.type === 'Rule' || x.type === 'Atrule') walk({ forEach: (f: any) => f(x) }, m, sels);
        });
      });
    walk(ast.children, { min: 0, max: Infinity, dark: false });
  }
  return { rules, faces, frames, widths };
};
const INHERIT = /^(color|font-family|font-size|font-weight|line-height|letter-spacing|text-transform)$/;
const expand = (d: Record<string, string>): Record<string, string> => {
  const o: Record<string, string> = {};
  for (const [k, v] of Object.entries(d)) {
    if (k === 'font') {
      const m =
        /^(?:(italic|normal|oblique)\s+)?(?:(\d{3}|bold|normal|medium)\s+)?([\d.]+(?:px|rem|em|%|pt)|var\([^)]+\)|clamp\([^)]+\))(?:\s*\/\s*([\d.]+(?:px|em|rem|%)?|var\([^)]+\)))?\s+(.+)$/.exec(
          v,
        );
      if (m) {
        o['font-weight'] = m[2] ?? '400';
        o['font-size'] = m[3];
        if (m[4]) o['line-height'] = m[4];
        o['font-family'] = m[5];
      }
    } else if (k === 'background') {
      o.background = v;
    } else if (k === 'background-color') o.background = v;
    else if (k === 'padding' || k === 'margin') {
      const p = split4(v);
      ['top', 'right', 'bottom', 'left'].forEach((s, i) => {
        o[`${k}-${s}`] = p[i];
      });
    } else if (k === 'padding-inline') {
      const p = split4(v);
      o['padding-left'] = p[0];
      o['padding-right'] = p[1];
    } else if (k === 'padding-block') {
      const p = split4(v);
      o['padding-top'] = p[0];
      o['padding-bottom'] = p[1];
    } else o[k] = v;
  }
  return o;
};

export const readDesign = (d: Doc, sheets: Sheet[]): Design => {
  const { rules, faces, frames, widths } = rulesOf(sheets);
  const notes: string[] = [];
  const root: Record<string, string> = {},
    dark: Record<string, string> = {};
  for (const r of rules)
    if (/^(:root|html|body|:host|\*|:where\(:root\))/.test(r.sel) || r.dark)
      for (const [k, v] of Object.entries(r.decl))
        if (k.startsWith('--')) {
          if (r.dark) dark[k] = v;
          else if (!(k in root) || r.min === 0) root[k] = v;
        }
  const res = (v: string, deep = 0): string =>
    deep > 8 ? v : v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g, (_m, n, f) => res(root[n] ?? f ?? '', deep + 1));
  const px = (v: string | undefined, base = 16): number | null => {
    if (!v) return null;
    const s = res(v).trim();
    const c = /^clamp\((.+)\)$/.exec(s);
    if (c) {
      const p = c[1].split(/,(?![^(]*\))/);
      return px(p[2], base);
    }
    const k = /^calc\(\s*([\d.]+)(rem|px)\s*([*/])\s*([\d.]+)\s*\)$/.exec(s);
    if (k) {
      const a = parseFloat(k[1]) * (k[2] === 'rem' ? 16 : 1);
      return k[3] === '*' ? a * +k[4] : a / +k[4];
    }
    const m = /^(-?[\d.]+)(px|rem|em|pt|%)?$/.exec(s);
    if (!m) return null;
    const n = parseFloat(m[1]);
    return (
      Math.round(
        (m[2] === 'rem' ? n * 16 : m[2] === 'em' ? n * base : m[2] === '%' ? (n / 100) * base : m[2] === 'pt' ? n * 1.333 : n) * 100,
      ) / 100
    );
  };
  const flat = rules.filter((r) => !r.dark);
  const body = d.body;
  const els = [...d.querySelectorAll('body,body *')].slice(0, 6000);
  const known = new Map<string, number>();
  const count = (sel: string): number => {
    let n = known.get(sel);
    if (n === undefined) {
      try {
        n = sel === '*' || sel.length > 300 ? 0 : /^(:root|html|body)$/.test(sel) ? 1 : d.querySelectorAll(sel).length;
      } catch {
        n = 0;
      }
      known.set(sel, n);
    }
    return n;
  };
  const hits = flat.filter((r) => !r.state && count(r.base) > 0);
  const cost = hits.length;
  const chain = (e: El) => {
    const o: El[] = [];
    for (let x: El | null = e; x; x = x.parentElement) o.unshift(x);
    return o;
  };
  const memo = new Map<string, Record<string, string>>();
  let tag = 0;
  const ids = new WeakMap<object, number>();
  const own = (e: El, w: number): Record<string, string> => {
    let i = ids.get(e);
    if (!i) {
      i = ++tag;
      ids.set(e, i);
    }
    const key = `${i}|${w}`;
    const c = memo.get(key);
    if (c) return c;
    const m = hits
      .filter(
        (r) =>
          w >= r.min &&
          w <= r.max &&
          (() => {
            try {
              return r.base === '*' || e.matches(r.base);
            } catch {
              return false;
            }
          })(),
      )
      .sort((a, b) => a.spec - b.spec || a.order - b.order);
    const o: Record<string, string> = {};
    for (const r of m) Object.assign(o, expand(r.decl));
    const st = e.getAttribute('style');
    if (st)
      for (const p of st.split(';')) {
        const q = p.indexOf(':');
        if (q > 0)
          Object.assign(
            o,
            expand({
              [p.slice(0, q).trim().toLowerCase()]: p
                .slice(q + 1)
                .replace(/!important/, '')
                .trim(),
            }),
          );
      }
    memo.set(key, o);
    return o;
  };
  const UA: Record<string, [number, number]> = {
    H1: [32, 700],
    H2: [24, 700],
    H3: [18.72, 700],
    H4: [16, 700],
    B: [0, 700],
    STRONG: [0, 700],
    TH: [0, 700],
    BUTTON: [13.33, 400],
    INPUT: [13.33, 400],
  };
  const style = (e: El, w = 1280) => {
    let size = 16;
    let inh: Record<string, string> = { color: '#000000', 'font-family': 'Times', 'font-weight': '400', 'line-height': 'normal' };
    let last: Record<string, string> = {};
    for (const x of chain(e)) {
      const u = UA[x.tagName];
      if (u) {
        if (u[0]) size = /^H/.test(x.tagName) ? (u[0] / 16) * size : u[0];
        inh = { ...inh, 'font-weight': String(u[1]) };
      }
      const o = own(x, w);
      const s = px(o['font-size'], size);
      if (s) size = s;
      inh = {
        ...inh,
        ...Object.fromEntries(Object.entries(o).filter(([k, v]) => INHERIT.test(k) && k !== 'font-size' && !/^inherit|unset$/.test(v))),
      };
      last = o;
    }
    return { ...last, ...inh, _size: size } as Record<string, any>;
  };
  const col = (v: string | undefined): string | null => {
    if (!v) return null;
    const s = res(v);
    const direct = toHex(s);
    if (direct) return direct;
    const m = /(#[0-9a-f]{3,8}|(?:rgba?|hsla?|oklch|oklab)\([^()]+\))/i.exec(s);
    return m && !/gradient|url/.test(s) ? toHex(m[1]) : (s.split(/\s+/).map(toHex).find(Boolean) ?? null);
  };

  // colors, weighted by how much of the page uses them
  const tally = new Map<string, { bg: number; text: number; line: number; n: number; area: number }>();
  const bump = (h: string | null, k: 'bg' | 'text' | 'line', n: number) => {
    if (!h) return;
    const t = tally.get(h) ?? { bg: 0, text: 0, line: 0, n: 0, area: 0 };
    t[k] += n;
    t.n += n;
    tally.set(h, t);
  };
  const grads = new Map<string, number>();
  for (const r of flat) {
    const n = r.state ? 0.4 : Math.min(count(r.base), 60);
    if (!n) continue;
    const x = expand(r.decl);
    const b = x.background ?? x['background-image'];
    if (b && /gradient/.test(res(b))) {
      const g = res(b).match(/(linear|radial|conic)-gradient\((?:[^()]|\([^()]*\))*\)/)?.[0];
      if (g) grads.set(g, (grads.get(g) ?? 0) + n);
    } else bump(col(x.background), 'bg', n);
    bump(col(x.color), 'text', n);
    for (const k of ['border', 'border-color', 'border-top', 'border-bottom', 'border-left', 'border-right', 'outline-color'])
      if (x[k] && !/^(0|none)/.test(res(x[k]))) bump(col(x[k]), 'line', n * 0.7);
    bump(col(x.fill), 'text', n * 0.3);
  }
  for (const v of Object.values(root)) {
    const h = toHex(res(v));
    if (h && !tally.has(h)) bump(h, 'bg', 0.3);
  }
  const bodyStyle = body ? style(body) : {};
  const page = col(bodyStyle.background) ?? col(own(d.documentElement, 1280).background) ?? '#ffffff';
  const ink = col(bodyStyle.color) ?? '#000000';
  const varOf = (h: string) => Object.entries(root).find(([, v]) => toHex(res(v)) === h)?.[0];
  const seen = [...tally].sort((a, b) => b[1].n - a[1].n);
  const keep: [string, (typeof seen)[0][1]][] = [];
  for (const [h, t] of seen) {
    const near = keep.find(([k]) => far(k, h) < 9);
    if (near) {
      near[1].n += t.n;
      near[1].bg += t.bg;
      near[1].text += t.text;
      near[1].line += t.line;
    } else keep.push([h, { ...t }]);
  }
  const btns = [...d.querySelectorAll('button,a[class*=btn],a[class*=button],[role=button],input[type=submit]')]
    .slice(0, 40)
    .map((b) => col(style(b).background))
    .filter((x): x is string => !!x && x !== page);
  const main = [...btns.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1 + sat(x)), new Map<string, number>())].sort(
    (a, b) => b[1] - a[1],
  )[0]?.[0];
  const vivid = keep
    .filter(([h]) => sat(h) > 0.28 && h !== main && far(h, page) > 40)
    .sort((a, b) => b[1].n * (0.4 + sat(b[0])) - a[1].n * (0.4 + sat(a[0])));
  const roles = new Map<string, string>();
  roles.set(page, 'Background');
  if (!roles.has(ink)) roles.set(ink, 'Text');
  if (main && !roles.has(main)) roles.set(main, 'Main buttons');
  if (vivid[0] && !roles.has(vivid[0][0])) roles.set(vivid[0][0], main && sat(main) > 0.25 ? 'Second accent' : 'Accent');
  const greys = keep.filter(([h]) => !roles.has(h));
  const mute = greys.filter(([h, t]) => t.text > t.bg && contrast(h, page) > 2.4)[0];
  if (mute) roles.set(mute[0], 'Quiet text');
  const line = greys.filter(([h, t]) => t.line >= t.text && t.line > t.bg * 0.6 && !roles.has(h))[0];
  if (line) roles.set(line[0], 'Lines');
  const surf = greys.filter(([h, t]) => t.bg > t.text && !roles.has(h))[0];
  if (surf) roles.set(surf[0], 'Panels');
  for (const [h] of keep)
    if (!roles.has(h)) {
      const v = varOf(h) ?? '';
      if (/danger|error|destruct|red/.test(v)) roles.set(h, 'Errors');
      else if (/success|positive|green/.test(v)) roles.set(h, 'Success');
      else if (/warn|caution|yellow|amber/.test(v)) roles.set(h, 'Warnings');
    }
  if (!keep.some(([h]) => h === page)) keep.unshift([page, { bg: 1, text: 0, line: 0, n: 1, area: 0 }]);
  if (!keep.some(([h]) => h === ink)) keep.push([ink, { bg: 0, text: 1, line: 0, n: 1, area: 0 }]);
  const ord = ['Background', 'Text', 'Main buttons', 'Accent', 'Second accent', 'Quiet text', 'Panels', 'Lines'];
  const colors: Color[] = keep
    .map(([h, t]) => ({ hex: h, name: colorName(h), role: roles.get(h) ?? '', uses: Math.round(t.n), variable: varOf(h) }))
    .sort((a, b) => (ord.indexOf(a.role) + 1 || 50) - (ord.indexOf(b.role) + 1 || 50) || b.uses - a.uses)
    .slice(0, 18);

  // type
  const visible = (sel: string) =>
    sel.startsWith('main p')
      ? [...d.querySelectorAll(sel)]
          .filter((e) => !e.closest('nav,footer,[hidden]'))
          .slice(0, 60)
          .sort((a, b) => textOf(b).length - textOf(a).length)[0]
      : ([...d.querySelectorAll(sel)].find((e) => textOf(e).length > 1 && !e.closest('nav,footer,[hidden]')) ??
        [...d.querySelectorAll(sel)].find((e) => textOf(e)));
  const T: [string, string][] = [
    ['Page title', 'h1'],
    ['Section title', 'h2'],
    ['Small title', 'h3'],
    ['Reading text', 'main p,article p,p'],
    ['Button', 'button,a[class*=btn],a[class*=button],input[type=submit]'],
    ['Small text', 'small,figcaption,time,[class*=caption],[class*=muted],[class*=meta],footer p,footer a'],
  ];
  const type: TypeStyle[] = [];
  const fam = (v: string) => res(v ?? '').replace(/["']/g, '');
  for (const [role, sel] of T) {
    const e = visible(sel);
    if (!e) continue;
    const s = style(e),
      p = style(e, 390);
    const lh = res(s['line-height'] ?? 'normal');
    const size = Math.round(s._size * 10) / 10;
    const line = /^[\d.]+$/.test(lh) ? parseFloat(lh) : px(lh, size) ? Math.round((px(lh, size)! / size) * 100) / 100 : 1.2;
    const w = res(s['font-weight']);
    type.push({
      role,
      family: fam(s['font-family']).split(',')[0].trim(),
      size,
      weight: w === 'bold' ? 700 : w === 'normal' ? 400 : parseInt(w, 10) || 400,
      line,
      spacing: res(s['letter-spacing'] ?? 'normal'),
      phone: Math.round(p._size * 10) / 10 !== size ? Math.round(p._size * 10) / 10 : undefined,
      sample: textOf(e).slice(0, 80),
    });
  }
  const fm = new Map<string, { stack: string; uses: Set<string>; weights: Set<number>; n: number }>();
  for (const t of type) {
    const s = fm.get(t.family) ?? { stack: '', uses: new Set(), weights: new Set(), n: 0 };
    s.uses.add(t.role);
    s.weights.add(t.weight);
    s.n++;
    fm.set(t.family, s);
  }
  for (const r of hits) {
    const v = expand(r.decl)['font-family'];
    if (!v || /inherit/.test(v)) continue;
    const f = fam(v),
      k = f.split(',')[0].trim();
    if (!k || /icon|awesome|glyph|symbol/i.test(k)) continue;
    const s = fm.get(k) ?? { stack: f, uses: new Set(), weights: new Set(), n: 0 };
    s.stack ||= f;
    s.n += 0.1;
    if (/pre|code|kbd|samp/.test(r.base)) s.uses.add('Code');
    fm.set(k, s);
  }
  const links = [...d.querySelectorAll('link[href]')].map((l) => l.getAttribute('href') ?? '').join(' ');
  const fonts = [...fm]
    .filter(([k]) => k && !/^(times|inherit|initial)$/i.test(k))
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 5)
    .map(([family, s]) => {
      const f = faces.find((x) => x.family.toLowerCase() === family.toLowerCase());
      return {
        family,
        stack: s.stack || family,
        uses: [...s.uses].join(', ') || 'Here and there',
        source: f
          ? 'Loaded from the site itself'
          : new RegExp(family.replace(/\s/g, '\\+?'), 'i').test(links)
            ? 'Loaded from a font service'
            : /^(system-ui|-apple-system|arial|helvetica|georgia|verdana|segoe ui|roboto|menlo|sans-serif|serif|monospace|ui-)/i.test(
                  family,
                )
              ? 'Already on most computers'
              : 'Named, but we didn’t see it load',
        weights: [...s.weights].sort(),
      };
    });

  // spacing, shapes, depth, sizes
  const sp = new Map<number, number>(),
    rad = new Map<number, number>(),
    sh = new Map<string, number>(),
    bd = new Map<string, number>(),
    con = new Map<number, number>(),
    tr = new Map<string, number>();
  for (const r of flat) {
    const n = Math.min(count(r.base), 30);
    if (!n) continue;
    const x = expand(r.decl);
    for (const [k, v] of Object.entries(x)) {
      if (/^(padding|margin)-|^(gap|row-gap|column-gap)$/.test(k))
        for (const q of k.includes('gap') ? res(v).split(/\s+/) : [v]) {
          const p = px(q);
          if (p && p > 0 && p <= 160) sp.set(Math.round(p), (sp.get(Math.round(p)) ?? 0) + n);
        }
      else if (/^border(-\w+-\w+)?-radius$/.test(k)) {
        const p = px(res(v).split(/\s+/)[0]);
        if (p !== null && p > 0) rad.set(Math.min(Math.round(p), 9999), (rad.get(Math.min(Math.round(p), 9999)) ?? 0) + n);
      } else if (k === 'box-shadow') {
        const s = res(v);
        if (!/^none|^0 0 0? ?0?$|inset 0 0 0 0/.test(s)) sh.set(s, (sh.get(s) ?? 0) + n);
      } else if (/^border(-(top|bottom|left|right))?$/.test(k)) {
        const s = res(v);
        if (/^\d*\.?\d+px\s+solid/.test(s))
          bd.set(s.split(/\s+/).slice(0, 2).join(' '), (bd.get(s.split(/\s+/).slice(0, 2).join(' ')) ?? 0) + n);
      } else if (k === 'max-width') {
        const p = px(v);
        if (p && p >= 480 && p <= 2000) con.set(Math.round(p), (con.get(Math.round(p)) ?? 0) + n);
      } else if (k === 'transition' && !/none/.test(v)) tr.set(res(v), (tr.get(res(v)) ?? 0) + n);
    }
  }
  const top = <K>(m: Map<K, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
  const space = top(sp, 12)
    .map(([v]) => v)
    .sort((a, b) => a - b);
  const fit = (b: number) => {
    let a = 0,
      t = 0;
    for (const [v, n] of sp) {
      t += n;
      if (v % b === 0) a += n;
    }
    return t ? a / t : 0;
  };
  const spaceBase = fit(8) > 0.7 ? 8 : fit(4) > 0.6 ? 4 : fit(5) > 0.6 ? 5 : 0;

  // components, as they really look
  const SHOW = ['background', 'color', 'padding', 'border', 'border-radius', 'font-size', 'font-weight', 'box-shadow', 'height'];
  const look = (e: El) => {
    const s = style(e);
    const o: Record<string, string> = {};
    const bg = col(s.background);
    if (bg) o.background = bg;
    o.color = col(s.color) ?? '';
    const pd = ['top', 'right', 'bottom', 'left'].map((k) => px(s[`padding-${k}`]) ?? 0);
    if (pd.some(Boolean))
      o.padding =
        pd[0] === pd[2] && pd[1] === pd[3] ? (pd[0] === pd[1] ? `${pd[0]}px` : `${pd[0]}px ${pd[1]}px`) : pd.map((x) => `${x}px`).join(' ');
    const b = res(s.border ?? s['border-bottom'] ?? '');
    if (b && !/^(0|none)/.test(b)) o.border = b;
    const r = px(res(s['border-radius'] ?? '').split(/\s+/)[0]);
    if (r) o['border-radius'] = r >= 999 ? 'Fully round' : `${r}px`;
    o['font-size'] = `${Math.round(s._size * 10) / 10}px`;
    o['font-weight'] = res(s['font-weight']);
    if (s['box-shadow'] && !/^none/.test(res(s['box-shadow']))) o['box-shadow'] = res(s['box-shadow']);
    const h = px(s.height);
    if (h) o.height = `${h}px`;
    return Object.fromEntries(SHOW.filter((k) => o[k]).map((k) => [k, o[k]]));
  };
  const states = (e: El, st: RegExp) => {
    const o: Record<string, string> = {};
    for (const r of flat)
      if (r.state && st.test(r.state)) {
        try {
          if (e.matches(r.base)) Object.assign(o, expand(r.decl));
        } catch {
          /* unusual selector */
        }
      }
    const v = Object.fromEntries(
      Object.entries(o)
        .filter(([k]) => /^(background|color|border|border-color|box-shadow|opacity|transform|outline|text-decoration)$/.test(k))
        .map(([k, x]) => [k, col(x) && /background|color/.test(k) ? col(x)! : res(x)]),
    );
    return Object.keys(v).length ? v : undefined;
  };
  const P: [string, string][] = [
    ['Main button', 'button,a[class*=btn],a[class*=button],input[type=submit]'],
    ['Second button', ''],
    ['Card', '[class*=card],[class*=tile],article[class]'],
    ['Text field', 'input[type=text],input[type=email],input[type=search],input:not([type]),textarea'],
    ['Top bar', 'header'],
    ['Menu', 'nav'],
    ['Table', 'table'],
    ['Label', '[class*=badge],[class*=tag]:not(body),[class*=chip],[class*=pill],[class*=label]:not(label)'],
    ['Pop-up', 'dialog,[role=dialog],[class*=modal]'],
    ['Form', 'form'],
    ['Footer', 'footer'],
  ];
  const parts: Part[] = [];
  const buttons = [...d.querySelectorAll(P[0][1])].filter((b) => textOf(b) || b.getAttribute('value')).slice(0, 60);
  const keyOf = (e: El) => JSON.stringify([look(e).background, look(e).border, look(e)['border-radius']]);
  const groups = new Map<string, El[]>();
  for (const b of buttons) {
    const k = keyOf(b);
    groups.set(k, [...(groups.get(k) ?? []), b]);
  }
  const bg = [...groups.values()].sort(
    (a, b) => (col(style(b[0]).background) === main ? 100 : b.length) - (col(style(a[0]).background) === main ? 100 : a.length),
  );
  for (const [name, sel] of P) {
    const list =
      name === 'Main button' ? (bg[0] ?? []) : name === 'Second button' ? (bg[1] ?? []) : sel ? [...d.querySelectorAll(sel)] : [];
    const e = list[0];
    if (!e) continue;
    const l = look(e);
    if (Object.keys(l).length < 3 && !/bar|Menu|Footer|Form/.test(name)) continue;
    parts.push({ name, el: idOf(e), count: list.length, look: l, hover: states(e, /hover/), focus: states(e, /focus/) });
  }
  const pairs = new Map<string, { text: string; on: string; where: string }>();
  const bgOf = (e: El): string => {
    for (let x: El | null = e; x; x = x.parentElement) {
      const b = own(x, 1280).background;
      if (b) {
        if (/gradient|url/.test(res(b))) return '';
        const c = col(b);
        if (c) return c;
      }
    }
    return page;
  };
  for (const e of els.filter((x) => [...x.childNodes].some((n: any) => n.nodeType === 3 && n.data.trim().length > 1)).slice(0, 260)) {
    const t = col(style(e).color),
      on = bgOf(e);
    if (t && on && !pairs.has(t + on)) pairs.set(t + on, { text: t, on, where: textOf(e).slice(0, 60) });
  }
  const cs = [...pairs.values()]
    .map((p) => ({ ...p, ratio: contrast(p.text, p.on), ok: contrast(p.text, p.on) >= 4.5 }))
    .sort((a, b) => a.ratio - b.ratio);
  const lows = cs.filter((c) => !c.ok && c.ratio > 1.05);
  if (lows.length)
    notes.push(
      `${lows.length === 1 ? 'One text color is' : `${lows.length} text colors are`} hard to read on ${lows.length === 1 ? 'its' : 'their'} background.`,
    );
  const twins = seen.filter(([h], i) => seen.slice(0, i).some(([k]) => k !== h && far(k, h) > 0 && far(k, h) < 9)).length;
  if (twins > 2) notes.push(`${twins} colors are almost the same as another one. They could be merged.`);
  const sizes = new Set(hits.map((r) => px(expand(r.decl)['font-size'])).filter(Boolean)).size;
  if (sizes > 12) notes.push(`The site uses ${sizes} different text sizes. Most sites need fewer than 10.`);
  if (!sheets.length) notes.push('We couldn’t open this site’s stylesheets, so this is only what’s written on the page.');
  void cost;
  return {
    colors,
    gradients: top(grads, 6).map(([g]) => g),
    fonts,
    type,
    space,
    spaceBase,
    radii: top(rad, 6)
      .map(([value, uses]) => ({ value, uses }))
      .sort((a, b) => a.value - b.value),
    shadows: top(sh, 5).map(([s]) => s),
    borders: top(bd, 4).map(([s]) => s),
    breakpoints: [...widths]
      .filter(([w, n]) => w >= 320 && w <= 2000 && n > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([w]) => w)
      .sort((a, b) => a - b),
    containers: top(con, 4)
      .map(([w]) => w)
      .sort((a, b) => a - b),
    variables: Object.entries(root)
      .slice(0, 400)
      .map(([name, value]) => ({ name, value: res(value) || value, dark: dark[name] ? res(dark[name]) : undefined })),
    parts,
    motion: { transitions: top(tr, 5).map(([t]) => t), animations: [...new Set(frames)].slice(0, 12) },
    dark: Object.keys(dark).length > 0 || rules.some((r) => r.dark),
    contrast: cs.slice(0, 24),
    notes,
    sheets: sheets.length,
    rules: rules.length,
  };
};

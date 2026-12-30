// Reads documents: PDF, Word, PowerPoint, Excel, CSV, text, web pages and pictures (with text recognition).
import { unzipSync, strFromU8 } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
import mammoth from 'mammoth';
import Papa from 'papaparse';
import readXlsx from 'read-excel-file/node';
import { createRequire } from 'node:module';
import path from 'node:path';
import { extractImages, extractTextItems, getDocumentProxy, getMeta, renderPageAsImage } from 'unpdf';
import { LIMITS } from '../config.ts';
import { Stop } from './stop.ts';
import { parse, squash, textOf } from './dom.ts';
import type { PageData, Table } from './types.ts';
import { parseDate, parsePrice, plural } from './values.ts';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const FILE_TYPES: Record<string, string> = {
  'application/pdf': 'PDF',
  [DOCX]: 'Word',
  [PPTX]: 'PowerPoint',
  [XLSX]: 'Excel',
  'text/csv': 'CSV',
  'image/png': 'Picture',
  'image/jpeg': 'Picture',
  'image/webp': 'Picture',
  'image/bmp': 'Picture',
  'image/gif': 'Picture',
  'text/markdown': 'Text',
};
const BY_EXT: Record<string, string> = {
  pdf: 'PDF',
  docx: 'Word',
  pptx: 'PowerPoint',
  xlsx: 'Excel',
  csv: 'CSV',
  tsv: 'CSV',
  txt: 'Text',
  md: 'Text',
  markdown: 'Text',
  html: 'Web page',
  htm: 'Web page',
  png: 'Picture',
  jpg: 'Picture',
  jpeg: 'Picture',
  webp: 'Picture',
  bmp: 'Picture',
  gif: 'Picture',
};
export const formatOf = (b: Buffer, name: string, type = ''): string => {
  const head = b.subarray(0, 8).toString('latin1');
  const ext = BY_EXT[name.split('.').pop()?.toLowerCase() ?? ''];
  if (head.startsWith('%PDF')) return 'PDF';
  if (/^\x89PNG|^\xff\xd8\xff|^GIF8|^BM/.test(head) || (head.startsWith('RIFF') && b.subarray(8, 12).toString() === 'WEBP'))
    return 'Picture';
  if (head.startsWith('PK')) {
    const n = zipNames(b);
    return n.some((x) => x.startsWith('word/'))
      ? 'Word'
      : n.some((x) => x.startsWith('ppt/'))
        ? 'PowerPoint'
        : n.some((x) => x.startsWith('xl/'))
          ? 'Excel'
          : '';
  }
  if (head.startsWith('\xd0\xcf\x11\xe0'))
    throw new Stop('not_readable', { detail: 'This is an older Office file. Save it as .docx, .pptx or .xlsx and try again.' });
  if (b.subarray(0, 2000).includes(0)) return '';
  return ext && ext !== 'PDF' && ext !== 'Picture' && !/Word|PowerPoint|Excel/.test(ext)
    ? ext
    : FILE_TYPES[type] === 'CSV'
      ? 'CSV'
      : 'Text';
};
const zipNames = (b: Buffer) => {
  const n: string[] = [];
  try {
    unzipSync(b, {
      filter: (f) => {
        n.push(f.name);
        return false;
      },
    });
  } catch {
    throw new Stop('not_readable', { detail: 'The file looks damaged.' });
  }
  return n;
};
/** A packed file says how big it will be. Refuse before unpacking when that's too much. */
const guardZip = (b: Buffer, want?: (n: string) => boolean) => {
  let sum = 0,
    n = 0;
  const f = unzipSync(b, {
    filter: (x) => {
      sum += x.originalSize;
      if (++n > 20_000 || sum > LIMITS.unpackedBytes) throw new Stop('too_big');
      return want ? want(x.name) : false;
    },
  });
  return f;
};
const md = (t: Table) => {
  const w = Math.max(t.head.length, ...t.rows.map((r) => r.length));
  const row = (r: string[]) =>
    `| ${Array.from({ length: w }, (_, i) => (r[i] ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`;
  return [
    t.title ? `### ${t.title}\n` : '',
    row(t.head.length ? t.head : t.rows[0]),
    `|${' --- |'.repeat(w)}`,
    ...(t.head.length ? t.rows : t.rows.slice(1)).map(row),
  ]
    .filter((x) => x !== '')
    .join('\n');
};
export const tableMd = md;

// ---- text recognition, on this computer
let ocrWorker: Promise<any> | null = null;
let ocrIdle: NodeJS.Timeout | null = null;
export const recognise = async (img: Buffer): Promise<{ text: string; sure: number }> => {
  const { createWorker } = await import('tesseract.js');
  const dir = path.join(path.dirname(createRequire(import.meta.url).resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
  ocrWorker ??= createWorker('eng', 1, { langPath: dir, cacheMethod: 'none', gzip: true } as any);
  if (ocrIdle) clearTimeout(ocrIdle);
  try {
    const w = await ocrWorker;
    const r = await w.recognize(img);
    return { text: r.data.text.trim(), sure: Math.round(r.data.confidence) };
  } finally {
    ocrIdle = setTimeout(() => {
      const w = ocrWorker;
      ocrWorker = null;
      w?.then((x) => x.terminate()).catch(() => {});
    }, 60_000);
    ocrIdle.unref();
  }
};

type Page = { n: number; text: string };
type Read = {
  pages: Page[];
  text: string;
  tables: Table[];
  info: Record<string, string>;
  title?: string;
  author?: string;
  made?: string;
  ocr?: boolean;
  images?: number;
  notes: string[];
};
type Item = { str: string; x: number; y: number; width: number; height: number; fontSize: number };

/** Many papers and newsletters have two columns. Finds the gap between them, so each column is read from top to bottom. */
const inColumns = (items: Item[]): Item[][] => {
  const its = items.filter((i) => i.str.trim());
  if (its.length < 40) return [items];
  const lo = Math.min(...its.map((i) => i.x)),
    hi = Math.max(...its.map((i) => i.x + i.width));
  let best = { x: 0, n: Infinity };
  for (let x = lo + (hi - lo) * 0.36; x < lo + (hi - lo) * 0.64; x += 2) {
    const n = its.filter((i) => i.x < x - 1 && i.x + i.width > x + 1).reduce((a, i) => a + i.str.length, 0);
    if (n < best.n) best = { x, n };
  }
  const total = its.reduce((a, i) => a + i.str.length, 0);
  const L = its.filter((i) => i.x + i.width <= best.x + 1),
    R = its.filter((i) => i.x >= best.x - 1);
  const chars = (l: Item[]) => l.reduce((a, i) => a + i.str.length, 0);
  const rows = (l: Item[]) => new Set(l.map((i) => Math.round(i.y / 4))).size;
  // Columns of prose have long lines on both sides. Short cells side by side are a table, which stays together.
  if (best.n > total * 0.16 || chars(L) < total * 0.25 || chars(R) < total * 0.25 || chars(L) / rows(L) < 24 || chars(R) / rows(R) < 24)
    return [items];
  const cross = its
    .filter((i) => !L.includes(i) && !R.includes(i))
    .map((i) => i.y)
    .sort((a, b) => b - a);
  const cuts = [Infinity, ...cross.filter((y, i) => !i || cross[i - 1] - y > 3), -Infinity];
  const out: Item[][] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const band = its.filter((t) => t.y <= cuts[i] + 1.5 && t.y > cuts[i + 1] + 1.5);
    const wide = band.filter((t) => cross.some((y) => Math.abs(y - t.y) < 1.6));
    const rest = band.filter((t) => !wide.includes(t));
    for (const g of [wide, rest.filter((t) => L.includes(t)), rest.filter((t) => R.includes(t))]) if (g.length) out.push(g);
  }
  return out;
};
/** Rebuilds lines, headings and tables from where the words sit on a PDF page. */
const layout = (items: Item[], n: number): { text: string; tables: Table[] } => {
  const its = items.filter((i) => i.str.trim());
  if (!its.length) return { text: '', tables: [] };
  const sizes = new Map<number, number>();
  for (const i of its) {
    const s = Math.round(i.fontSize * 2) / 2;
    sizes.set(s, (sizes.get(s) ?? 0) + i.str.length);
  }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
  const lines: Item[][] = [];
  for (const i of its.sort((a, b) => b.y - a.y || a.x - b.x)) {
    const l = lines.at(-1);
    if (l && Math.abs(l[0].y - i.y) < Math.max(2.5, i.fontSize * 0.35)) l.push(i);
    else lines.push([i]);
  }
  const cells = lines
    .map((l) => {
      const s = l.sort((a, b) => a.x - b.x);
      const o: { x: number; end: number; t: string }[] = [];
      for (const i of s) {
        const p = o.at(-1);
        const gap = p ? i.x - p.end : 0;
        if (p && gap < i.fontSize * 1.15) {
          p.t += (gap > i.fontSize * 0.12 && !/\s$/.test(p.t) && !/^\s/.test(i.str) ? ' ' : '') + i.str;
          p.end = i.x + i.width;
        } else o.push({ x: i.x, end: i.x + i.width, t: i.str });
      }
      return { c: o.map((x) => ({ ...x, t: squash(x.t) })).filter((x) => x.t), size: Math.max(...s.map((i) => i.fontSize)), y: s[0].y };
    })
    .filter((l) => l.c.length);
  const out: string[] = [],
    tables: Table[] = [];
  let i = 0;
  const near = (a: number, b: number) => Math.abs(a - b) < 14;
  while (i < cells.length) {
    let j = i;
    const cols = cells[i].c;
    if (cols.length >= 2) {
      while (
        j + 1 < cells.length &&
        cells[j + 1].c.length >= 2 &&
        Math.abs(cells[j + 1].c.length - cols.length) <= 1 &&
        cells[j].y - cells[j + 1].y < cells[j].size * 3.4 &&
        cells[j + 1].c.filter((x) => cols.some((y) => near(x.x, y.x) || near(x.end, y.end))).length >= Math.min(2, cells[j + 1].c.length)
      )
        j++;
    }
    if (j - i >= 2) {
      const widest = cells.slice(i, j + 1).sort((a, b) => b.c.length - a.c.length)[0].c;
      const rows = cells.slice(i, j + 1).map((l) => {
        const r = widest.map(() => '');
        for (const x of l.c) {
          let k = 0,
            d = Infinity;
          widest.forEach((w, q) => {
            const e = Math.min(Math.abs(w.x - x.x), Math.abs(w.end - x.end));
            if (e < d) {
              d = e;
              k = q;
            }
          });
          r[k] = r[k] ? `${r[k]} ${x.t}` : x.t;
        }
        return r;
      });
      const wide = widest.map((_, k) => rows.reduce((a, r) => a + r[k].length, 0) / rows.length);
      if (wide.filter((w) => w > 30).length >= 2) {
        for (let k = 0; k < widest.length; k++) {
          const para = rows
            .map((r) => r[k])
            .filter(Boolean)
            .join(' ');
          if (para) out.push(para);
        }
        i = j + 1;
        continue;
      }
      const t: Table = { title: '', head: rows[0], rows: rows.slice(1) };
      const prev = out.at(-1);
      if (prev && prev.length < 90 && !prev.includes('|')) t.title = prev.replace(/^#+\s*/, '');
      tables.push(t);
      out.push(md({ ...t, title: '' }));
      i = j + 1;
      continue;
    }
    const line = cells[i].c.map((x) => x.t).join(cols.length > 1 ? '  ' : ' ');
    const big = cells[i].size > body * 1.18 && line.length < 120;
    const prev = i ? cells[i - 1] : null;
    const gap = prev ? prev.y - cells[i].y : 99;
    if (big) out.push(`${cells[i].size > body * 1.7 ? '#' : '##'} ${line}`);
    else if (/^[•●▪‣*–-]\s/.test(line)) out.push(`- ${line.replace(/^[•●▪‣*–-]\s*/, '')}`);
    else if (prev && gap < body * 1.75 && out.length && !/^#|^\|/.test(out.at(-1)!) && prev.c.length === 1)
      out[out.length - 1] = /[a-z]-$/.test(out.at(-1)!) && /^[a-z]/.test(line) ? out.at(-1)!.slice(0, -1) + line : `${out.at(-1)} ${line}`;
    else out.push(line);
    i++;
  }
  return { text: out.join('\n\n'), tables: tables.map((t) => ({ ...t, title: t.title || `Page ${n}` })) };
};
const pdf = async (b: Buffer): Promise<Read> => {
  let doc: any;
  try {
    doc = await getDocumentProxy(new Uint8Array(b));
  } catch (e) {
    throw new Stop('not_readable', {
      detail: /password/i.test(e.message) ? 'This PDF is locked with a password.' : 'The PDF looks damaged.',
    });
  }
  const { items } = await extractTextItems(doc);
  const meta = (await getMeta(doc, { parseDates: true } as any).catch(() => null)) as any;
  const pages: Page[] = [],
    tables: Table[] = [];
  const notes: string[] = [];
  let ocr = false,
    images = 0;
  for (let n = 1; n <= Math.min(items.length, 400); n++) {
    const parts = inColumns(items[n - 1] as Item[]).map((g) => layout(g, n));
    const l = {
      text: parts
        .map((x) => x.text)
        .filter(Boolean)
        .join('\n\n'),
      tables: parts.flatMap((x) => x.tables),
    };
    let text = l.text;
    if (text.replace(/\W/g, '').length < 12 && n <= 30) {
      try {
        const img = Buffer.from(
          (await renderPageAsImage(doc, n, { canvasImport: () => import('@napi-rs/canvas') as any, scale: 2 })) as Uint8Array,
        );
        const r = await recognise(img);
        if (r.text) {
          text = r.text;
          ocr = true;
        }
      } catch {
        /* leave the page empty rather than guess */
      }
    }
    pages.push({ n, text });
    tables.push(...l.tables);
    if (n <= 20) images += (await extractImages(doc, n).catch(() => [])).length;
  }
  if (items.length > 400) notes.push('Only the first 400 pages were read.');
  if (ocr) notes.push('This is a scan. The text was recognised from pictures, so check important numbers.');
  const i = meta?.info ?? {};
  return {
    pages,
    tables,
    text: pages.map((p) => p.text).join('\n\n'),
    info: { Pages: String(items.length) },
    title: squash(i.Title),
    author: squash(i.Author),
    made: i.CreationDate instanceof Date && !Number.isNaN(+i.CreationDate) ? i.CreationDate.toISOString() : '',
    ocr,
    images,
    notes,
  };
};
const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true,
  processEntities: true,
  isArray: (n) => /^(sp|p|r|tr|tc|graphicFrame|grpSp|Relationship)$/.test(n),
});
const htmlTables = (h: string): Table[] =>
  [...parse(h).querySelectorAll('table')]
    .map((t) => {
      const r = [...t.querySelectorAll('tr')].map((x) => [...x.children].map((c) => textOf(c)));
      return { title: '', head: r[0] ?? [], rows: r.slice(1) };
    })
    .filter((t) => t.rows.length);
const core = (b: Buffer): { title?: string; author?: string; made?: string } => {
  const f = unzipSync(b, { filter: (x) => x.name === 'docProps/core.xml' && x.originalSize < 200_000 })['docProps/core.xml'];
  if (!f) return {};
  const c = xml.parse(strFromU8(f)).coreProperties ?? {};
  const s = (v: any) => squash(typeof v === 'object' ? v?.['#text'] : v);
  return { title: s(c.title), author: s(c.creator), made: s(c.created) };
};
const word = async (b: Buffer): Promise<Read> => {
  const f = guardZip(b);
  void f;
  const { default: Turndown } = await import('turndown');
  const { gfm } = await import('turndown-plugin-gfm' as any);
  const r = await mammoth.convertToHtml({ buffer: b }, { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) });
  const t = new Turndown({ headingStyle: 'atx', bulletListMarker: '-' });
  t.use(gfm);
  const h = r.value.replace(/<table>\s*<tr>(.*?)<\/tr>/gs, (_m, x) => `<table><thead><tr>${x.replace(/<(\/?)td/g, '<$1th')}</tr></thead>`);
  const images = (h.match(/<img/g) ?? []).length;
  const text = t.turndown(h.replace(/<img[^>]*>/g, '')).replace(/\n{3,}/g, '\n\n');
  return { ...core(b), pages: [], text, tables: htmlTables(h), info: {}, images, notes: [] };
};
const slides = (b: Buffer): Read => {
  const f = guardZip(b, (n) => /^ppt\/(slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml$/.test(n));
  const num = (n: string) => Number(/(\d+)\.xml$/.exec(n)![1]);
  const tables: Table[] = [];
  const runs = (p: any): string => (p?.r ?? []).map((r: any) => (typeof r.t === 'object' ? (r.t?.['#text'] ?? '') : (r.t ?? ''))).join('');
  const pages = Object.keys(f)
    .filter((n) => n.includes('/slides/'))
    .sort((a, c) => num(a) - num(c))
    .map((n, i) => {
      const o: string[] = [];
      const go = (t: any) => {
        for (const s of t?.sp ?? []) {
          const kind = s.nvSpPr?.nvPr?.ph?.['@type'] ?? '';
          const ps = (s.txBody?.p ?? []).map((p: any) => ({ t: squash(runs(p)), l: Number(p.pPr?.['@lvl'] ?? 0) })).filter((p: any) => p.t);
          if (/title/i.test(kind)) o.unshift(`## ${ps.map((p: any) => p.t).join(' ')}`);
          else if (!/sldNum|dt|ftr/.test(kind))
            o.push(ps.map((p: any) => (ps.length > 1 ? `${'  '.repeat(p.l)}- ${p.t}` : p.t)).join('\n'));
        }
        for (const g of t?.graphicFrame ?? []) {
          const rows = (g.graphic?.graphicData?.tbl?.tr ?? []).map((r: any) =>
            (r.tc ?? []).map((c: any) => squash((c.txBody?.p ?? []).map(runs).join(' '))),
          );
          if (rows.length > 1) {
            const x = { title: `Slide ${i + 1}`, head: rows[0], rows: rows.slice(1) };
            tables.push(x);
            o.push(md({ ...x, title: '' }));
          }
        }
        for (const g of t?.grpSp ?? []) go(g);
      };
      go(xml.parse(strFromU8(f[n])).sld?.cSld?.spTree);
      return { n: i + 1, text: o.filter(Boolean).join('\n\n') };
    });
  return {
    ...core(b),
    pages,
    text: pages.map((p) => p.text).join('\n\n---\n\n'),
    tables,
    info: { Slides: String(pages.length) },
    notes: [],
  };
};
const cell = (v: any): string =>
  v === null || v === undefined
    ? ''
    : v instanceof Date
      ? v.getUTCHours() + v.getUTCMinutes()
        ? v.toISOString().slice(0, 16).replace('T', ' ')
        : v.toISOString().slice(0, 10)
      : squash(String(v));
const sheet = async (b: Buffer): Promise<Read> => {
  guardZip(b);
  const s = (await readXlsx(b as any)) as unknown as { sheet: string; data: any[][] }[];
  const tables = s
    .map((x) => {
      const r = x.data.map((y) => y.map(cell)).filter((y) => y.some(Boolean));
      return { title: x.sheet, head: r[0] ?? [], rows: r.slice(1, 20_001) };
    })
    .filter((t) => t.head.length);
  return {
    ...core(b),
    pages: tables.map((t, i) => ({ n: i + 1, text: md({ ...t, rows: t.rows.slice(0, 500) }) })),
    text: tables.map((t) => md({ ...t, rows: t.rows.slice(0, 2000) })).join('\n\n'),
    tables,
    info: { Sheets: String(s.length), Rows: tables.reduce((a, t) => a + t.rows.length, 0).toLocaleString('en-US') },
    notes: [],
  };
};

const findFacts = (r: Read): PageData['details'] => {
  // Dates and totals people look for first, each with its page.
  const out: PageData['details'] = [];
  const where = (n: number) => ({ from: 'page' as const, el: `page-${n}` });
  for (const p of r.pages.length ? r.pages : [{ n: 1, text: r.text }])
    for (const line of p.text.split('\n')) {
      const m =
        /^\W*((?:grand |sub)?total(?: due| amount)?|amount due|balance due|invoice (?:number|no\.?|date)|due date|date|effective date|start date|end date|valid until|reference|order number|contract value|deposit|rent|fee|term|notice period)\b\s*[:|–-]*\s*(.{1,80}?)\s*\|?\s*$/i.exec(
          line.replace(/\*\*/g, ''),
        );
      if (!m || out.length >= 14) continue;
      const v = squash(m[2].replace(/\|/g, ' '));
      if (!v || (!parsePrice(v) && !parseDate(v) && !/\d/.test(v))) continue;
      const label = m[1].replace(/^./, (x) => x.toUpperCase());
      const key = label.toLowerCase().replace(/\W+/g, '_');
      if (!out.some((x) => x.key === key))
        out.push({ key, label, value: v, source: { ...where(p.n), quote: squash(line).slice(0, 160) }, sure: 'likely' });
    }
  return out;
};
const classify = (t: string): string => {
  const s = t.slice(0, 5000).toLowerCase();
  return /\binvoice\b/.test(s) && /total|amount due/.test(s)
    ? 'Invoice'
    : /\b(agreement|contract|hereinafter|party of the)\b/.test(s)
      ? 'Contract'
      : /\bcurriculum vitae|resume\b|work experience/.test(s)
        ? 'Resume'
        : /\babstract\b[\s\S]{0,4000}\b(introduction|references)\b/.test(s)
          ? 'Research paper'
          : /\breceipt\b/.test(s)
            ? 'Receipt'
            : /\bmenu\b/.test(s)
              ? 'Menu'
              : /\breport\b/.test(s)
                ? 'Report'
                : '';
};

export const readFile = async (b: Buffer, name: string, type = ''): Promise<Omit<PageData, 'how'>> => {
  if (b.length > LIMITS.uploadBytes) throw new Stop('too_big');
  if (!b.length) throw new Stop('not_readable', { detail: 'The file is empty.' });
  const format = formatOf(b, name, type);
  let r: Read;
  if (format === 'PDF') r = await pdf(b);
  else if (format === 'Word') r = await word(b);
  else if (format === 'PowerPoint') r = slides(b);
  else if (format === 'Excel') r = await sheet(b);
  else if (format === 'CSV') {
    const p = Papa.parse<string[]>(b.toString('utf8').replace(/^\ufeff/, ''), { skipEmptyLines: true });
    const rows = p.data.map((x) => x.map(squash));
    const t = { title: '', head: rows[0] ?? [], rows: rows.slice(1) };
    r = {
      pages: [],
      tables: rows.length > 1 ? [t] : [],
      text: rows.length ? md({ ...t, rows: t.rows.slice(0, 2000) }) : '',
      info: { Rows: t.rows.length.toLocaleString('en-US'), Columns: String(t.head.length) },
      notes: [],
    };
  } else if (format === 'Picture') {
    const { loadImage } = await import('@napi-rs/canvas');
    const im = await loadImage(b).catch(() => {
      throw new Stop('not_readable', { detail: 'The picture looks damaged.' });
    });
    if (im.width * im.height > 60_000_000) throw new Stop('too_big');
    const o = await recognise(b);
    r = {
      pages: [],
      text: o.text,
      tables: [],
      info: { Size: `${im.width} × ${im.height}` },
      ocr: true,
      notes: o.text
        ? [`The text was recognised from the picture${o.sure < 70 ? ', and some of it was hard to read' : ''}. Check important numbers.`]
        : ['There’s no text we could read in this picture.'],
    };
  } else if (format === 'Web page') {
    const { analyse } = await import('./read.ts');
    const { data } = await analyse(b.toString('utf8'), 'https://file.invalid/', '', []);
    return { ...data, url: '', asked: name, host: '', kind: 'file', inside: 'Web page', file: { name, format, size: b.length, info: {} } };
  } else if (format === 'Text') r = { pages: [], text: b.toString('utf8').replace(/^\ufeff/, ''), tables: [], info: {}, notes: [] };
  else throw new Stop('not_readable');
  const plain = r.text
    .replace(/^#+\s*/gm, '')
    .replace(/\|/g, ' ')
    .replace(/^[\s:-]{3,}$/gm, '')
    .replace(/\*\*/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  const words = plain ? plain.split(/\s+/).length : 0;
  const kind = classify(plain);
  const headings = [...r.text.matchAll(/^(#{1,4})\s+(.+)$/gm)].slice(0, 200).map((m) => ({ level: m[1].length, text: m[2] }));
  const nice = name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  const facts = findFacts(r);
  const n = Number(r.info.Pages ?? r.info.Slides ?? 0);
  const inside =
    format === 'CSV' || format === 'Excel'
      ? `${r.info.Rows} rows`
      : n
        ? plural(n, format === 'PowerPoint' ? 'slide' : 'page')
        : plural(words, 'word');
  return {
    url: '',
    asked: name,
    host: '',
    title: (r.title && !/untitled|microsoft word|\.docx?$/i.test(r.title) ? r.title : (headings[0]?.text ?? nice)).slice(0, 200),
    heading: '',
    description: '',
    site: '',
    language: '',
    author: r.author ?? '',
    published: r.made ?? '',
    icon: '',
    image: '',
    kind: 'file',
    inside,
    details: facts,
    missing: [],
    text: r.text,
    plain,
    words,
    headings,
    links: [...new Set(plain.match(/https?:\/\/[^\s)>\]"']+/g) ?? [])].slice(0, 300).map((u) => ({ url: u, text: '', inside: false })),
    images: [],
    videos: [],
    tables: r.tables,
    meta: {},
    schema: [],
    notes: r.notes,
    file: {
      name,
      format,
      size: b.length,
      pages: r.pages.length ? r.pages : undefined,
      info: { ...(kind ? { Type: kind } : {}), ...r.info, Words: words.toLocaleString('en-US'), ...(r.author ? { Author: r.author } : {}) },
      ocr: r.ocr,
      images: r.images,
    },
  };
};

/** A picture of one page of a PDF, for the reader. */
export const pdfPicture = async (b: Buffer, n: number): Promise<Buffer | null> => {
  const doc = await getDocumentProxy(new Uint8Array(b));
  if (n < 1 || n > doc.numPages) return null;
  return Buffer.from((await renderPageAsImage(doc, n, { canvasImport: () => import('@napi-rs/canvas') as any, scale: 1.8 })) as Uint8Array);
};

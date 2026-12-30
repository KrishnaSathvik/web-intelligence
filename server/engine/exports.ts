// Turns what was found into files people can use: data files, documents and design files.
import { zipSync, strToU8 } from 'fflate';
import Papa from 'papaparse';
import type { Design } from './design.ts';
import type { PageData, Table } from './types.ts';

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'color';
const xe = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
/** A spreadsheet runs text that starts with these as a formula. A page could plant one, so they're made harmless. */
const safeCell = (v: string) => (/^[=+@\t\r]|^-(?!\d)/.test(v) ? `'${v}` : v);
export const toCsv = (head: string[], rows: string[][]) =>
  Papa.unparse({ fields: head.map(safeCell), data: rows.map((r) => r.map((c) => safeCell(c ?? ''))) });
export const toXlsx = (sheets: { name: string; head: string[]; rows: string[][] }[]): Buffer => {
  const col = (i: number) => {
    let s = '';
    for (let n = i + 1; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    return s;
  };
  const names = new Set<string>();
  const nm = (s: string, i: number) => {
    let n =
      s
        .replace(/[[\]*?/\\:]/g, ' ')
        .slice(0, 28)
        .trim() || `Sheet ${i + 1}`;
    while (names.has(n)) n = `${n.slice(0, 26)} ${i + 1}`;
    names.add(n);
    return n;
  };
  const list = sheets.map((s, i) => ({ ...s, name: nm(s.name, i) }));
  const cell = (v: string, r: number, c: number, b = false) =>
    /^-?\d{1,15}(\.\d+)?$/.test(v) && !/^-?0\d/.test(v)
      ? `<c r="${col(c)}${r}"${b ? ' s="1"' : ''}><v>${v}</v></c>`
      : `<c r="${col(c)}${r}" t="inlineStr"${b ? ' s="1"' : ''}><is><t xml:space="preserve">${xe(String(v ?? '').slice(0, 32000))}</t></is></c>`;
  const f: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${list.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${list.map((s, i) => `<sheet name="${xe(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    'xl/styles.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>',
    ),
  };
  list.forEach((s, i) => {
    f[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.head.map((h, k) => `<col min="${k + 1}" max="${k + 1}" width="${Math.min(60, Math.max(10, h.length + 2, ...s.rows.slice(0, 200).map((r) => (r[k] ?? '').length + 2)))}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${s.head.map((h, k) => cell(h, 1, k, true)).join('')}</row>${s.rows.map((r, n) => `<row r="${n + 2}">${r.map((v, k) => (v ? cell(v, n + 2, k) : '')).join('')}</row>`).join('')}</sheetData></worksheet>`,
    );
  });
  return Buffer.from(zipSync(f, { level: 6 }));
};
/** The page's data as rows, whichever shape it has. */
export const asTable = (d: PageData): Table => {
  if (d.records) {
    const c = d.records.columns.filter((x) => x.type !== 'image');
    const link = d.records.rows.some((r) => r.link);
    return {
      title: d.title,
      head: [...c.map((x) => x.label), ...(link ? ['Link'] : [])],
      rows: d.records.rows.map((r) => [...c.map((x) => (r.values[x.key] ?? '').replace(/\n/g, ', ')), ...(link ? [r.link ?? ''] : [])]),
    };
  }
  if ((d.kind === 'table' || d.kind === 'file') && d.tables[0]) return d.tables.reduce((a, b) => (b.rows.length > a.rows.length ? b : a));
  return { title: d.title, head: ['Detail', 'Value'], rows: d.details.map((x) => [x.label, x.value]) };
};
export const asPlainData = (d: PageData): Record<string, unknown> => {
  if (d.records && !d.details.length)
    return {
      url: d.url,
      title: d.title,
      [d.records.noun]: d.records.rows.map((r) => ({
        ...Object.fromEntries(
          d.records!.columns.map((c) => [
            c.key,
            c.type === 'list' ? (r.values[c.key] ?? '').split('\n').filter(Boolean) : (r.values[c.key] ?? null),
          ]),
        ),
        ...(r.link ? { link: r.link } : {}),
      })),
    };
  return {
    url: d.url,
    title: d.title,
    ...Object.fromEntries(
      d.details.map((x) => [
        x.key,
        x.data !== undefined && typeof x.data === 'object' && x.data && 'amount' in (x.data as any)
          ? (x.data as any).amount
          : Array.isArray(x.data)
            ? x.data
            : x.value,
      ]),
    ),
    ...(d.details.some((x) => x.key === 'price') ? { currency: (d.details.find((x) => x.key === 'price')!.data as any)?.currency } : {}),
    ...(d.kind === 'table' || d.kind === 'file'
      ? {
          tables: d.tables
            .slice(0, 20)
            .map((t) => ({
              title: t.title,
              rows: t.head.length
                ? t.rows.map((r) => Object.fromEntries(t.head.map((h, i) => [h || `column_${i + 1}`, r[i] ?? ''])))
                : t.rows,
            })),
        }
      : {}),
  };
};
export const zip = (files: Record<string, string | Uint8Array>) =>
  Buffer.from(
    zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])), { level: 6 }),
  );

// ---------- design files
type Tok = {
  colors: [string, string, string][];
  type: { key: string; family: string; size: number; weight: number; line: number; spacing: string }[];
  space: [string, number][];
  radii: [string, number][];
  shadows: [string, string][];
};
const tokens = (x: Design): Tok => {
  const used = new Set<string>();
  const uniq = (s: string) => {
    let k = s,
      i = 2;
    while (used.has(k)) k = `${s}-${i++}`;
    used.add(k);
    return k;
  };
  const colors = x.colors.map((c): [string, string, string] => [uniq(slug(c.role || c.name)), c.hex, c.role || c.name]);
  used.clear();
  const sizes = ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl'];
  return {
    colors,
    type: x.type.map((t) => ({
      key: uniq(slug(t.role)),
      family: t.family,
      size: t.size,
      weight: t.weight,
      line: t.line,
      spacing: t.spacing,
    })),
    space: x.space.map((v, i) => [String(i + 1), v]),
    radii: x.radii.map((r, i) => [r.value >= 999 ? 'full' : (sizes[i] ?? String(i)), r.value]),
    shadows: x.shadows.map((s, i) => [sizes[i + 1] ?? String(i), s]),
  };
};
const camel = (s: string) => s.replace(/-([a-z0-9])/g, (_m, c) => c.toUpperCase());
const em = (s: string, size: number) => {
  const m = /^(-?[\d.]+)(em|px|rem)$/.exec(s);
  return m ? Math.round((m[2] === 'em' ? +m[1] * size : m[2] === 'rem' ? +m[1] * 16 : +m[1]) * 100) / 100 : 0;
};
const swiftW = (w: number) =>
  w >= 800 ? '.heavy' : w >= 700 ? '.bold' : w >= 600 ? '.semibold' : w >= 500 ? '.medium' : w <= 300 ? '.light' : '.regular';
export const DESIGN_FORMATS: {
  id: string;
  name: string;
  file: string;
  about: string;
  make: (x: Design, site: string, date: string) => string;
}[] = [
  {
    id: 'design-md',
    name: 'DESIGN.md',
    file: 'DESIGN.md',
    about: 'A written guide that people and AI coding tools can follow',
    make: (x, site, date) => {
      const t = tokens(x);
      return `# Design guide\n\nWorked out from ${site} on ${date}. Use it to understand the system or to stay consistent with your own brand. Don’t use it to copy someone else’s.\n\n## Colors\n\n| Name | Value | Where |\n| --- | --- | --- |\n${x.colors.map((c) => `| ${c.name} | \`${c.hex}\` | ${c.role || 'Used here and there'} |`).join('\n')}\n\n## Type\n\n${x.fonts.map((f) => `- **${f.family}**: ${f.uses}. ${f.source}.`).join('\n')}\n\n| Style | Font | Size | Weight | Line height |${x.type.some((y) => y.phone) ? ' On phones |' : ''}\n| --- | --- | --- | --- | --- |${x.type.some((y) => y.phone) ? ' --- |' : ''}\n${x.type.map((y) => `| ${y.role} | ${y.family} | ${y.size}px | ${y.weight} | ${y.line} |${x.type.some((z) => z.phone) ? ` ${y.phone ?? y.size}px |` : ''}`).join('\n')}\n\n## Spacing\n\n${x.spaceBase ? `Built on steps of ${x.spaceBase}px. ` : ''}Sizes in use: ${x.space.join(', ')}px.\n\n## Shapes\n\n- Corners: ${x.radii.map((r) => (r.value >= 999 ? 'fully round' : `${r.value}px`)).join(', ') || 'square'}\n- Lines: ${x.borders.join(', ') || 'none'}\n- Shadows: ${x.shadows.map((s) => `\`${s}\``).join(', ') || 'none'}\n\n## Components\n\n${x.parts
        .map(
          (p) =>
            `### ${p.name}\n\n${Object.entries(p.look)
              .map(([k, v]) => `- ${k.replace(/-/g, ' ')}: \`${v}\``)
              .join('\n')}${
              p.hover
                ? `\n- when pointed at: ${Object.entries(p.hover)
                    .map(([k, v]) => `${k} \`${v}\``)
                    .join(', ')}`
                : ''
            }${
              p.focus
                ? `\n- when selected with the keyboard: ${Object.entries(p.focus)
                    .map(([k, v]) => `${k} \`${v}\``)
                    .join(', ')}`
                : ''
            }`,
        )
        .join(
          '\n\n',
        )}\n\n## Layout\n\n- Content is up to ${x.containers.join(', ') || 'full'}${x.containers.length ? 'px' : ' width'} wide\n- The layout changes at ${x.breakpoints.join(', ') || 'no fixed width'}${x.breakpoints.length ? 'px' : ''}\n${x.motion.transitions.length ? `\n## Motion\n\n${x.motion.transitions.map((m) => `- \`${m}\``).join('\n')}\n` : ''}${x.notes.length ? `\n## Worth fixing\n\n${x.notes.map((n) => `- ${n}`).join('\n')}\n` : ''}${t.colors.length ? '' : ''}`;
    },
  },
  {
    id: 'agents',
    name: 'For AI coding tools',
    file: 'AGENTS-design.md',
    about: 'Short rules to paste into Claude Code, Cursor or Codex',
    make: (x, site) => {
      const c = (r: string) => x.colors.find((y) => y.role === r)?.hex;
      const b = x.parts.find((p) => p.name === 'Main button');
      return `# Design rules\n\nFollow these when you write any interface code. They were worked out from ${site}.\n\n- Page background \`${c('Background') ?? '#ffffff'}\`, text \`${c('Text') ?? '#000000'}\`${c('Quiet text') ? `, quiet text \`${c('Quiet text')}\`` : ''}.\n${c('Main buttons') || c('Accent') ? `- Use \`${c('Main buttons') ?? c('Accent')}\` only for the main action. One per screen.\n` : ''}- Font: ${x.fonts[0]?.family ?? 'system'}${x.fonts[1] ? `, with ${x.fonts[1].family} for ${x.fonts[1].uses.toLowerCase()}` : ''}. Don’t add another.\n- Text sizes, and no others: ${[...new Set(x.type.map((t) => t.size))].sort((a, z) => z - a).join(', ')}px.\n- Spacing: only ${x.space.join(', ')}px.\n- Corners: ${x.radii.map((r) => (r.value >= 999 ? 'full' : `${r.value}px`)).join(', ') || 'square'}.\n- Shadows: ${x.shadows.length ? x.shadows.map((s) => `\`${s}\``).join(' or ') : 'none. Use lines instead'}.\n${
        b
          ? `- Main button: ${Object.entries(b.look)
              .map(([k, v]) => `${k} ${v}`)
              .join('; ')}.\n`
          : ''
      }- Layout changes at ${x.breakpoints.join(', ') || '768'}px.\n- Text must reach a contrast of 4.5 to 1.\n- Use this as guidance for original work. Don’t copy logos, pictures or words.\n`;
    },
  },
  {
    id: 'css',
    name: 'CSS variables',
    file: 'tokens.css',
    about: 'For any website',
    make: (x) => {
      const t = tokens(x);
      return `:root {\n${t.colors.map(([k, v, r]) => `  --color-${k}: ${v}; /* ${r} */`).join('\n')}\n\n${[
        ...new Set(x.fonts.map((f) => f.stack)),
      ]
        .slice(0, 3)
        .map((f, i) => `  --font-${['body', 'second', 'third'][i]}: ${f};`)
        .join(
          '\n',
        )}\n${t.type.map((y) => `  --text-${y.key}: ${y.size}px;\n  --text-${y.key}-weight: ${y.weight};\n  --text-${y.key}-line: ${y.line};`).join('\n')}\n\n${t.space.map(([k, v]) => `  --space-${k}: ${v}px;`).join('\n')}\n\n${t.radii.map(([k, v]) => `  --radius-${k}: ${v}px;`).join('\n')}\n${t.shadows.map(([k, v]) => `  --shadow-${k}: ${v};`).join('\n')}\n}\n`;
    },
  },
  {
    id: 'tailwind',
    name: 'Tailwind',
    file: 'tailwind-theme.css',
    about: 'A theme block for Tailwind 4',
    make: (x) => {
      const t = tokens(x);
      return `@import "tailwindcss";\n\n@theme {\n${t.colors.map(([k, v]) => `  --color-${k}: ${v};`).join('\n')}\n\n  --font-sans: ${x.fonts[0]?.stack ?? 'system-ui, sans-serif'};\n${t.type.map((y) => `  --text-${y.key}: ${y.size / 16}rem;\n  --text-${y.key}--line-height: ${y.line};\n  --text-${y.key}--font-weight: ${y.weight};`).join('\n')}\n\n${x.spaceBase ? `  --spacing: ${x.spaceBase / 16}rem;\n\n` : ''}${t.radii.map(([k, v]) => `  --radius-${k}: ${v >= 999 ? '9999px' : `${v / 16}rem`};`).join('\n')}\n${t.shadows.map(([k, v]) => `  --shadow-${k}: ${v};`).join('\n')}\n\n${x.breakpoints.map((b, i) => `  --breakpoint-${['sm', 'md', 'lg', 'xl', '2xl', '3xl'][i]}: ${b / 16}rem;`).join('\n')}\n}\n`;
    },
  },
  {
    id: 'tokens',
    name: 'Design tokens',
    file: 'tokens.json',
    about: 'The shared format that Figma plugins and other tools read',
    make: (x) => {
      const t = tokens(x);
      return `${JSON.stringify({ color: Object.fromEntries(t.colors.map(([k, v, r]) => [k, { $type: 'color', $value: v, $description: r }])), font: Object.fromEntries(x.fonts.map((f) => [slug(f.family), { $type: 'fontFamily', $value: f.stack.split(',').map((s) => s.trim()) }])), text: Object.fromEntries(t.type.map((y) => [y.key, { $type: 'typography', $value: { fontFamily: y.family, fontSize: `${y.size}px`, fontWeight: y.weight, lineHeight: y.line, letterSpacing: y.spacing === 'normal' ? '0px' : y.spacing } }])), space: Object.fromEntries(t.space.map(([k, v]) => [k, { $type: 'dimension', $value: `${v}px` }])), radius: Object.fromEntries(t.radii.map(([k, v]) => [k, { $type: 'dimension', $value: `${v}px` }])) }, null, 2)}\n`;
    },
  },
  {
    id: 'swiftui',
    name: 'SwiftUI',
    file: 'Theme.swift',
    about: 'For iPhone, iPad and Mac apps',
    make: (x) => {
      const t = tokens(x);
      const c = (h: string) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3));
      return `import SwiftUI\n\nenum Theme {\n    enum Colors {\n${t.colors
        .map(([k, v]) => {
          const [r, g, b] = c(v);
          return `        static let ${camel(k)} = Color(red: ${r}, green: ${g}, blue: ${b}) // ${v}`;
        })
        .join(
          '\n',
        )}\n    }\n\n    enum Text {\n${t.type.map((y) => `        static let ${camel(y.key)} = Font.custom("${y.family}", size: ${y.size}).weight(${swiftW(y.weight)})`).join('\n')}\n    }\n\n    enum Space {\n${t.space.map(([k, v]) => `        static let s${k}: CGFloat = ${v}`).join('\n')}\n    }\n\n    enum Radius {\n${t.radii.map(([k, v]) => `        static let ${/^\d/.test(k) ? `r${k}` : k}: CGFloat = ${v}`).join('\n')}\n    }\n}\n`;
    },
  },
  {
    id: 'react-native',
    name: 'React Native',
    file: 'theme.ts',
    about: 'For apps built with React Native',
    make: (x) => {
      const t = tokens(x);
      return `export const theme = {\n  colors: {\n${t.colors.map(([k, v]) => `    ${camel(k)}: '${v}',`).join('\n')}\n  },\n  text: {\n${t.type.map((y) => `    ${camel(y.key)}: { fontFamily: '${y.family.replace(/'/g, '')}', fontSize: ${y.size}, fontWeight: '${y.weight}', lineHeight: ${Math.round(y.size * y.line)}, letterSpacing: ${em(y.spacing, y.size)} },`).join('\n')}\n  },\n  space: [0, ${x.space.join(', ')}],\n  radius: { ${t.radii.map(([k, v]) => `${/^\d/.test(k) ? `'${k}'` : k}: ${v}`).join(', ')} },\n} as const;\n`;
    },
  },
  {
    id: 'flutter',
    name: 'Flutter',
    file: 'theme.dart',
    about: 'For apps built with Flutter',
    make: (x) => {
      const t = tokens(x);
      return `import 'package:flutter/material.dart';\n\nabstract final class AppColors {\n${t.colors.map(([k, v]) => `  static const ${camel(k)} = Color(0xFF${v.slice(1).toUpperCase()});`).join('\n')}\n}\n\nabstract final class AppText {\n${t.type.map((y) => `  static const ${camel(y.key)} = TextStyle(fontFamily: '${y.family.replace(/'/g, '')}', fontSize: ${y.size}, fontWeight: FontWeight.w${Math.min(900, Math.max(100, Math.round(y.weight / 100) * 100))}, height: ${y.line}, letterSpacing: ${em(y.spacing, y.size)});`).join('\n')}\n}\n\nabstract final class AppSpace {\n${t.space.map(([k, v]) => `  static const s${k} = ${v.toFixed(1)};`).join('\n')}\n}\n\nabstract final class AppRadius {\n${t.radii.map(([k, v]) => `  static const ${/^\d/.test(k) ? `r${k}` : k} = ${v.toFixed(1)};`).join('\n')}\n}\n`;
    },
  },
];

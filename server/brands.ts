// Brand kits and design systems, worked out from a site's own pages.
import { now } from './config.ts';
import { insert, json, newId, one, patch, run, all } from './db.ts';
import { readBrand, type Brand } from './engine/brand.ts';
import { readDesign, type Design } from './engine/design.ts';
import { parse, number } from './engine/dom.ts';
import { checkUrl } from './engine/net.ts';
import * as pages from './pages.ts';

const LINKS = /\/(about|company|contact|team|press|brand|pricing)(-us)?(\.html)?\/?$/i;
export const makeKit = async (raw: string, o: { key?: pages.Key; fresh?: boolean } = {}) => {
  const u = checkUrl(raw);
  const got = await pages.get(u.href, { key: o.key, fresh: o.fresh });
  const more: any[] = [];
  const seen = new Set<string>();
  for (const l of got.data.links) {
    if (more.length >= 2) break;
    if (!l.inside || seen.has(l.url) || !LINKS.test(new URL(l.url).pathname)) continue;
    seen.add(l.url);
    try {
      more.push((await pages.get(l.url, { key: o.key })).data);
    } catch {
      /* the kit says what's missing */
    }
  }
  const d = parse(pages.savedHtml(got.version));
  number(d);
  const design = readDesign(d, pages.savedSheets(got.version));
  const brand = readBrand(d, got.data, design, more);
  const old = one('SELECT id FROM kits WHERE host=?', got.data.host);
  const row = {
    host: got.data.host,
    url: got.data.url,
    name: brand.name,
    brand: JSON.stringify(brand),
    design: JSON.stringify(design),
    at: now(),
  };
  if (old) {
    patch('kits', old.id, row);
    return old.id as string;
  }
  const id = newId('b');
  insert('kits', { id, ...row });
  return id;
};
export type Kit = { id: string; host: string; url: string; name: string; at: number; brand: Brand; design: Design; page?: string };
export const kit = (id: string): Kit | null => {
  const k = one('SELECT * FROM kits WHERE id=? OR host=?', id, id);
  return k
    ? ({
        ...k,
        brand: json(k.brand, null as any),
        design: json(k.design, null as any),
        page: one('SELECT id FROM pages WHERE url=?', k.url)?.id,
      } as Kit)
    : null;
};
export const kits = () =>
  all('SELECT * FROM kits ORDER BY at DESC').map((k) => {
    const b = json<Brand>(k.brand, null as any),
      d = json<Design>(k.design, null as any);
    return {
      id: k.id,
      host: k.host,
      url: k.url,
      name: k.name,
      at: k.at,
      icon: b.icon,
      colors: b.colors.slice(0, 5).map((c) => c.hex),
      fonts: d.fonts.slice(0, 2).map((f) => f.family),
    };
  });
export const removeKit = (id: string) => run('DELETE FROM kits WHERE id=?', id);

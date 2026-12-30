export type Source = { el?: string; quote?: string; from: 'page' | 'page data' | 'address' | 'worked out' };
export type Detail = { key: string; label: string; value: string; data?: unknown; source: Source; sure: 'yes' | 'likely' | 'unsure' };
export type Column = { key: string; label: string; type: 'text' | 'price' | 'image' | 'link' | 'list' | 'date' | 'rating' | 'number' };
export type RecordRow = { el: string; values: Record<string, string>; els: Record<string, string>; link?: string; image?: string };
export type Records = { noun: string; one: string; columns: Column[]; rows: RecordRow[] };
export type Table = { title: string; head: string[]; rows: string[][]; el?: string };
export type Link = { url: string; text: string; inside: boolean; el?: string };
export type Picture = { url: string; alt: string; el?: string };
export type NetItem = { url: string; host: string; method: string; status: number; type: string; ms: number; size: number; body?: string; hidden?: number; cut?: boolean };
export type How = {
  way: 'plain' | 'browser' | 'saved' | 'sample' | 'file'; why: string; status?: number; ms: number; bytes?: number; hops: string[]; robots: 'followed' | 'none' | 'off';
  steps: { what: string; ms?: number }[]; thin?: boolean; unchanged?: boolean;
};
export type Kind = 'product' | 'plans' | 'jobs' | 'menu' | 'list' | 'article' | 'guide' | 'table' | 'page' | 'file' | 'event' | 'business' | 'recipe';
export type PageData = {
  url: string; asked: string; host: string; title: string; heading: string; description: string; site: string; language: string; author: string; published: string; icon: string; image: string;
  kind: Kind; inside: string; details: Detail[]; records?: Records; missing: string[];
  text: string; plain: string; words: number; headings: { level: number; text: string; el?: string }[]; links: Link[]; images: Picture[]; videos: string[]; tables: Table[];
  meta: Record<string, string>; schema: any[]; how: How; canonical?: string;
  pictures?: { desktop?: string; phone?: string }; network?: NetItem[]; notes: string[];
  file?: { name: string; format: string; size: number; pages?: { n: number; text: string }[]; info: Record<string, string>; ocr?: boolean; images?: number };
};

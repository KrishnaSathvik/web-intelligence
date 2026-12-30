// Everything you might want to change lives here.
import path from 'node:path';
import fs from 'node:fs';
import product from '../product.json' with { type: 'json' };

/** The product's name. Change it in product.json and it changes everywhere. */
export const APP_NAME: string = product.name;

export const PORT = Number(process.env.PORT ?? 4310);
/** Listen on this computer only, unless told otherwise. */
export const HOST = process.env.HOST ?? '127.0.0.1';
export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? './data');
export const PUBLIC_URL = (process.env.PUBLIC_URL ?? `http://localhost:${PORT}`).replace(/\/$/, '');
/** Send every outside request through this proxy (company networks need one). */
export const OUTBOUND_PROXY = process.env.OUTBOUND_PROXY ?? '';
/** A folder of extra stand-in websites, used by the tests. */
export const EXTRA_SITES = process.env.EXTRA_SITES ?? '';
/** Sample sites are free. The tests count them, to check that limits hold. */
export const COUNT_SAMPLES = process.env.COUNT_SAMPLES === '1';
/** How long to wait between pages of a sample site. The tests slow it down to watch work in progress. */
export const SAMPLE_GAP = { ms: Number(process.env.SAMPLE_GAP_MS ?? 0) };
/** Address of a browser that is already running (Chrome DevTools protocol). */
export const BROWSER_URL = process.env.BROWSER_URL ?? '';
export const BROWSER_PATH = process.env.BROWSER_PATH ?? '';

export const CREDITS = {
  /** Free credits every month. */
  monthly: Number(process.env.MONTHLY_CREDITS ?? 2000),
  page: 1,
  search: 1,
  look: 1,
  /** Writing an answer, on top of the pages it reads. */
  answer: 1,
};

export const LIMITS = {
  pageBytes: 12 * 1024 * 1024,
  assetBytes: 8 * 1024 * 1024,
  uploadBytes: 40 * 1024 * 1024,
  unpackedBytes: 300 * 1024 * 1024,
  requestMs: 20_000,
  browserMs: 45_000,
  redirects: 8,
  plainAtOnce: 8,
  browserAtOnce: 2,
  perSiteAtOnce: 2,
  perSiteGapMs: Number(process.env.SITE_GAP_MS ?? 400),
  sitePages: 2000,
  bulkLinks: 1000,
};

export const USER_AGENT = process.env.USER_AGENT ?? 'Mozilla/5.0 (compatible; WebIntelligenceReader/0.1)';
/** The name robots.txt rules are matched against. */
export const ROBOT_NAME = 'WebIntelligenceReader';

for (const d of ['', 'copies', 'files', 'pictures', 'assets', 'backups']) fs.mkdirSync(path.join(DATA_DIR, d), { recursive: true });

// The clock can be moved by the demo script, so that history looks like history.
let shift = 0;
export const now = () => Date.now() + shift;
export const setClock = (ms: number) => {
  shift = ms - Date.now();
};
export const resetClock = () => {
  shift = 0;
};

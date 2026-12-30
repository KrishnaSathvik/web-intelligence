import robotsParser from 'robots-parser';
import { ROBOT_NAME, now } from '../config.ts';
import { decode, fetchUrl } from './net.ts';

type Rules = { allowed: (u: string) => boolean; delay: number; sitemaps: string[]; found: boolean };
const cache = new Map<string, { at: number; rules: Promise<Rules> }>();
export const clearRobots = () => cache.clear();

/** A site's own rules for tools. Kept for an hour. A missing file means no rules; a broken site means "don't". */
export const robots = (url: string): Promise<Rules> => {
  const o = new URL(url).origin;
  const hit = cache.get(o);
  if (hit && now() - hit.at < 3_600_000) return hit.rules;
  const rules = (async (): Promise<Rules> => {
    const none = { allowed: () => true, delay: 0, sitemaps: [], found: false };
    try {
      const r = await fetchUrl(`${o}/robots.txt`, { maxBytes: 512 * 1024, timeout: 8000, accept: 'text/plain' });
      if (r.status >= 500) return { ...none, allowed: () => false };
      if (r.status >= 400 || r.type.includes('html')) return none;
      const p = robotsParser(`${o}/robots.txt`, decode(r.body));
      return {
        allowed: (u) => p.isAllowed(u, ROBOT_NAME) !== false,
        delay: Math.min(p.getCrawlDelay(ROBOT_NAME) ?? 0, 30),
        sitemaps: p.getSitemaps(),
        found: true,
      };
    } catch {
      return none;
    }
  })();
  cache.set(o, { at: now(), rules });
  return rules;
};

// @vitest-environment jsdom
// Opens every screen, with a month of use and with nothing at all.
import fs from 'node:fs';
import { cleanup } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { routes } from './routes.ts';
import { EMPTY, errors, ids, servers, show, words } from './stage.tsx';
servers(['full', 'empty']);
const JARGON =
  /\b(undefined|null|NaN|\[object|scrap(e|ing)|crawl|extract|payload|endpoint|selector|schema|webhook|DOM|HTTP|latency|token|parse|LLM|MCP|JSON|idempot|boolean|async|cron)\b/;
const DEV = /^\/connect|^\/settings\/(hosting|health)|\/export|\/behind|\/design|tab=code/;

describe('every screen, with a month of use', () => {
  it('opens, says something, and uses plain words', async () => {
    const log: string[] = [];
    const bad: string[] = [];
    for (const [name, at] of routes(ids)) {
      errors.length = 0;
      let r;
      try {
        r = await show(at);
      } catch (e: any) {
        bad.push(`${name} ${at}: ${e.message}`);
        log.push(`# ${name} ${at}\nFAILED ${e.message}\n${document.body.textContent}`);
        cleanup();
        continue;
      }
      const main = r.container.querySelector('.app > .main') ?? r.container;
      const t = words(main);
      log.push(`# ${name}  ${at}\n${t}\n`);
      if (t.length < 40) bad.push(`${name}: almost empty: ${t}`);
      if (/Something went wrong|isn’t here any more|nothing at this address/i.test(t) && name !== 'Not found')
        bad.push(`${name}: ${t.slice(0, 200)}`);
      const j = !DEV.test(at) && JARGON.exec(t);
      if (j) bad.push(`${name}: says “${j[0]}”: ${t.slice(Math.max(0, j.index - 60), j.index + 60)}`);
      if (errors.length) bad.push(`${name}: ${errors[0]}`);
      cleanup();
    }
    if (process.env.WORDS) fs.writeFileSync(process.env.WORDS, log.join('\n'));
    expect(bad).toEqual([]);
  }, 120_000);
});
describe('every screen, on the first visit', () => {
  it('has something helpful to say when there’s nothing yet', async () => {
    const log: string[] = [];
    const bad: string[] = [];
    for (const [name, at] of routes({}).filter(([, a]) => !a.includes('undefined'))) {
      errors.length = 0;
      try {
        const r = await show(at, EMPTY);
        const t = words(r.container.querySelector('.app > .main') ?? r.container);
        log.push(`# ${name}  ${at}\n${t}\n`);
        if (t.length < 30) bad.push(`${name}: almost empty: ${t}`);
        if (/Something went wrong/.test(t)) bad.push(`${name}: ${t.slice(0, 200)}`);
        if (errors.length) bad.push(`${name}: ${errors[0]}`);
      } catch (e: any) {
        bad.push(`${name} ${at}: ${e.message}`);
      }
      cleanup();
    }
    if (process.env.WORDS) fs.writeFileSync(`${process.env.WORDS}.empty`, log.join('\n'));
    expect(bad).toEqual([]);
  }, 120_000);
});

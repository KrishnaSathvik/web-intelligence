import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { world, type World } from './world.ts';
import { PRICES_2026, PRICES_2027, receiptPng, slides, wordFile } from './files.ts';
let w: World;
beforeAll(async () => {
  w = await world();
});
afterAll(() => w.close());
const open = async (url: string) => {
  const r = await w.api('POST', '/read', { url });
  expect(r.error).toBeUndefined();
  return { ...(await w.api('GET', `/pages/${r.id}`)), read: r };
};
const send = async (name: string, type: string, b: Uint8Array | Buffer) => {
  const f = new FormData();
  f.set('file', new File([b as any], name, { type }));
  const r = await w.api('POST', '/files', f);
  expect(r.error).toBeUndefined();
  return w.api('GET', `/pages/${r.id}`);
};
const val = (p: any, l: RegExp) => p.data.details.find((d: any) => l.test(d.label))?.value;

describe('text for people and for answers', () => {
  it('drops link addresses, note numbers and lists of notes', async () => {
    const { plainOf } = await import('../server/engine/read.ts');
    const m =
      'It is [330](https://e.example/wiki/Metre_(unit) "Metre (unit)") tall.[^12] See [a [b] c](x) (yes).\n\n[^12]: ["Report (PDF)"](https://a.example/c.pdf). Retrieved 2026.\n\nNext.';
    expect(plainOf(m).replace(/\s+/g, ' ').trim()).toBe('It is 330 tall. See a [b] c (yes). Next.');
  });
  it('reads a list of quotes as quotes, with who said each and its tags', async () => {
    const { parse, number } = await import('../server/engine/dom.ts');
    const { findRecords } = await import('../server/engine/records.ts');
    const { mainText } = await import('../server/engine/read.ts');
    const one = (t: string, by: string, tags: string[]) =>
      `<div class="quote"><span class="text">${t}</span> <span>by <small class="author" itemprop="author">${by}</small> <a href="/p">(about)</a></span><div class="tags">Tags: ${tags.map((x) => `<a class="tag" href="/t/${x}">${x}</a>`).join(' ')}</div></div>`;
    const html = `<html><head><title>Quotes</title></head><body><h1><a href="/">Quotes</a></h1><div class="row">${[
      one('Slow is smooth, and smooth is fast, as my teacher used to say.', 'Ada Moss', ['work', 'calm']),
      one('You only ever need to paint the next plank, never the whole fence.', 'Jon Reed', ['work']),
      one('Nobody remembers the meeting, but everybody remembers the soup.', 'Ada Moss', ['food', 'people', 'life']),
      one('If the map is wrong, thank the person who tells you so early.', 'Lee Park', ['maps', 'people']),
    ].join('')}</div><div style="display:none"><h5>Loading</h5></div><div><a href="/in">Sign in</a></div></body></html>`;
    const d = parse(html);
    number(d);
    const r = findRecords(d, 'https://q.example/')!.records;
    expect(r.columns.map((c) => c.label)).toEqual(['Text', 'By', 'Tags']);
    expect(r.rows.length).toBe(4);
    expect(r.rows[2].values).toMatchObject({ by: 'Ada Moss', tags: 'food, people, life' });
    expect((await mainText(html, 'https://q.example/')).text).toMatch(/Jon Reed/);
  });
  it('puts the part that says it outright first', async () => {
    const { outright } = await import('../server/answers.ts');
    const f = outright('How tall is the mast?');
    expect(f('The mast is 48 metres (157 ft) tall, seen from the quay.')).toBe(true);
    expect(f('It was the tallest mast until 1929.')).toBe(false);
  });
});
describe('one page', () => {
  it('reads a product and says where each part is', async () => {
    const p = await open('https://ostrahome.example/lamps/pebble');
    expect(p.page.kind).toBe('product');
    expect(val(p, /^price/i)).toBe('$148');
    expect(val(p, /made of/i)).toBe('Painted steel');
    const copy = (await w.call('GET', `/api/copies/${p.version.id}`)).body;
    const el = p.data.details.find((d: any) => /^price/i.test(d.label)).source.el;
    expect(copy).toMatch(new RegExp(`data-w="${el}"[^>]*>\\$148`));
  });
  it('turns a list of jobs into rows', async () => {
    const p = await open('https://norrvik.example/careers');
    expect(p.data.records.rows.length).toBe(23);
  });
  it('turns a menu into rows', async () => {
    const p = await open('https://lapalmakitchen.example/dinner');
    expect(p.data.records.rows.length).toBe(31);
  });
  it('reads an article as clean text', async () => {
    const p = await open('https://dailyharbor.example/night-buses');
    expect(p.page.kind).toBe('article');
    expect(p.data.text).not.toMatch(/Subscribe/);
    expect(p.data.published).toBeTruthy();
  });
  it('reads a timetable', async () => {
    const p = await open('https://northpier.example/timetable');
    expect(p.data.tables.length).toBeGreaterThan(0);
    expect(p.data.tables[0].rows.length).toBeGreaterThan(3);
  });
  it('says so when a page needs a browser', async () => {
    const { driver } = await import('../server/engine/browser.ts');
    if (await driver.ready()) return;
    const r = await w.api('POST', '/read', { url: 'https://fernmarket.example/' });
    expect(r.error.reason).toBe('needs_browser');
  });
  it('uses the saved copy the second time, for free', async () => {
    const a = await w.api('POST', '/read', { url: 'https://ostrahome.example/lamps/pebble' });
    expect(a).toMatchObject({ saved: true, credits: 0 });
    const b = await w.api('POST', '/read', { url: 'https://ostrahome.example/lamps/pebble', fresh: true });
    expect(b).toMatchObject({ saved: false, credits: 1 });
  });
  it.each(['csv', 'xlsx', 'json', 'md', 'txt', 'html'])('exports as %s', async (as) => {
    const { read } = await open('https://norrvik.example/careers');
    const r = await w.call('GET', `/api/pages/${read.id}/export?as=${as}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toContain(`.${as}`);
    if (as === 'csv') expect(r.body.split('\n').length).toBe(24);
  });
});
describe('picking details', () => {
  it('finds named details by rules, and admits what isn’t there', async () => {
    const { read } = await open('https://ostrahome.example/lamps/pebble');
    const r = await w.api('POST', `/pages/${read.id}/pick`, {
      fields: [{ name: 'Price', type: 'price' }, { name: 'Bulb' }, { name: 'Voltage' }],
    });
    expect(r.picked[0].value).toMatchObject({ amount: 148, currency: 'USD' });
    expect(r.picked[1].shown).toMatch(/LED/);
    expect(r.picked[2].sure).toBe('missing');
  });
  it('picks from a spot someone clicked, and works on the next page', async () => {
    const p = await open('https://ostrahome.example/lamps/pebble');
    const el = p.data.details.find((d: any) => /^price/i.test(d.label)).source.el;
    const { where } = await w.api('POST', `/pages/${p.read.id}/where`, { el });
    const other = await open('https://ostrahome.example/lamps/linen-drum-lamp');
    const r = await w.api('POST', `/pages/${other.read.id}/pick`, { fields: [{ name: 'What it costs', type: 'price', where }] });
    expect(r.picked[0].value.amount).toBeGreaterThan(0);
  });
  it('saves a set of details to use again', async () => {
    const t = await w.api('POST', '/templates', {
      name: 'Lamp facts',
      host: 'ostrahome.example',
      fields: [{ name: 'Price', type: 'price' }],
    });
    expect((await w.api('GET', '/templates')).some((x: any) => x.id === t.id)).toBe(true);
  });
});
describe('files', () => {
  it('reads a PDF with its table and pages', async () => {
    const p = await send('prices-2026.pdf', 'application/pdf', PRICES_2026);
    expect(p.data.file.format).toBe('PDF');
    expect(p.data.file.pages.length).toBe(2);
    expect(p.data.text).toContain('covered for one year');
    expect(JSON.stringify(p.data.tables)).toContain('$210');
    expect((await w.call('GET', `/api/pages/${p.page.id}/sheet/1`)).headers.get('content-type')).toBe('image/png');
  });
  it('reads Word, PowerPoint, Excel and CSV', async () => {
    const word = await send('moving.docx', '', await wordFile());
    expect(word.data.text).toContain('March 31');
    expect(word.data.tables[0].rows[0]).toContain('Ines');
    const deck = await send('plans.pptx', '', slides());
    expect(deck.data.text).toContain('second workshop');
    const { toXlsx } = await import('../server/engine/exports.ts');
    const sheet = await send(
      'stock.xlsx',
      '',
      toXlsx([
        {
          name: 'Stock',
          head: ['Item', 'Left'],
          rows: [
            ['Oak board', '14'],
            ['Pine board', '3'],
          ],
        },
      ]),
    );
    expect(sheet.data.tables[0].rows.length).toBe(2);
    const csv = await send('list.csv', 'text/csv', Buffer.from('Name,Price\nBowl,12\nVase,54\n'));
    expect(csv.data.tables[0].head).toEqual(['Name', 'Price']);
  });
  it('reads the words in a picture', async () => {
    const p = await send('receipt.png', 'image/png', receiptPng());
    expect(p.data.text).toMatch(/Harbor Hardware/i);
    expect(p.data.text).toMatch(/32\.50/);
  }, 60_000);
  it('compares two files', async () => {
    const a = await send('a.pdf', 'application/pdf', PRICES_2026),
      b = await send('b.pdf', 'application/pdf', PRICES_2027);
    const r = await w.api('GET', `/compare?a=${a.version.id}&b=${b.version.id}`);
    expect(JSON.stringify(r.changes)).toMatch(/two years/);
  });
  it('refuses what it can’t read', async () => {
    const f = new FormData();
    f.set('file', new File([new Uint8Array([0, 1, 2, 3, 255, 254])], 'thing.bin'));
    expect((await w.api('POST', '/files', f)).error.reason).toBe('not_readable');
  });
});
describe('brands and design', () => {
  it('works out a brand and its design system', async () => {
    const { id } = await w.api('POST', '/brands', { url: 'https://ostrahome.example' });
    const k = await w.api('GET', `/brands/${id}`);
    expect(k.brand.name).toMatch(/ostra/i);
    expect(k.design.colors.length).toBeGreaterThan(2);
    for (const f of k.formats ?? []) {
      const r = await w.call('GET', `/api/brands/${id}/export?as=${f.id}`);
      expect(r.status, f.id).toBe(200);
      expect(r.body.length ?? JSON.stringify(r.body).length).toBeGreaterThan(40);
    }
  });
});
describe('sites', () => {
  it('maps a site', async () => {
    const m = await w.api('POST', '/map', { url: 'ostrahome.example' });
    expect(m.total).toBeGreaterThan(18);
    expect(m.groups.map((g: any) => g.name)).toContain('Lamps');
  });
});

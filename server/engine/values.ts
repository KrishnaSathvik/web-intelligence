// Prices, dates, numbers and units, in the many ways websites write them.
const SYMBOL: Record<string, string> = {
  $: 'USD',
  US$: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
  '₹': 'INR',
  '₩': 'KRW',
  '₽': 'RUB',
  '₺': 'TRY',
  '₫': 'VND',
  '฿': 'THB',
  '₪': 'ILS',
  '₴': 'UAH',
  '₦': 'NGN',
  zł: 'PLN',
  Kč: 'CZK',
  kr: 'SEK',
  C$: 'CAD',
  CA$: 'CAD',
  A$: 'AUD',
  AU$: 'AUD',
  R$: 'BRL',
  HK$: 'HKD',
  NZ$: 'NZD',
  S$: 'SGD',
  'Rs.': 'INR',
  Rs: 'INR',
  CHF: 'CHF',
};
const CODES = 'USD|EUR|GBP|JPY|INR|CAD|AUD|NZD|CHF|SEK|NOK|DKK|PLN|CZK|HUF|BRL|MXN|CNY|HKD|SGD|KRW|ZAR|TRY|ILS|AED|THB';
const SYM = Object.keys(SYMBOL)
  .sort((a, b) => b.length - a.length)
  .map((s) => s.replace(/[$.]/g, '\\$&'))
  .join('|');
const NUM = "\\d{1,3}(?:[ .,\\u00a0’']\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?";
export const PRICE = new RegExp(`(?:(${SYM}|${CODES})\\s?(${NUM})|(${NUM})\\s?(€|zł|Kč|kr\\b|₫|₽|(?:${CODES})\\b))(?!\\d)`);
export type Money = { amount: number; currency: string; text: string };

export const parseNumber = (s: string): number => {
  let t = s.replace(/[ \u00a0’']/g, '');
  const c = t.lastIndexOf(','),
    p = t.lastIndexOf('.');
  if (c >= 0 && p >= 0) t = c > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (c >= 0) t = /,\d{3}$/.test(t) && !/^0,/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  else if (p >= 0 && t.match(/\./g)!.length > 1) t = t.replace(/\./g, '');
  return Number(t);
};
export const parsePrice = (s: string): Money | null => {
  const m = PRICE.exec(s.replace(/\s+/g, ' '));
  if (!m) return null;
  const sym = m[1] ?? m[4];
  const n = m[2] ?? m[3];
  // Prices don't have three decimals, so 1.234 is one thousand and something.
  const amount = /^\d{1,3}\.\d{3}$/.test(n) ? Number(n.replace('.', '')) : parseNumber(n);
  return Number.isFinite(amount) ? { amount, currency: SYMBOL[sym] ?? sym, text: m[0].trim() } : null;
};
export const isPriceOnly = (s: string) => {
  const m = PRICE.exec(s);
  return (
    !!m &&
    s
      .replace(m[0], '')
      .replace(/\b(from|now|only|sale|price|was|each|incl\.?|vat|\/?\s?(month|mo|year|yr|week|day|person|user|seat))\b|[/.:,\s-]/gi, '')
      .length < 4
  );
};
export const money = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
};
const MON =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DATE = new RegExp(
  `\\b(\\d{4})-(\\d{2})-(\\d{2})\\b|\\b(${MON})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b|\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MON})\\.?,?\\s+(\\d{4})\\b`,
  'i',
);
const month = (s: string) =>
  ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(s.slice(0, 3).toLowerCase()) + 1;
/** Only dates that can be read one way. 03/04/2026 is left alone, because it means two different days. */
export const parseDate = (s: string): string | null => {
  const z = /^(\d{4})(\d{2})(\d{2})(T|$)/.exec(s.trim());
  const m = DATE.exec(z ? `${z[1]}-${z[2]}-${z[3]}` : s);
  if (!m) return null;
  const [y, mo, d] = m[1] ? [m[1], +m[2], +m[3]] : m[4] ? [m[6], month(m[4]), +m[5]] : [m[9], month(m[8]), +m[7]];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
};
export const niceDate = (iso: string) => {
  const d = parseDate(iso) ?? iso;
  const t = new Date(`${d.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(+t) ? iso : t.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
};
const UNIT: Record<string, [string, number]> = {
  mm: ['cm', 0.1],
  cm: ['cm', 1],
  m: ['cm', 100],
  in: ['cm', 2.54],
  inch: ['cm', 2.54],
  inches: ['cm', 2.54],
  '"': ['cm', 2.54],
  ft: ['cm', 30.48],
  g: ['kg', 0.001],
  kg: ['kg', 1],
  lb: ['kg', 0.45359237],
  lbs: ['kg', 0.45359237],
  oz: ['kg', 0.028349523],
  ml: ['l', 0.001],
  l: ['l', 1],
};
export const convertUnit = (s: string): { value: number; unit: string } | null => {
  const m = /(\d+(?:[.,]\d+)?)\s?(mm|cm|m|inches|inch|in|"|ft|kg|g|lbs|lb|oz|ml|l)(?![a-z])/i.exec(s);
  if (!m) return null;
  const u = UNIT[m[2].toLowerCase()];
  return { value: Math.round(parseNumber(m[1]) * u[1] * 1000) / 1000, unit: u[0] };
};
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

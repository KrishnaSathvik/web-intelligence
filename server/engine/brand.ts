// Gathers how a business presents itself on its own site: name, logo, colors, fonts, pictures, words and links.
import type { Design } from './design.ts';
import { absolute, inside, pickImage, squash, textOf, type Doc } from './dom.ts';
import { first, is, readSchema, str } from './schema.ts';
import type { PageData } from './types.ts';

export type Brand = {
  name: string;
  description: string;
  tagline: string;
  url: string;
  host: string;
  logos: { url?: string; svg?: string; kind: string; alt: string }[];
  icon: string;
  colors: { hex: string; name: string; role: string }[];
  fonts: { family: string; uses: string }[];
  images: { url: string; alt: string }[];
  social: { name: string; url: string }[];
  contact: { label: string; value: string; url?: string }[];
  places: string[];
  offers: string[];
  voice: { label: string; value: string }[];
  quotes: string[];
  missing: string[];
  pages: string[];
};
const SOCIAL: [RegExp, string][] = [
  [/(^|\.)(x|twitter)\.com$/, 'X'],
  [/facebook\.com$/, 'Facebook'],
  [/instagram\.com$/, 'Instagram'],
  [/linkedin\.com$/, 'LinkedIn'],
  [/(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/tiktok\.com$/, 'TikTok'],
  [/github\.com$/, 'GitHub'],
  [/pinterest\./, 'Pinterest'],
  [/threads\.(net|com)$/, 'Threads'],
  [/bsky\.app$/, 'Bluesky'],
  [/discord\.(gg|com)$/, 'Discord'],
  [/mastodon|\.social$/, 'Mastodon'],
  [/medium\.com$/, 'Medium'],
  [/reddit\.com$/, 'Reddit'],
  [/vimeo\.com$/, 'Vimeo'],
  [/^social\.example$/, 'Social'],
];

export const readBrand = (d: Doc, page: PageData, design: Design, more: PageData[] = []): Brand => {
  const base = page.url;
  const schema = readSchema(d, base);
  const org =
    schema.find((o) =>
      is(
        o,
        'Organization',
        'Corporation',
        'LocalBusiness',
        'Restaurant',
        'Store',
        'NewsMediaOrganization',
        'OnlineStore',
        'EducationalOrganization',
      ),
    ) ?? {};
  const host = page.host;
  const titleParts = page.meta.title?.split(/\s[|–—·-]\s/) ?? [];
  const word = host.split('.')[0];
  const name =
    str(org.name) ||
    page.meta['og:site_name'] ||
    page.meta['application-name'] ||
    titleParts.find((p) => p.toLowerCase().replace(/\W/g, '').includes(word.replace(/\W/g, ''))) ||
    titleParts.at(-1) ||
    word;
  const logos: Brand['logos'] = [];
  const add = (l: Brand['logos'][0]) => {
    if ((l.url || l.svg) && !logos.some((x) => (x.url && x.url === l.url) || (x.svg && x.svg === l.svg)) && logos.length < 6) logos.push(l);
  };
  const lg = first(org.logo);
  if (lg) add({ url: absolute(typeof lg === 'string' ? lg : (lg.url ?? lg.contentUrl), base), kind: 'Named by the site', alt: name });
  for (const e of d.querySelectorAll(
    'header img,nav img,[class*=logo] img,img[class*=logo],img[id*=logo],img[alt*=logo i],a[href="/"] img',
  )) {
    const u = pickImage(e, base);
    const t = `${u} ${e.getAttribute('class')} ${e.getAttribute('alt')} ${e.parentElement?.getAttribute('class')}`;
    if (/logo|brand|wordmark/i.test(t) || e.closest('a[href="/"]'))
      add({ url: u, kind: inside(e, 'footer') ? 'In the footer' : 'In the top bar', alt: squash(e.getAttribute('alt')) || name });
  }
  for (const e of d.querySelectorAll('header svg,[class*=logo] svg,svg[class*=logo],a[href="/"] svg')) {
    const s = (e as any).outerHTML as string;
    const box = e.getAttribute('viewBox')?.split(/\s+/).map(Number);
    if (
      s.length < 40_000 &&
      s.length > 200 &&
      !/<(script|foreignObject|image|use)/i.test(s) &&
      !/\son\w+=/i.test(s) &&
      (/logo/i.test(`${e.getAttribute('class')} ${e.parentElement?.getAttribute('class')} ${e.getAttribute('aria-label')}`) ||
        (e.closest('a[href="/"]') && (!box || box[2] > 30)))
    )
      add({
        svg: s.includes('xmlns') ? s : s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'),
        kind: 'In the top bar',
        alt: name,
      });
  }
  if (page.icon) add({ url: page.icon, kind: 'Browser tab icon', alt: `${name} icon` });
  const social: Brand['social'] = [];
  const all = [
    ...page.links.map((l) => l.url),
    ...[org.sameAs].flat().filter(Boolean).map(String),
    ...more.flatMap((m) => m.links.map((l) => l.url)),
  ];
  for (const u of all) {
    try {
      const x = new URL(u);
      const n = SOCIAL.find(([re]) => re.test(x.hostname.replace(/^www\./, '')))?.[1];
      if (
        n &&
        x.pathname.length > 1 &&
        !/\/(share|intent|sharer|hashtag|search|login)/.test(x.pathname) &&
        !social.some((s) => s.name === n)
      )
        social.push({ name: n, url: x.href });
    } catch {
      /* not a link */
    }
  }
  const contact: Brand['contact'] = [];
  const put = (label: string, value: string, url?: string) => {
    const v = squash(value);
    if (v && !contact.some((c) => c.label === label && c.value === v) && contact.length < 8) contact.push({ label, value: v, url });
  };
  const point = first(org.contactPoint);
  const mails = new Set<string>();
  const text = [page.plain, ...more.map((m) => m.plain)].join('\n');
  for (const a of d.querySelectorAll('a[href^="mailto:"],a[href^="tel:"]')) {
    const h = a.getAttribute('href')!;
    const v = decodeURIComponent(h.replace(/^(mailto|tel):/, '').split('?')[0]);
    if (h.startsWith('mailto')) mails.add(v.toLowerCase());
    else put('Phone', v);
  }
  if (str(org.email ?? point?.email)) mails.add(str(org.email ?? point?.email).toLowerCase());
  for (const m of mails)
    if (/^(hello|info|contact|support|help|sales|press|team|office|hi|mail|enquir|service|book)/.test(m) || mails.size === 1)
      put('Email', m);
  if (str(org.telephone ?? point?.telephone)) put('Phone', str(org.telephone ?? point?.telephone));
  if (str(org.openingHours)) put('Hours', str(org.openingHours));
  const places = [org.address, ...[org.location].flat().map((l: any) => l?.address)]
    .flat()
    .filter(Boolean)
    .map((a: any) =>
      typeof a === 'string'
        ? a
        : [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, str(a.addressCountry)].map(str).filter(Boolean).join(', '),
    )
    .filter((x, i, z) => x && z.indexOf(x) === i)
    .slice(0, 5);
  const offers = [
    ...new Set(
      [...d.querySelectorAll('header nav a,nav a')]
        .filter((a) => !inside(a, 'footer'))
        .map((a) => textOf(a))
        .filter(
          (t) =>
            t.length > 2 &&
            t.length < 32 &&
            !/^(home|about|contact|log ?in|sign ?(in|up)|search|cart|bag|account|menu|blog|help|support|pricing|careers|jobs|faq|en|get started|skip)/i.test(
              t,
            ),
        ),
    ),
  ].slice(0, 14);
  const sentences = text
    .replace(/\n+/g, '. ')
    .split(/[.!?]+\s/)
    .map(squash)
    .filter((s) => s.split(' ').length > 3);
  const words = text.split(/\s+/).filter(Boolean);
  const voice: Brand['voice'] = [];
  const share = (re: RegExp) => (text.match(re)?.length ?? 0) / Math.max(1, sentences.length);
  if (sentences.length >= 4) {
    const avg = Math.round(sentences.reduce((a, s) => a + s.split(' ').length, 0) / sentences.length);
    const long = words.filter((w) => w.replace(/\W/g, '').length > 9).length / words.length;
    voice.push(
      { label: 'Sentences', value: `${avg < 13 ? 'Short' : avg < 20 ? 'Medium' : 'Long'}, about ${avg} words each` },
      { label: 'Words', value: long < 0.07 ? 'Everyday words' : long < 0.14 ? 'A few long words' : 'Many long or technical words' },
      { label: 'Talks to you', value: share(/\byou(r|’re|'re)?\b/gi) > 0.35 ? 'Yes, often says “you”' : 'Rarely says “you”' },
      { label: 'Says “we”', value: share(/\b(we|our|us)\b/gi) > 0.25 ? 'Yes' : 'Rarely' },
      { label: 'Contractions', value: share(/\w[’'](s|re|t|ll|ve|d)\b/g) > 0.1 ? 'Yes, sounds spoken' : 'Few, sounds formal' },
    );
    if (share(/!/g) > 0.12) voice.push({ label: 'Exclamation marks', value: 'Often' });
  }
  const missing: string[] = [];
  if (!logos.some((l) => l.kind !== 'Browser tab icon')) missing.push('a full logo');
  if (!social.length) missing.push('social media links');
  if (!contact.length) missing.push('contact details');
  if (!page.description && !str(org.description)) missing.push('a description');
  // The first headline in a set of turning slides is one of many, not what the company says about itself.
  const h1 = d.querySelectorAll('h1');
  const rotating = h1.length > 2 || !!h1[0]?.closest('[class*=slide],[class*=carousel],[class*=swiper],[class*=slick]');
  const tag =
    str(org.slogan) ||
    (page.heading && page.heading.length < 90 && page.heading.toLowerCase() !== name.toLowerCase() && !rotating ? page.heading : '');
  return {
    name,
    description: str(org.description) || page.description,
    tagline: tag,
    url: base,
    host,
    logos,
    icon: page.icon,
    colors: design.colors.filter((c) => c.role || c.uses > 2).slice(0, 8),
    fonts: design.fonts.slice(0, 4).map((f) => ({ family: f.family, uses: f.uses })),
    images: [
      ...(page.image ? [{ url: page.image, alt: 'Shown when the site is shared' }] : []),
      ...page.images.filter((i) => !logos.some((l) => l.url === i.url)),
    ].slice(0, 9),
    social,
    contact,
    places,
    offers,
    voice,
    quotes: page.headings
      .filter((h) => h.level <= 2 && h.text.split(' ').length > 3)
      .map((h) => h.text)
      .slice(0, 5),
    missing,
    pages: [base, ...more.map((m) => m.url)],
  };
};

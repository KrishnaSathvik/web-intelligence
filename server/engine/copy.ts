// Makes the saved copy of a page: looks the same, runs nothing, and calls no one but this app.
import { DATA_DIR } from '../config.ts';
import path from 'node:path';
import fs from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { sha, sign, same } from '../secrets.ts';
import { decode, fetchUrl } from './net.ts';
import { absolute, pickImage, type Doc } from './dom.ts';

/** Pictures in a saved copy come through the app, so the site never sees who is looking. The signature stops anyone using this as an open door. */
export const assetPath = (u: string) => (u.startsWith('data:') ? u : `/asset?u=${encodeURIComponent(u)}&k=${sign(u).slice(0, 24)}`);
export const assetOk = (u: string, k: string) => same(sign(u).slice(0, 24), k ?? '');

const cssText = (css: string, base: string) =>
  css
    .replace(/@import[^;]+;/g, '')
    .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/g, (_m, _q, u) => {
      if (/^data:/i.test(u)) return `url("${u.replace(/"/g, '%22')}")`;
      const a = absolute(u, base);
      return a ? `url("${assetPath(a)}")` : 'none';
    })
    .replace(/<\/style/gi, '')
    .replace(/expression\(|-moz-binding|behavior:/gi, 'x');

export type Sheet = { url: string; css: string };
export const stylesheets = async (d: Doc, url: string): Promise<Sheet[]> => {
  const list: Promise<Sheet | null>[] = [];
  let n = 0;
  for (const e of d.querySelectorAll('link[rel~=stylesheet],style')) {
    if (e.tagName === 'STYLE') {
      const css = e.textContent ?? '';
      if (css.trim()) list.push(Promise.resolve({ url, css }));
      continue;
    }
    if (/print/i.test(e.getAttribute('media') ?? '') || n++ >= 14) continue;
    const u = absolute(e.getAttribute('href'), url);
    if (!u) continue;
    list.push(
      (async () => {
        try {
          const r = await fetchUrl(u, { accept: 'text/css,*/*;q=0.1', maxBytes: 2_500_000, timeout: 9000, headers: { referer: url } });
          return r.status < 400 && !r.type.includes('html') ? { url: r.url, css: decode(r.body, r.headers['content-type']) } : null;
        } catch {
          return null;
        }
      })(),
    );
  }
  const got = (await Promise.all(list)).filter((x): x is Sheet => !!x);
  const more = (
    await Promise.all(
      got.flatMap((s) =>
        [...s.css.matchAll(/@import\s+(?:url\()?\s*['"]?([^'")\s;]+)/g)].slice(0, 6).map(async (m) => {
          const u = absolute(m[1], s.url);
          try {
            const r = await fetchUrl(u, { accept: 'text/css', maxBytes: 1_500_000, timeout: 6000 });
            return r.status < 400 ? { url: r.url, css: decode(r.body) } : null;
          } catch {
            return null;
          }
        }),
      ),
    )
  ).filter((x): x is Sheet => !!x);
  return [...more, ...got];
};

export const buildCopy = (d: Doc, url: string, sheets: Sheet[]): string => {
  for (const e of d.querySelectorAll(
    'script,noscript,iframe,object,embed,applet,frame,frameset,base,meta,link,template,style,portal,dialog:not([open])',
  ))
    e.remove();
  for (const e of [d.documentElement, d.body, ...d.querySelectorAll('*')]) {
    if (!e) continue;
    for (const a of [...e.attributes]) {
      const n = a.name.toLowerCase();
      if (
        n.startsWith('on') ||
        n === 'srcdoc' ||
        n === 'ping' ||
        n === 'nonce' ||
        n === 'integrity' ||
        n === 'autofocus' ||
        n === 'formaction'
      )
        e.removeAttribute(a.name);
      else if (n === 'style') e.setAttribute('style', cssText(a.value, url));
      else if (/^(href|xlink:href|action|poster|data|background)$/.test(n)) {
        if (n === 'poster' || n === 'background') {
          const u = absolute(a.value, url);
          if (u) e.setAttribute(a.name, assetPath(u));
          else e.removeAttribute(a.name);
        } else if (!a.value.startsWith('#')) e.removeAttribute(a.name);
      }
    }
    const t = e.tagName;
    if (t === 'IMG') {
      const u = pickImage(e, url);
      for (const n of ['srcset', 'data-src', 'data-srcset', 'sizes', 'loading', 'crossorigin']) e.removeAttribute(n);
      if (u) e.setAttribute('src', assetPath(u));
      else if (!/^data:image\//.test(e.getAttribute('src') ?? '')) e.removeAttribute('src');
    }
    if (t === 'SOURCE') e.remove();
    if (t === 'VIDEO' || t === 'AUDIO') {
      e.removeAttribute('src');
      e.removeAttribute('autoplay');
    }
    if (/^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(t)) e.setAttribute('tabindex', '-1');
  }
  const attrs = (e: Element | null) =>
    e ? [...e.attributes].map((a) => ` ${a.name}="${a.value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`).join('') : '';
  const css = sheets.map((s) => cssText(s.css, s.url)).join('\n');
  return `<!doctype html><html${attrs(d.documentElement)}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}</style><style>[data-w-on]{outline:2px solid #0B7A75!important;outline-offset:4px;border-radius:4px;background-color:rgba(11,122,117,.12)!important}html{scroll-behavior:smooth}a,button,input,select{pointer-events:none}*,*::before,*::after{animation-duration:1ms!important;animation-delay:0s!important;animation-iteration-count:1!important;animation-fill-mode:forwards!important}</style></head><body${attrs(d.body)}>${d.body?.innerHTML ?? ''}</body></html>`;
};
const file = (id: string) => path.join(DATA_DIR, 'copies', `${id.replace(/[^\w-]/g, '')}.gz`);
export const saveCopy = (id: string, html: string) => fs.writeFileSync(file(id), gzipSync(html));
export const loadCopy = (id: string) => (fs.existsSync(file(id)) ? gunzipSync(fs.readFileSync(file(id))).toString('utf8') : null);
export const dropCopy = (id: string) => fs.rmSync(file(id), { force: true });
export const hash = (s: string) => sha(s).slice(0, 24);

// A brand guide as one page anyone can open, send or print. Everything on it came from a website, so all of it is escaped.
import type { Brand } from './brand.ts';
import type { Design } from './design.ts';

const e = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hex = (s: string) => (/^#[0-9a-f]{6}$/i.test(s) ? s : '#cccccc');
const font = (s: string) => `'${s.replace(/[^\p{L}\p{N} _-]/gu, '')}', system-ui, sans-serif`;
const num = (v: unknown, min: number, max: number) => Math.min(max, Math.max(min, Number(v) || min));

/** `logos` are pictures already turned into data addresses, so the page works without the internet. */
export const brandGuide = (b: Brand, d: Design, site: string, date: string, logos: { src: string; kind: string }[] = []) => {
  const part = (title: string, body: string) => (body ? `<section><h2>${title}</h2>${body}</section>` : '');
  const pairs = (l: [string, string][]) =>
    l.length ? `<dl>${l.map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${e(b.name)} brand guide</title>
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#16191b;background:#fff}main{max-width:900px;margin:0 auto;padding:56px 32px 80px}
h1{font-size:40px;line-height:1.15;margin:0 0 8px;letter-spacing:-.02em}h2{font-size:20px;margin:0 0 16px}section{padding:32px 0;border-top:1px solid #e4e7e8;break-inside:avoid}
p{margin:0 0 8px}.m{color:#5d666b}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:16px}.color i{display:block;height:84px;border-radius:10px;border:1px solid rgba(0,0,0,.1);margin-bottom:8px}
.logo{display:grid;place-items:center;height:130px;border:1px solid #e4e7e8;border-radius:10px;padding:20px;margin-bottom:8px}.logo img{max-width:100%;max-height:90px}
.type{display:flex;justify-content:space-between;align-items:baseline;gap:24px;padding:12px 0;border-bottom:1px solid #eef0f1}.type span:last-child{white-space:nowrap;font-size:14px;color:#5d666b;text-align:right}
dl{margin:0}dl div{display:flex;justify-content:space-between;gap:24px;padding:8px 0;border-bottom:1px solid #eef0f1}dt{color:#5d666b}dd{margin:0;text-align:right}
button{font:inherit;padding:8px 16px;border-radius:8px;border:1px solid #cfd5d7;background:#fff;cursor:pointer;margin-top:16px}@media print{button{display:none}main{padding:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style></head><body><main>
<header style="padding-bottom:32px"><h1>${e(b.name)}</h1>${b.tagline ? `<p>${e(b.tagline)}</p>` : ''}${b.description ? `<p class="m">${e(b.description)}</p>` : ''}<p class="m">Worked out from ${e(site)} on ${e(new Date(`${date}T12:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }))}.</p><button onclick="print()">Print or save as PDF</button></header>
${part('Logo', logos.length ? `<div class="grid">${logos.map((l) => `<div><div class="logo"><img src="${e(l.src)}" alt=""></div><span class="m">${e(l.kind)}</span></div>`).join('')}</div>` : '')}
${part(
  'Colors',
  d.colors.length
    ? `<div class="grid">${d.colors
        .slice(0, 12)
        .map(
          (c) =>
            `<div class="color"><i style="background:${hex(c.hex)}"></i><b>${e(c.name)}</b><br>${e(c.hex)}${c.role ? `<br><span class="m">${e(c.role)}</span>` : ''}</div>`,
        )
        .join('')}</div>`
    : '',
)}
${part('Fonts', d.fonts.map((f) => `<p><b style="font-family:${e(font(f.family))};font-size:24px">${e(f.family)}</b><br><span class="m">${e(f.uses)}. ${e(f.source)}.</span></p>`).join(''))}
${part(
  'Text sizes',
  d.type
    .map(
      (t) =>
        `<div class="type"><span style="font-family:${e(font(t.family))};font-size:${num(t.size, 8, 48)}px;font-weight:${num(t.weight, 100, 900)};line-height:1.25">${e(t.sample?.slice(0, 48) || t.role)}</span><span>${e(t.role)}<br>${e(t.family)}, ${e(t.size)}px</span></div>`,
    )
    .join(''),
)}
${part(
  'Space and shape',
  pairs([
    ...(d.space.length ? [['Spacing', `${d.space.slice(0, 12).join(', ')}px`] as [string, string]] : []),
    ['Corners', d.radii.length ? d.radii.map((r) => (r.value >= 999 ? 'Round' : `${r.value}px`)).join(', ') : 'Square'],
    ['Shadows', d.shadows.length ? 'Yes' : 'None. They use lines instead'],
  ]),
)}
${part(
  'How they write',
  pairs(b.voice.map((v) => [v.label, v.value])) +
    (b.quotes.length
      ? `<p style="margin-top:16px">${b.quotes
          .slice(0, 3)
          .map((q) => `“${e(q)}”`)
          .join('<br>')}</p>`
      : ''),
)}
${part('Contact', pairs(b.contact.map((c) => [c.label, c.value])))}
<p class="m" style="border-top:1px solid #e4e7e8;padding-top:20px">Use this to understand their brand or stay close to your own. Don’t use it to copy someone else’s.</p>
</main></body></html>`;
};

// Writes the invented sample websites in server/samples. Every shop, person and price in them is made up.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = new URL('../server/samples/', import.meta.url).pathname;
const put = (p, s) => {
  const f = path.join(ROOT, p);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, s);
};
const ld = (o) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o })}</script>`;
const page = ({ title, desc = '', css = '/style.css', head = '', body, lang = 'en', site }) => `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${desc}"><meta property="og:site_name" content="${site}"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="${css}">${head}</head>
<body>${body}</body></html>`;
const icon = (l, bg, fg = '#fff') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${bg}"/><text x="32" y="45" font-family="Helvetica,Arial,sans-serif" font-size="38" font-weight="700" fill="${fg}" text-anchor="middle">${l}</text></svg>`;
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const robots = (h, extra = '') => `User-agent: *\n${extra || 'Disallow:'}\nSitemap: https://${h}/sitemap.xml\n`;
const sitemap = (h, urls) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>https://${h}${u}</loc></url>`).join('\n')}\n</urlset>\n`;

// ---------- ostra, a home shop
{
  const H = 'ostrahome.example';
  const P = [
    [
      'lamps',
      'Pebble table lamp',
      148,
      185,
      'lamp-clay',
      'A small lamp with a wide steel shade that throws warm light straight down. Touch the base to dim it.',
      { Size: '42 cm tall, 32 cm wide', 'Made of': 'Painted steel', Bulb: 'LED, included' },
      ['Clay', 'Sage', 'Bone'],
      34,
      4.8,
      212,
    ],
    [
      'lamps',
      'Pebble table lamp, bone',
      148,
      0,
      'lamp-bone',
      'The Pebble lamp in a soft off-white that suits pale rooms.',
      { Size: '42 cm tall, 32 cm wide', 'Made of': 'Painted steel', Bulb: 'LED, included' },
      ['Bone', 'Clay', 'Sage'],
      12,
      4.7,
      96,
    ],
    [
      'lamps',
      'Pebble table lamp, ink',
      148,
      0,
      'lamp-ink',
      'The Pebble lamp in deep blue, painted by hand.',
      { Size: '42 cm tall, 32 cm wide', 'Made of': 'Painted steel', Bulb: 'LED, included' },
      ['Ink', 'Clay', 'Bone'],
      0,
      4.9,
      41,
    ],
    [
      'lamps',
      'Globe lamp, white',
      119,
      0,
      'globe-white',
      'A round glass lamp on a brass foot. It glows evenly on all sides.',
      { Size: '31 cm tall, 26 cm wide', 'Made of': 'Glass and brass', Bulb: 'LED, included' },
      ['White', 'Smoke'],
      21,
      4.6,
      88,
    ],
    [
      'lamps',
      'Globe lamp, smoke',
      124,
      0,
      'globe-smoke',
      'The same round lamp in smoky glass, for a lower light.',
      { Size: '31 cm tall, 26 cm wide', 'Made of': 'Glass and steel', Bulb: 'LED, included' },
      ['Smoke', 'White'],
      9,
      4.5,
      37,
    ],
    [
      'lamps',
      'Harbor desk lamp, black',
      96,
      120,
      'cone-black',
      'A cone shade on a straight stem. Made for reading and for late work.',
      { Size: '48 cm tall, 30 cm wide', 'Made of': 'Painted steel', Bulb: 'LED, included' },
      ['Black', 'Mustard'],
      52,
      4.7,
      164,
    ],
    [
      'lamps',
      'Harbor desk lamp, mustard',
      96,
      0,
      'cone-mustard',
      'The Harbor lamp in a warm yellow.',
      { Size: '48 cm tall, 30 cm wide', 'Made of': 'Painted steel', Bulb: 'LED, included' },
      ['Mustard', 'Black'],
      18,
      4.6,
      73,
    ],
    [
      'lamps',
      'Linen drum lamp',
      134,
      0,
      'drum-linen',
      'A linen shade on a walnut stem. The light is soft enough for a bedroom.',
      { Size: '46 cm tall, 28 cm wide', 'Made of': 'Linen and walnut', Bulb: 'Not included' },
      ['Linen'],
      27,
      4.4,
      59,
    ],
    [
      'lamps',
      'Reed floor lamp, brass',
      289,
      340,
      'tall-brass',
      'A slim floor lamp that leans into a corner and lights a chair.',
      { Size: '152 cm tall, 28 cm wide', 'Made of': 'Brass', Bulb: 'LED, included' },
      ['Brass', 'Green'],
      6,
      4.8,
      48,
    ],
    [
      'lamps',
      'Reed floor lamp, green',
      279,
      0,
      'tall-green',
      'The Reed lamp with a dark green shade.',
      { Size: '152 cm tall, 28 cm wide', 'Made of': 'Painted steel', Bulb: 'LED, included' },
      ['Green', 'Brass'],
      11,
      4.7,
      22,
    ],
    [
      'furniture',
      'Round stool',
      96,
      0,
      'stool',
      'Oak seat, steel legs. Sits at the end of a sofa or under a desk.',
      { Size: '45 cm tall, 34 cm wide', 'Made of': 'Oak and steel', Holds: 'Up to 120 kg' },
      ['Oak'],
      40,
      4.6,
      131,
    ],
    [
      'kitchen',
      'Tall vase',
      54,
      0,
      'vase',
      'Thrown by hand in dark clay. Holds long stems without tipping over.',
      { Size: '32 cm tall, 18 cm wide', 'Made of': 'Stoneware' },
      ['Slate'],
      23,
      4.7,
      66,
    ],
    [
      'kitchen',
      'Big mug',
      18,
      0,
      'mug',
      'Holds half a litre and keeps it warm. Safe in the dishwasher.',
      { Size: '10 cm tall', 'Made of': 'Stoneware', Holds: '500 ml' },
      ['Honey', 'Blue'],
      140,
      4.9,
      305,
    ],
    [
      'kitchen',
      'Big mug, blue',
      18,
      0,
      'mug-blue',
      'The Big mug in a deep sea blue.',
      { Size: '10 cm tall', 'Made of': 'Stoneware', Holds: '500 ml' },
      ['Blue', 'Honey'],
      88,
      4.8,
      97,
    ],
    [
      'kitchen',
      'Everyday bowl',
      26,
      32,
      'bowl',
      'A wide bowl for soup, salad or fruit. Stacks neatly.',
      { Size: '9 cm tall, 21 cm wide', 'Made of': 'Stoneware' },
      ['Mist'],
      75,
      4.7,
      118,
    ],
  ].map(([cat, name, price, was, pic, desc, spec, colors, left, rating, reviews], i) => ({
    cat,
    name,
    price,
    was,
    pic,
    desc,
    spec,
    colors,
    left,
    rating,
    reviews,
    id: i === 0 ? 'pebble' : slug(name),
    n: `OS-${1040 + i * 7}`,
  }));
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const cats = ['lamps', 'furniture', 'kitchen'];
  const top = `<div class="strip">Free delivery on orders over $75</div><header class="top"><a class="logo" href="/">ostra</a><nav class="menu">${cats.map((c) => `<a href="/${c}">${cap(c)}</a>`).join('')}<a href="/stories">Stories</a></nav><nav class="tools"><a href="/search">Search</a><a href="/account">Account</a><a href="/bag">Bag</a></nav></header>`;
  const foot = `<footer class="foot"><div><h2>Letters from the workshop</h2><p>New pieces and repair tips, once a month.</p></div><form><input type="email" placeholder="Your email" aria-label="Your email"><button>Sign up</button></form><p class="fine"><a href="/delivery">Delivery and returns</a><a href="/about">About us</a><a href="mailto:hello@ostrahome.example">hello@ostrahome.example</a><a href="https://social.example/ostrahome">Instagram</a></p></footer>`;
  const org = ld({
    '@type': 'Organization',
    name: 'Ostra',
    url: `https://${H}/`,
    logo: `https://${H}/logo.svg`,
    description: 'Lamps, stools and tableware made in small batches.',
    slogan: 'Things that last longer than trends.',
    sameAs: ['https://social.example/ostrahome'],
    contactPoint: { '@type': 'ContactPoint', email: 'hello@ostrahome.example' },
  });
  const card = (p) =>
    `<li class="card"><a href="/${p.cat}/${p.id}"><img src="/pictures/${p.pic}.jpg" alt="${p.name}" width="480" height="480"><h3 class="card-name">${p.name}</h3></a><p class="card-price"><span class="price">$${p.price}</span>${p.was ? ` <s class="was">$${p.was}</s>` : ''}</p><p class="stock">${p.left ? 'In stock' : 'Sold out'}</p></li>`;
  put(`${H}/icon.svg`, icon('O', '#C24A2B'));
  put(
    `${H}/logo.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 32"><text x="0" y="25" font-family="Helvetica,Arial,sans-serif" font-weight="600" font-size="28" letter-spacing="1" fill="#1c1b19">ostra</text></svg>`,
  );
  put(
    `${H}/style.css`,
    `:root{--ink:#1c1b19;--muted:#6f6b64;--paper:#ffffff;--sand:#f6f2ea;--line:#ece8e1;--clay:#c24a2b;--clay-soft:#f6e3dc;--radius:6px;--radius-pill:24px;--space-1:8px;--space-2:16px;--space-3:24px;--space-4:48px;--font-body:"Instrument Sans","Helvetica Neue",Arial,sans-serif}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.5 var(--font-body)}a{color:inherit;text-decoration:none}img{max-width:100%;height:auto;display:block;border-radius:var(--radius)}
.strip{background:var(--ink);color:#f4f0e8;text-align:center;font-size:13px;padding:6px}.top{display:flex;align-items:center;justify-content:space-between;padding:16px 48px;border-bottom:1px solid var(--line)}.logo{font-size:22px;font-weight:600;letter-spacing:.02em}.menu a{margin:0 14px}.tools a{margin-left:16px;font-size:13px;color:var(--muted)}
main{max-width:1180px;margin:0 auto;padding:var(--space-3) var(--space-4) 64px}.crumbs{font-size:13px;color:var(--muted);margin:0 0 16px}h1{font-size:32px;line-height:1.3;font-weight:500;letter-spacing:-.02em;margin:0 0 8px}h2{font-size:21px;line-height:1.35;font-weight:500;margin:48px 0 16px}h3{font-size:15px;font-weight:500;margin:10px 0 2px}
.product{display:grid;grid-template-columns:1.2fr 1fr;gap:48px}.thumbs{display:flex;gap:12px;margin-top:12px}.thumbs img{width:84px;height:84px}.rating{color:var(--muted);font-size:14px;margin:0 0 12px}.cost{font-size:24px;font-weight:500;margin:0 0 16px}.cost s{font-size:16px;color:var(--muted);font-weight:400;margin:0 12px}.save{background:var(--clay-soft);color:#8e3218;font-size:13px;padding:3px 9px;border-radius:20px;font-weight:500}
.colors{border:0;padding:0;margin:0 0 16px;display:flex;gap:10px}.colors legend{font-size:13px;color:var(--muted);margin-bottom:6px}.colors label{border:1px solid #d9d5ce;border-radius:20px;padding:5px 12px;font-size:13px}.button,.foot button{background:var(--ink);color:#fff;border:0;border-radius:var(--radius-pill);padding:13px 24px;font:500 15px/20px var(--font-body);width:100%;cursor:pointer;transition:background .15s ease}.button:hover{background:#3a3733}.button:focus-visible{outline:2px solid var(--clay);outline-offset:2px}
.facts{list-style:none;padding:0;margin:16px 0;font-size:14px}.facts li{margin:6px 0}.about{color:#4d4a44}dl{border-top:1px solid var(--line);margin:24px 0 0}dl div{display:flex;justify-content:space-between;border-bottom:1px solid var(--line);padding:11px 0;font-size:14px}dt{font-weight:500}dd{margin:0;color:var(--muted)}
.grid{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:28px 20px}.card-price{margin:0}.was{color:var(--muted);margin-left:6px}.stock{font-size:13px;color:var(--muted);margin:2px 0 0}.foot{background:var(--sand);padding:36px 48px;margin-top:48px;display:grid;grid-template-columns:1fr 340px;gap:16px}.foot h2{margin:0 0 4px;font-size:19px}.foot p{margin:0;color:var(--muted);font-size:14px}.foot form{display:flex;gap:8px}.foot input{flex:1;border:1px solid #cfc9bd;border-radius:22px;padding:11px 16px;font:14px var(--font-body);background:#fff}.foot button{width:auto}.fine a{margin-right:20px;text-decoration:underline}.lead{font-size:18px;max-width:620px;color:#4d4a44}
@media (max-width:760px){.top,main,.foot{padding-left:20px;padding-right:20px}.menu{display:none}.product{grid-template-columns:1fr;gap:20px}.grid{grid-template-columns:repeat(2,1fr)}.foot{grid-template-columns:1fr}}
`,
  );
  for (const p of P) {
    const also = P.filter((x) => x !== p && (x.cat !== p.cat || x.pic.slice(0, 4) !== p.pic.slice(0, 4))).slice(-5, -1);
    const extra = p.pic === 'lamp-clay' ? ['lamp-side', 'lamp-top', 'lamp-sage'] : [];
    put(
      `${H}/${p.cat}/${p.id}.html`,
      page({
        site: 'Ostra',
        title: `${p.name} | ostra`,
        desc: p.desc,
        head: ld({
          '@type': 'Product',
          name: p.name,
          description: p.desc,
          image: [`https://${H}/pictures/${p.pic}.jpg`],
          sku: p.n,
          brand: { '@type': 'Brand', name: 'Ostra' },
          category: `Home > ${cap(p.cat)}`,
          aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviews },
          offers: {
            '@type': 'Offer',
            price: p.price,
            priceCurrency: 'USD',
            availability: `https://schema.org/${p.left ? 'InStock' : 'OutOfStock'}`,
            url: `https://${H}/${p.cat}/${p.id}`,
          },
        }),
        body: `${top}<main><p class="crumbs"><a href="/">Home</a> / <a href="/${p.cat}">${cap(p.cat)}</a> / ${p.name}</p><div class="product"><div class="pics"><img src="/pictures/${p.pic}.jpg" alt="${p.name}" width="800" height="800">${extra.length ? `<div class="thumbs">${extra.map((x) => `<img src="/pictures/${x}.jpg" alt="${p.name}, another view" width="84" height="84">`).join('')}</div>` : ''}</div>
<div class="buy"><h1>${p.name}</h1><p class="rating">★ ${p.rating} · ${p.reviews} reviews</p><p class="cost"><span class="price">$${p.price}</span>${p.was ? `<s class="was">$${p.was}</s><span class="save">Save ${Math.round((1 - p.price / p.was) * 100)}%</span>` : ''}</p><fieldset class="colors" name="color"><legend>Color</legend>${p.colors.map((c, i) => `<label><input type="radio" name="color" value="${c}" hidden${i ? '' : ' checked'}>${c}</label>`).join('')}</fieldset>${p.left ? '<button class="button">Add to bag</button>' : '<button class="button">Tell me when it’s back</button>'}
<ul class="facts"><li>${p.left ? `In stock, ${p.left} left` : 'Sold out'}</li><li>Arrives in 3 to 5 days</li></ul><p class="about">${p.desc}</p><dl>${Object.entries(
          p.spec,
        )
          .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
          .join(
            '',
          )}</dl></div></div><section><h2>Goes well with</h2><ul class="grid">${also.map(card).join('')}</ul></section></main>${foot}`,
      }),
    );
  }
  for (const c of cats)
    put(
      `${H}/${c}.html`,
      page({
        site: 'Ostra',
        title: `${cap(c)} | ostra`,
        desc: `Every piece in ${cap(c)}.`,
        body: `${top}<main><p class="crumbs"><a href="/">Home</a> / ${cap(c)}</p><h1>Everything in ${cap(c)}</h1><ul class="grid">${P.filter(
          (p) => p.cat === c,
        )
          .map(card)
          .join('')}</ul></main>${foot}`,
      }),
    );
  put(
    `${H}/index.html`,
    page({
      site: 'Ostra',
      title: 'ostra | Lamps, stools and tableware',
      desc: 'Lamps, stools and tableware made in small batches.',
      head: org,
      body: `${top}<main><h1>Things that last longer than trends</h1><p class="lead">We make lamps, stools and tableware in small batches, in one workshop by the harbor. If something breaks, we fix it.</p><h2>New this month</h2><ul class="grid">${[0, 3, 5, 8, 10, 11, 12, 14].map((i) => card(P[i])).join('')}</ul></main>${foot}`,
    }),
  );
  put(
    `${H}/about.html`,
    page({
      site: 'Ostra',
      title: 'About us | ostra',
      desc: 'One workshop, eleven people.',
      body: `${top}<main><h1>One workshop, eleven people</h1><p class="lead">Ostra began in 2014 with a single lamp and a borrowed kiln.</p><p>We now make fifteen things and sell all of them ourselves. Every lamp is painted by hand and tested for a full day before it leaves. We keep spare parts for everything we’ve ever sold, so a broken switch never means a new lamp.</p><p>You can visit the workshop on Fridays. Ring the bell and ask for Mira.</p></main>${foot}`,
    }),
  );
  put(
    `${H}/delivery.html`,
    page({
      site: 'Ostra',
      title: 'Delivery and returns | ostra',
      desc: 'How we send things and how to send them back.',
      body: `${top}<main><h1>Delivery and returns</h1><p>Orders over $75 are delivered free. Smaller orders cost $6. Most orders arrive in 3 to 5 days.</p><h2>What it costs</h2><table><thead><tr><th>Where</th><th>Time</th><th>Cost</th></tr></thead><tbody><tr><td>Mainland</td><td>3 to 5 days</td><td>$6</td></tr><tr><td>Islands</td><td>5 to 8 days</td><td>$14</td></tr><tr><td>Abroad</td><td>7 to 12 days</td><td>$28</td></tr></tbody></table><h2>Sending something back</h2><p>You have 60 days. Use the box it came in, and we pay for the return.</p></main>${foot}`,
    }),
  );
  put(
    `${H}/stories.html`,
    page({
      site: 'Ostra',
      title: 'Stories | ostra',
      desc: 'Notes from the workshop.',
      body: `${top}<main><h1>Stories</h1><p>Our stories page is being repainted. Come back in spring.</p></main>${foot}`,
    }),
  );
  put(`${H}/robots.txt`, robots(H, 'Disallow: /account\nDisallow: /bag\nDisallow: /search'));
  put(
    `${H}/sitemap.xml`,
    sitemap(H, ['/', '/about', '/delivery', '/stories', ...cats.map((c) => `/${c}`), ...P.map((p) => `/${p.cat}/${p.id}`)]),
  );
}

// ---------- three tools with prices
const plans = (H, name, letter, color, accent, title, sub, list, path = '/pricing', note = '') => {
  put(`${H}/icon.svg`, icon(letter, color));
  put(
    `${H}/style.css`,
    `:root{--brand:${color};--accent:${accent};--text:#17181b;--text-2:#54575d;--border:#e3e4e8;--surface:#ffffff;--surface-2:#f7f7f9;--r-card:12px;--r-btn:8px}*{box-sizing:border-box}body{margin:0;font:16px/1.5 Inter,"Helvetica Neue",Arial,sans-serif;color:var(--text);background:var(--surface)}a{color:inherit;text-decoration:none}header{display:flex;justify-content:space-between;padding:18px 40px;font-size:14px;font-weight:500}.logo{font-weight:700;font-size:18px}header nav a{margin-left:22px}main{max-width:980px;margin:0 auto;padding:40px 24px 72px;text-align:center}h1{font-size:40px;line-height:1.15;font-weight:600;letter-spacing:-.03em;margin:0 0 10px}.sub{color:var(--text-2);margin:0 0 40px}.plans{display:grid;grid-template-columns:repeat(${list.length},1fr);gap:14px;text-align:left}.plan{border:1px solid var(--border);border-radius:var(--r-card);padding:22px;box-shadow:0 1px 2px rgba(20,22,28,.05)}.plan.main{background:var(--brand);color:#fff;border-color:var(--brand)}.plan h2{font-size:16px;font-weight:600;margin:0}.plan .price{font-size:36px;font-weight:600;letter-spacing:-.03em;margin:10px 0 16px}.plan .per{font-size:14px;font-weight:400;letter-spacing:0}.plan ul{list-style:none;padding:0;margin:0 0 20px;font-size:14px}.plan li{margin:8px 0}.btn{display:block;text-align:center;border:1px solid var(--border);border-radius:var(--r-btn);padding:10px 16px;font-size:14px;font-weight:500;background:#fff;color:var(--text);transition:opacity .2s}.btn:hover{opacity:.85}.note{color:var(--text-2);font-size:14px;margin-top:28px}footer{background:var(--surface-2);padding:28px 40px;color:var(--text-2);font-size:14px}@media (max-width:720px){.plans{grid-template-columns:1fr}h1{font-size:30px}header nav{display:none}}`,
  );
  const top = `<header><a class="logo" href="/">${name.toLowerCase()}</a><nav><a href="/">Product</a><a href="${path}">Pricing</a><a href="/sign-in">Sign in</a></nav></header>`;
  const foot = `<footer>© ${name}. Made for small teams. <a href="mailto:hello@${H}">hello@${H}</a></footer>`;
  put(
    `${H}${path}.html`,
    page({
      site: name,
      title: `Plans and pricing | ${name}`,
      desc: sub,
      body: `${top}<main><h1>${title}</h1><p class="sub">${sub}</p><div class="plans">${list.map(([n, p, per, inc], i) => `<section class="plan${i === 1 ? ' main' : ''}"><h2 class="plan-name">${n}</h2><p class="price">${p} <span class="per">/${per}</span></p><ul class="includes">${inc.map((x) => `<li>${x}</li>`).join('')}</ul><a class="btn" href="/start?plan=${slug(n)}">Choose ${n}</a></section>`).join('')}</div>${note ? `<p class="note">${note}</p>` : ''}</main>${foot}`,
    }),
  );
  put(
    `${H}/index.html`,
    page({
      site: name,
      title: `${name} | ${title}`,
      desc: sub,
      head: ld({ '@type': 'Organization', name, url: `https://${H}/`, description: sub }),
      body: `${top}<main><h1>${name} keeps small teams together</h1><p class="sub">${sub}</p><p><a class="btn" href="${path}">See the plans</a></p></main>${foot}`,
    }),
  );
  put(`${H}/robots.txt`, robots(H));
  put(`${H}/sitemap.xml`, sitemap(H, ['/', path]));
};
plans(
  'brightdesk.example',
  'Brightdesk',
  'b',
  '#17181b',
  '#3d6bff',
  'Simple plans for every team',
  'One shared inbox for everyone who answers customers.',
  [
    ['Starter', '$12', 'month', ['3 people', '5 projects', 'Email help']],
    ['Team', '$29', 'month', ['20 people', 'No project limit', 'Shared inbox']],
    ['Company', '$79', 'month', ['No people limit', 'Own domain', 'Phone help']],
  ],
  '/pricing',
  'Prices are per team, not per person. Cancel any time.',
);
plans(
  'tallyroom.example',
  'Tallyroom',
  'T',
  '#6a5a8c',
  '#c9b8ee',
  'Pay for the people you have',
  'Meeting notes that turn into tasks.',
  [
    ['Solo', '$0', 'month', ['1 person', '3 meetings a week']],
    ['Group', '$3', 'person', ['Any number of people', 'Unlimited meetings', 'Task lists']],
    ['Studio', '$7', 'person', ['Everything in Group', 'Client pages', 'Exports']],
  ],
  '/pricing',
  'Group and Studio are billed each month. There’s a 14 day free trial.',
);
plans(
  'fieldnest.example',
  'Fieldnest',
  'F',
  '#8a6b3e',
  '#e7d3b1',
  'Plans that grow with your crew',
  'Schedules and job sheets for people who work outside.',
  [
    ['Seed', '$2', 'person', ['Schedules', 'Phone app']],
    ['Crew', '$4', 'person', ['Everything in Seed', 'Job sheets', 'Photos from site']],
    ['Farm', '$9', 'person', ['Everything in Crew', 'Stock lists', 'Two-way radio']],
  ],
  '/plans',
  'All plans are billed yearly.',
);

// ---------- Norrvik, jobs
{
  const H = 'norrvik.example';
  const J = [
    ['Product designer', 'Oslo or remote', 'Design'],
    ['Data analyst', 'Bergen', 'Data'],
    ['Workshop lead', 'Oslo', 'Workshop'],
    ['Customer support', 'Remote', 'Support'],
    ['Finance manager', 'Oslo', 'Finance'],
    ['Furniture maker', 'Oslo', 'Workshop'],
    ['Upholsterer', 'Oslo', 'Workshop'],
    ['Warehouse lead', 'Drammen', 'Logistics'],
    ['Delivery driver', 'Drammen', 'Logistics'],
    ['Delivery planner', 'Drammen', 'Logistics'],
    ['Store manager', 'Bergen', 'Stores'],
    ['Store assistant', 'Bergen', 'Stores'],
    ['Store assistant, weekends', 'Trondheim', 'Stores'],
    ['Front-end developer', 'Remote', 'Engineering'],
    ['Back-end developer', 'Remote', 'Engineering'],
    ['Systems engineer', 'Oslo or remote', 'Engineering'],
    ['Photographer', 'Oslo', 'Marketing'],
    ['Copywriter', 'Oslo or remote', 'Marketing'],
    ['Wood buyer', 'Kongsberg', 'Purchasing'],
    ['Quality inspector', 'Kongsberg', 'Workshop'],
    ['People partner', 'Oslo', 'People'],
    ['Payroll assistant', 'Oslo', 'Finance'],
    ['Summer apprentice', 'Oslo', 'Workshop'],
  ];
  put(`${H}/icon.svg`, icon('N', '#1f4a40'));
  put(
    `${H}/style.css`,
    `:root{--forest:#1f4a40;--mist:#f1f5f2;--line:#d5ddd8;--soft:#5a6b64}*{box-sizing:border-box}body{margin:0;background:var(--mist);color:#17231f;font:16px/1.5 Figtree,"Helvetica Neue",Arial,sans-serif}a{color:inherit;text-decoration:none}.hero{background:var(--forest);color:#fff;padding:20px 48px 34px}.hero .logo{font-weight:700}.hero nav{float:right;font-size:14px}.hero nav a{margin-left:20px}.hero h1{font-size:40px;font-weight:600;letter-spacing:-.02em;margin:32px 0 0}main{max-width:900px;margin:0 auto;padding:28px 24px 64px}.jobs{list-style:none;margin:0;padding:0}.job{border-top:1px solid var(--line)}.job a{display:grid;grid-template-columns:1fr 160px 180px;padding:15px 0}.job-title{font-weight:600}.job-team,.job-place{color:var(--soft);font-size:14px}.job-place{text-align:right}@media (max-width:640px){.hero{padding:16px 20px 24px}.job a{grid-template-columns:1fr 1fr}.job-team{display:none}}`,
  );
  const top = (t) =>
    `<div class="hero"><a class="logo" href="/">Norrvik</a><nav><a href="/">Furniture</a><a href="/about">Workshop</a><a href="/careers">Jobs</a></nav><h1>${t}</h1></div>`;
  put(
    `${H}/careers.html`,
    page({
      site: 'Norrvik',
      title: 'Open roles | Norrvik',
      desc: `${J.length} open roles at Norrvik.`,
      body: `${top(`${J.length} open roles`)}<main><ul class="jobs">${J.map(([a, b, c]) => `<li class="job"><a href="/careers/${slug(a)}"><span class="job-title">${a}</span><span class="job-team">${c}</span><span class="job-place">${b}</span></a></li>`).join('')}</ul></main>`,
    }),
  );
  for (const [i, [a, b, c]] of J.entries())
    put(
      `${H}/careers/${slug(a)}.html`,
      page({
        site: 'Norrvik',
        title: `${a} | Norrvik`,
        desc: `${a} in ${b}.`,
        head: ld({
          '@type': 'JobPosting',
          title: a,
          datePosted: `2026-12-${String(1 + (i % 14)).padStart(2, '0')}`,
          employmentType: i % 7 === 5 ? 'PART_TIME' : 'FULL_TIME',
          hiringOrganization: { '@type': 'Organization', name: 'Norrvik' },
          jobLocation: {
            '@type': 'Place',
            address: { '@type': 'PostalAddress', addressLocality: b.replace(' or remote', ''), addressCountry: 'NO' },
          },
        }),
        body: `${top(a)}<main><p><strong>${c}</strong>, ${b}</p><p>Norrvik makes solid wood furniture that can be taken apart and repaired. We’re looking for a ${a.toLowerCase()} to join the ${c.toLowerCase()} team in ${b}.</p><h2>What you’ll do</h2><ul><li>Work with a small team that decides things together</li><li>Keep our promise that every piece can be repaired</li></ul><h2>What we offer</h2><ul><li>Six weeks off each year</li><li>A place in the workshop for your own projects</li></ul></main>`,
      }),
    );
  put(
    `${H}/index.html`,
    page({
      site: 'Norrvik',
      title: 'Norrvik | Furniture you can repair',
      desc: 'Solid wood furniture that comes apart and goes back together.',
      head: ld({
        '@type': 'Organization',
        name: 'Norrvik',
        url: `https://${H}/`,
        description: 'Solid wood furniture that comes apart and goes back together.',
      }),
      body: `${top('Furniture you can repair')}<main><p>Every Norrvik chair comes apart with one tool. If a leg breaks, we send you a new leg.</p><p><a href="/careers">See our ${J.length} open roles</a></p></main>`,
    }),
  );
  put(`${H}/robots.txt`, robots(H));
  put(`${H}/sitemap.xml`, sitemap(H, ['/', '/careers', '/about', ...J.map(([a]) => `/careers/${slug(a)}`)]));
}

// ---------- La Palma Kitchen, a menu
{
  const H = 'lapalmakitchen.example';
  const M = {
    'Small plates': [
      ['Grilled peppers', 9, 'Sea salt, old vinegar'],
      ['Bread and olives', 7, ''],
      ['Potato omelette', 11, 'Soft in the middle'],
      ['Clams in garlic', 16, 'White wine, parsley'],
      ['Salt cod fritters', 13, 'Lemon mayonnaise'],
      ['Tomato toast', 8, ''],
      ['Ham croquettes', 12, 'Six pieces'],
      ['Marinated anchovies', 10, ''],
      ['Fried squid', 15, 'Smoked paprika'],
    ],
    'From the fire': [
      ['Half chicken', 24, 'Lemon and thyme'],
      ['Sea bream', 29, 'Whole, off the bone if you like'],
      ['Lamb shoulder', 32, 'Cooked for seven hours'],
      ['Charred cabbage', 18, 'Almonds, brown butter'],
      ['Pork ribs', 26, 'Honey and sherry'],
      ['Octopus', 28, 'Potatoes, olive oil'],
      ['Flat iron steak', 34, 'Green sauce'],
      ['Whole leeks', 16, 'Hazelnuts'],
    ],
    'On the side': [
      ['Fried potatoes', 8, ''],
      ['Green salad', 7, ''],
      ['White beans', 9, 'Sage'],
      ['Rice with saffron', 10, ''],
      ['Roast carrots', 9, 'Cumin'],
    ],
    Sweet: [
      ['Burnt cheesecake', 11, ''],
      ['Orange cake', 9, 'No flour'],
      ['Rice pudding', 8, 'Cinnamon'],
      ['Chocolate and salt', 10, ''],
      ['Sheep’s cheese', 12, 'Quince'],
    ],
    'To drink': [
      ['Dry sherry', 8, ''],
      ['House red', 9, ''],
      ['Lemon soda', 5, 'Made here'],
      ['Coffee', 4, ''],
    ],
  };
  put(`${H}/icon.svg`, icon('P', '#b4892b'));
  put(
    `${H}/style.css`,
    `:root{--cream:#fbf5e6;--gold:#8a6416;--soft:#7d7259;--ink:#2a2418}*{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--ink);font:16px/1.5 "Instrument Sans","Helvetica Neue",Arial,sans-serif}main{max-width:900px;margin:0 auto;padding:48px 32px 72px}h1{text-align:center;font-size:44px;font-weight:600;letter-spacing:-.02em;margin:0}.when{text-align:center;color:var(--soft);margin:4px 0 40px}.menu{columns:2;column-gap:64px}.part{break-inside:avoid;margin:0 0 32px}h2{color:var(--gold);font-size:20px;font-weight:600;margin:0 0 10px}.dish{display:grid;grid-template-columns:1fr auto;margin:0 0 9px}.dish-name{font-weight:500}.dish-note{grid-column:1;color:var(--soft);font-size:14px}.foot{text-align:center;color:var(--soft);font-size:14px}@media (max-width:640px){.menu{columns:1}h1{font-size:34px}}`,
  );
  const biz = ld({
    '@type': 'Restaurant',
    name: 'La Palma Kitchen',
    url: `https://${H}/`,
    telephone: '555-0142',
    priceRange: '$$',
    servesCuisine: 'Spanish',
    openingHours: 'Tu-Su 17:30-22:30',
    address: { '@type': 'PostalAddress', streetAddress: '12 Quay Street', addressLocality: 'Port Ansel' },
  });
  put(
    `${H}/dinner.html`,
    page({
      site: 'La Palma Kitchen',
      title: 'Dinner menu | La Palma Kitchen',
      desc: 'Dinner, Tuesday to Sunday.',
      body: `<main><h1>La Palma Kitchen</h1><p class="when">Dinner, Tuesday to Sunday</p><div class="menu">${Object.entries(M)
        .map(
          ([k, l]) =>
            `<section class="part"><h2>${k}</h2>${l.map(([n, p, d]) => `<div class="dish"><span class="dish-name">${n}</span><span class="dish-price">$${p}</span>${d ? `<span class="dish-note">${d}</span>` : ''}</div>`).join('')}</section>`,
        )
        .join('')}</div><p class="foot">Tell us about allergies before you order.</p></main>`,
    }),
  );
  put(
    `${H}/index.html`,
    page({
      site: 'La Palma Kitchen',
      title: 'La Palma Kitchen',
      desc: 'Cooking over fire by the harbor.',
      head: biz,
      body: `<main><h1>La Palma Kitchen</h1><p class="when">Cooking over fire, by the harbor</p><p>We’re at 12 Quay Street, Port Ansel. Open Tuesday to Sunday from 5:30 PM. Call 555-0142 to book.</p><p><a href="/dinner">Dinner menu</a></p></main>`,
    }),
  );
  put(`${H}/robots.txt`, robots(H));
  put(`${H}/sitemap.xml`, sitemap(H, ['/', '/dinner']));
}

// ---------- The Daily Harbor, a newspaper
{
  const H = 'dailyharbor.example';
  put(`${H}/icon.svg`, icon('H', '#7a2230'));
  put(
    `${H}/bus.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 400"><rect width="960" height="400" fill="#24364a"/><circle cx="790" cy="84" r="30" fill="#f3e6bf"/><g fill="#1b2a3b"><rect x="40" y="120" width="120" height="180"/><rect x="180" y="80" width="90" height="220"/><rect x="660" y="140" width="140" height="160"/><rect x="830" y="100" width="90" height="200"/></g><rect y="300" width="960" height="100" fill="#101b27"/><rect x="300" y="170" width="350" height="150" rx="18" fill="#e2b33c"/><rect x="322" y="192" width="306" height="54" rx="6" fill="#fcefc4"/><circle cx="380" cy="322" r="26" fill="#0a0f15"/><circle cx="572" cy="322" r="26" fill="#0a0f15"/></svg>`,
  );
  put(
    `${H}/style.css`,
    `*{box-sizing:border-box}body{margin:0;color:#17181b;font:18px/1.65 "Instrument Sans","Helvetica Neue",Arial,sans-serif}a{color:inherit}header{border-bottom:2px solid #17181b;text-align:center;padding:16px}.mast{font-weight:700;font-size:28px;letter-spacing:-.02em;text-decoration:none}header nav{font-size:14px;margin-top:6px}header nav a{margin:0 10px;text-decoration:none}main{max-width:720px;margin:0 auto;padding:36px 24px 64px}h1{font-size:42px;line-height:1.12;font-weight:600;letter-spacing:-.025em;margin:0 0 14px}h2{font-size:24px;line-height:1.3;margin:36px 0 8px}.by{color:#6a6d73;font-size:15px;margin:0 0 20px}figure{margin:0 0 24px}figure img{width:100%;border-radius:4px;display:block}figcaption{color:#6a6d73;font-size:14px;margin-top:6px}aside{border-top:1px solid #dcdde0;margin-top:40px;padding-top:16px;font-size:15px}table{border-collapse:collapse;width:100%;font-size:16px}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid #dcdde0}footer{border-top:1px solid #dcdde0;padding:20px;text-align:center;font-size:14px;color:#6a6d73}@media (max-width:640px){h1{font-size:30px}body{font-size:17px}}`,
  );
  const top = `<header><a class="mast" href="/">The Daily Harbor</a><nav><a href="/">News</a><a href="/">Town</a><a href="/">Sea</a><a href="/">Opinion</a></nav></header>`;
  const foot = `<footer>The Daily Harbor, 3 Pier Road. <a href="/subscribe">Subscribe</a></footer>`;
  const more = `<aside><h2>Read next</h2><ul><li><a href="/tools-for-small-teams">Nine tools for small teams</a></li><li><a href="/night-buses">Night buses return to four city lines</a></li></ul></aside>`;
  const story = (p, t, by, date, nice, body, d) =>
    put(
      `${H}/${p}.html`,
      page({
        site: 'The Daily Harbor',
        title: `${t} | The Daily Harbor`,
        desc: d,
        head: `<meta property="og:type" content="article"><meta property="article:published_time" content="${date}">${ld({ '@type': 'NewsArticle', headline: t, datePublished: date, author: { '@type': 'Person', name: by } })}`,
        body: `${top}<main><article><h1>${t}</h1><p class="by">By <a href="/people">${by}</a> · <time datetime="${date}">${nice}</time></p>${body}</article>${more}</main>${foot}`,
      }),
    );
  story(
    'night-buses',
    'Night buses return to four city lines this spring',
    'Ines Marlow',
    '2026-12-14',
    'December 14, 2026',
    `<figure><img src="/bus.svg" alt="A yellow bus at night" width="960" height="400"><figcaption>A test run on Line 4 last week.</figcaption></figure><p>Buses will run every 30 minutes from midnight to 5 AM on four city lines, starting on March 6. The council voted 9 to 2 on Monday to bring back the service, which stopped in 2021.</p><p>Lines 1, 4, 7 and 12 will be the first to run at night. They pass the hospital, the port and both train stations, where most people who work late start or end their trip.</p><h2>What it will cost</h2><p>A night ticket costs $2.80, the same as during the day. Monthly passes will work at night too. The city has set aside $1.9 million for the first year.</p><blockquote>“I finish at two in the morning and walk for fifty minutes. This changes my week,” said Dario Feld, a nurse at Harbor General.</blockquote><h2>What happens next</h2><p>The city is hiring 34 drivers and will put new lights at 61 stops before March. If at least 1,200 people ride each night by the autumn, two more lines will follow.</p><p>The full timetable will be published on February 10.</p>`,
    'Four bus lines will run all night from March 6.',
  );
  story(
    'tools-for-small-teams',
    'Nine tools for small teams',
    'Per Aldous',
    '2026-11-12',
    'November 12, 2026',
    `<p>We asked forty small companies which tools they pay for and would pay for again. Nine came up more than once.</p><h2>For answering customers</h2><p>Brightdesk was the favorite. Brightdesk’s Team plan is $24 a month and covers up to 20 people, so it costs little per person. Two companies said they wished it had a better phone app.</p><h2>For meetings</h2><p>Tallyroom turns notes into tasks. Its Group plan is $3 a person each month, with a 14 day free trial.</p><h2>For work outside</h2><p>Fieldnest does schedules and job sheets. Its Crew plan is $4 a person and is billed yearly.</p>`,
    'Forty companies told us what they pay for.',
  );
  put(
    `${H}/index.html`,
    page({
      site: 'The Daily Harbor',
      title: 'The Daily Harbor',
      desc: 'News from the port.',
      head: ld({ '@type': 'NewsMediaOrganization', name: 'The Daily Harbor', url: `https://${H}/` }),
      body: `${top}<main>${more}</main>${foot}`,
    }),
  );
  put(`${H}/robots.txt`, robots(H));
  put(`${H}/sitemap.xml`, sitemap(H, ['/', '/night-buses', '/tools-for-small-teams']));
}

// ---------- Quillkit, a guide
{
  const H = 'quillkit.example';
  put(`${H}/icon.svg`, icon('q', '#5b616b'));
  put(
    `${H}/style.css`,
    `:root{--fg:#17181b;--fg-2:#4b5059;--line:#e8e9ec;--code:#15171b}*{box-sizing:border-box}body{margin:0;color:var(--fg);font:16px/1.65 Inter,"Helvetica Neue",Arial,sans-serif}a{color:inherit;text-decoration:none}header{border-bottom:1px solid var(--line);padding:16px 28px;font-weight:600}.wrap{display:grid;grid-template-columns:220px 1fr;max-width:1080px;margin:0 auto}.side{padding:28px;font-size:14px;color:var(--fg-2)}.side a{display:block;padding:5px 0}main{padding:28px 28px 64px;max-width:720px}h1{font-size:34px;line-height:1.2;letter-spacing:-.02em;font-weight:600;margin:0 0 12px}h2{font-size:21px;margin:32px 0 8px}p,li{color:var(--fg-2)}pre{background:var(--code);color:#d8dce3;border-radius:8px;padding:16px;font:14px/1.7 "Geist Mono",Menlo,monospace;overflow:auto}code{font-family:"Geist Mono",Menlo,monospace}@media (max-width:720px){.wrap{grid-template-columns:1fr}.side{display:none}}`,
  );
  const D = [
    [
      'start',
      'Your first five minutes',
      `<p>Install the app, open a blank note and start typing. Everything saves by itself, so there is no save button to look for.</p><h2>Make a note</h2><pre><code>quillkit new "Hello"\nquillkit open</code></pre><p>The note opens in the editor. Close the window whenever you like. Your words are already saved.</p><h2>Share a note</h2><ol><li>Open the note.</li><li>Press the share button.</li><li>Pick who can see it.</li></ol><p>People you share with can read the note without an account. They need one to make changes.</p>`,
    ],
    [
      'install',
      'Install',
      `<p>Quillkit runs on Mac, Windows and Linux.</p><pre><code>curl -L quillkit.example/get | sh</code></pre><p>It needs about 90 MB of space.</p>`,
    ],
    [
      'sharing',
      'Sharing',
      '<p>A shared note has its own link. Turn the link off at any time and nobody can open it any more.</p><h2>Who can do what</h2><table><thead><tr><th>Role</th><th>Read</th><th>Comment</th><th>Edit</th></tr></thead><tbody><tr><td>Reader</td><td>Yes</td><td>No</td><td>No</td></tr><tr><td>Reviewer</td><td>Yes</td><td>Yes</td><td>No</td></tr><tr><td>Writer</td><td>Yes</td><td>Yes</td><td>Yes</td></tr></tbody></table>',
    ],
    [
      'shortcuts',
      'Shortcuts',
      '<p>Hold the command key to see every shortcut on the screen.</p><ul><li>New note: Command N</li><li>Find: Command F</li><li>Share: Command Shift S</li></ul>',
    ],
    [
      'backups',
      'Backups',
      '<p>Quillkit keeps a copy of every note for 30 days. To get an old version back, open the note and choose History.</p><p>You can also save everything to a folder of your own once a day.</p>',
    ],
  ];
  for (const [i, [p, t, b]] of D.entries())
    put(
      `${H}/docs/${p}.html`,
      page({
        site: 'Quillkit',
        title: `${t} | Quillkit guides`,
        desc: `${t} with Quillkit.`,
        body: `<header><a href="/docs/start">quillkit guides</a></header><div class="wrap"><nav class="side">${D.map(([q, n]) => `<a href="/docs/${q}">${n}</a>`).join('')}</nav><main><h1>${t}</h1>${b}${D[i + 1] ? `<p><a href="/docs/${D[i + 1][0]}">Next: ${D[i + 1][1]}</a></p>` : ''}</main></div>`,
      }),
    );
  put(`${H}/robots.txt`, robots(H));
  put(
    `${H}/sitemap.xml`,
    sitemap(
      H,
      D.map(([p]) => `/docs/${p}`),
    ),
  );
}

// ---------- Fern Market, a shop that only fills in inside a browser
{
  const H = 'fernmarket.example';
  put(`${H}/icon.svg`, icon('f', '#3f7d4e'));
  const names = [
    'Boston fern',
    'Snake plant',
    'Peace lily',
    'Rubber plant',
    'Pothos',
    'Monstera',
    'ZZ plant',
    'Spider plant',
    'Aloe',
    'Jade plant',
    'Bird of paradise',
    'String of pearls',
    'Parlor palm',
    'Calathea',
    'Philodendron',
    'Prayer plant',
    'Croton',
    'Dracaena',
  ];
  const api = (n) => ({
    products: names
      .slice((n - 1) * 6, n * 6)
      .map((x, i) => ({
        id: (n - 1) * 6 + i + 1,
        name: x,
        price: 14 + ((((n - 1) * 6 + i) * 7) % 40),
        light: ['Low light', 'Bright light', 'Some shade'][i % 3],
        left: (i * 5) % 11,
      })),
    next: n < 3,
    session_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzYW1wbGUifQ.c2FtcGxlLXNpZ25hdHVyZQ',
    customer_email: 'someone@fernmarket.example',
  });
  for (const n of [1, 2, 3]) put(`${H}/api/plants-${n}.json`, JSON.stringify(api(n)));
  put(
    `${H}/style.css`,
    `body{margin:0;font:16px/1.5 "Helvetica Neue",Arial,sans-serif;color:#1c2a20;background:#fff}header{padding:18px 40px;border-bottom:1px solid #dfe7e0;font-weight:700;color:#3f7d4e;font-size:20px}main{max-width:960px;margin:0 auto;padding:32px 24px}h1{font-size:32px;margin:0 0 20px}.plants{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;list-style:none;padding:0}.plant{border:1px solid #dfe7e0;border-radius:10px;padding:18px}.plant-name{font-size:17px;font-weight:600;margin:0}.plant-price{margin:4px 0}.plant-light{color:#5c6f61;font-size:14px;margin:0}button{background:#3f7d4e;color:#fff;border:0;border-radius:8px;padding:12px 20px;font-size:15px;cursor:pointer}@media (max-width:640px){.plants{grid-template-columns:1fr 1fr}}`,
  );
  put(
    `${H}/app.js`,
    `let page=0;const root=document.getElementById('app');root.innerHTML='<header>Fern Market</header><main><h1>All plants</h1><ul class="plants"></ul><button id="more">Show more plants</button></main>';const list=root.querySelector('.plants'),more=root.querySelector('#more');async function load(){page++;const r=await fetch('/api/plants-'+page+'.json');const d=await r.json();for(const p of d.products){const li=document.createElement('li');li.className='plant';li.innerHTML='<h2 class="plant-name"></h2><p class="plant-price"></p><p class="plant-light"></p>';li.children[0].textContent=p.name;li.children[1].textContent='$'+p.price;li.children[2].textContent=p.light;list.append(li)}if(!d.next)more.remove()}more.onclick=load;load();`,
  );
  put(
    `${H}/index.html`,
    page({
      site: 'Fern Market',
      title: 'All plants | Fern Market',
      desc: 'House plants, delivered.',
      body: '<div id="app"></div><noscript>You need to enable JavaScript to see the plants.</noscript><script src="/app.js"></script>',
    }),
  );
  put(`${H}/robots.txt`, robots(H));
  put(`${H}/sitemap.xml`, sitemap(H, ['/']));
}

// ---------- North Pier, a timetable
{
  const H = 'northpier.example';
  put(`${H}/icon.svg`, icon('n', '#2c5d8f'));
  const T = [
    ['06:10', '06:55', 'Skarv', '$8.50'],
    ['07:40', '08:25', 'Tern', '$8.50'],
    ['09:15', '10:00', 'Skarv', '$6.00'],
    ['11:30', '12:15', 'Tern', '$6.00'],
    ['14:00', '14:45', 'Skarv', '$6.00'],
    ['16:20', '17:05', 'Tern', '$8.50'],
    ['17:50', '18:35', 'Skarv', '$8.50'],
    ['20:30', '21:15', 'Tern', '$6.00'],
  ];
  put(
    `${H}/style.css`,
    `body{margin:0;font:16px/1.5 "Helvetica Neue",Arial,sans-serif;color:#14222f}header{background:#2c5d8f;color:#fff;padding:18px 32px;font-weight:700}main{max-width:820px;margin:0 auto;padding:32px 24px}h1{font-size:34px;margin:0 0 8px}table{border-collapse:collapse;width:100%;margin-top:20px}th,td{text-align:left;padding:11px 12px;border-bottom:1px solid #d5dee7}th{background:#eef3f8}`,
  );
  put(
    `${H}/timetable.html`,
    page({
      site: 'North Pier Ferries',
      title: 'Winter timetable | North Pier Ferries',
      desc: 'Ferries from North Pier to Selvik.',
      body: `<header>North Pier Ferries</header><main><h1>Winter timetable</h1><p>From North Pier to Selvik, every day until March 28.</p><table><caption>North Pier to Selvik</caption><thead><tr><th>Leaves</th><th>Arrives</th><th>Boat</th><th>Ticket</th></tr></thead><tbody>${T.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table><p><a href="/timetable.pdf">Timetable to print</a></p></main>`,
    }),
  );
  put(
    `${H}/index.html`,
    page({
      site: 'North Pier Ferries',
      title: 'North Pier Ferries',
      desc: 'Two boats, eight crossings a day.',
      body: `<header>North Pier Ferries</header><main><h1>Two boats, eight crossings a day</h1><p><a href="/timetable">Winter timetable</a></p></main>`,
    }),
  );
  put(`${H}/robots.txt`, robots(H));
  put(`${H}/sitemap.xml`, sitemap(H, ['/', '/timetable', '/timetable.pdf']));
}
console.log('Sample sites written');

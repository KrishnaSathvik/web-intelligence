import { useState } from 'react';
import { ArrowRight, Check, Copy, Download, Palette, RefreshCw, Trash2, Ellipsis, Scale } from 'lucide-react';
import { ago, api, changed, copyText, go, picture, post, setQuery, troubleOf, useData, useQuery, type Problem, mid } from '../lib.ts';
import { A, Btn, Card, Code, Empty, Fav, Field, Icon, Menu, Pick, say, Sorry, sure, Tabs, useMe, Wait, Wrong } from '../ui.tsx';
import { Screen } from '../shell.tsx';

export const BrandNew = () => {
  const q = useQuery();
  const [v, set] = useState(q.get('url') ?? '');
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  return (
    <Screen
      path={[
        ['Pages', '/pages'],
        ['Brands', '/pages?type=brands'],
      ]}
      title="Look up a brand"
    >
      <div className="wrap read">
        <h2 className="title" style={{ margin: '12px 0 6px' }}>
          Whose brand do you want to see?
        </h2>
        <p className="m" style={{ marginBottom: 18 }}>
          Give us their website. We’ll find the logo, colors, fonts, contact details and how they write.
        </p>
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!v.trim()) return;
            wait(true);
            fail(null);
            try {
              const r = await post('/brands', { url: v.trim() });
              changed();
              go(`/brands/${r.id}`);
            } catch (x) {
              fail(troubleOf(x));
            } finally {
              wait(false);
            }
          }}
        >
          <input
            className="input grow"
            value={v}
            onChange={(e) => set(e.target.value)}
            placeholder="example.com"
            aria-label="Their website"
            autoFocus
            autoCapitalize="off"
            spellCheck={false}
          />
          <Btn kind="main" type="submit" after={ArrowRight} busy={busy}>
            Look it up
          </Btn>
        </form>
        <p className="m s" style={{ marginTop: 8 }}>
          {busy ? 'Reading the home page and a few others…' : 'Up to 3 credits. Try ostrahome.example, it’s a free sample.'}
        </p>
        <div style={{ marginTop: 10 }}>
          <Wrong p={bad} />
        </div>
      </div>
    </Screen>
  );
};
const Swatch = ({ c, sub }: { c: any; sub?: string }) => (
  <button
    type="button"
    className="color"
    onClick={async () => {
      await copyText(c.hex);
      say(`${c.hex} copied`);
    }}
    title="Copy"
  >
    <i style={{ background: c.hex }} />
    <span className="b cut" style={{ display: 'block' }}>
      {c.name}
    </span>
    <span className="m s">{c.hex}</span>
    {(sub ?? c.role) && (
      <span className="m s" style={{ display: 'block' }}>
        {sub ?? c.role}
      </span>
    )}
  </button>
);
const Logo = ({ l, dark }: { l: any; dark?: boolean }) => (
  <figure>
    <div className={`logo ${dark ? 'dark' : ''}`}>
      <img src={l.svg ? `data:image/svg+xml;utf8,${encodeURIComponent(l.svg)}` : picture(l.url)} alt={l.alt} />
    </div>
    <figcaption className="m s" style={{ marginTop: 6 }}>
      {l.kind}
    </figcaption>
  </figure>
);
const light = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 160;
};
const Head = ({ k, tab, children }: { k: any; tab: string; children: any }) => {
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  return (
    <Screen
      path={[
        ['Pages', '/pages'],
        ['Brands', '/pages?type=brands'],
      ]}
      title={k.name}
      icon={<Fav host={k.host} icon={k.brand.icon} s={20} />}
      acts={
        <>
          {edit && (
            <Btn
              i={RefreshCw}
              onClick={async () => {
                await post('/brands', { url: k.url, fresh: true });
                changed();
                say('Up to date');
              }}
            >
              Update
            </Btn>
          )}
          <Menu
            label="More"
            i={Ellipsis}
            list={[
              { name: 'Compare with another brand', i: Scale, to: `/brands/compare?a=${k.id}` },
              edit && {
                name: 'Delete',
                i: Trash2,
                bad: true,
                do: async () => {
                  if (await sure('Delete this brand?', '')) {
                    await api('DELETE', `/brands/${k.id}`);
                    changed();
                    go('/pages?type=brands');
                  }
                },
              },
            ]}
          />
          <Btn kind="main" i={Download} href={`/api/brands/${k.id}/export?as=zip`} save>
            Export all
          </Btn>
        </>
      }
    >
      <div className="wrap">
        <Tabs
          list={[
            { id: 'brand', name: 'Brand' },
            { id: 'design', name: 'Design system' },
            { id: 'export', name: 'Use it' },
          ]}
          on={tab}
          set={(t) => go(`/brands/${k.id}${t === 'brand' ? '' : `/${t}`}`)}
          right={`Read ${mid(ago(k.at))}`}
        />
        <div style={{ paddingTop: 22 }}>{children}</div>
      </div>
    </Screen>
  );
};
export const BrandScreen = ({ id, tab = 'brand' }: { id: string; tab?: string }) => {
  const { data: k, problem } = useData(`/brands/${id}`);
  if (problem)
    return (
      <Screen path={[['Brands', '/pages?type=brands']]} title="Not here">
        <Sorry p={problem} />
      </Screen>
    );
  if (!k)
    return (
      <Screen title="Opening…">
        <div className="wrap">
          <Wait tall />
        </div>
      </Screen>
    );
  const b = k.brand;
  if (tab === 'design')
    return (
      <Head k={k} tab={tab}>
        <Design k={k} />
      </Head>
    );
  if (tab === 'export')
    return (
      <Head k={k} tab={tab}>
        <Export k={k} />
      </Head>
    );
  return (
    <Head k={k} tab={tab}>
      <div className="cols c2">
        <div className="stack" style={{ gap: 20 }}>
          <Card>
            <p className="title">{b.name}</p>
            {b.tagline && (
              <p className="lead" style={{ marginTop: 4 }}>
                {b.tagline}
              </p>
            )}
            {b.description && (
              <p className="m" style={{ marginTop: 8 }}>
                {b.description}
              </p>
            )}
          </Card>
          {b.logos.length > 0 && (
            <Card title="Logo">
              <div className="cols c3">
                {b.logos.slice(0, 5).map((l: any, i: number) => (
                  <Logo key={i} l={l} />
                ))}
                {b.logos.length < 3 && b.logos[0] && <Logo l={{ ...b.logos[0], kind: 'On a dark background' }} dark />}
              </div>
            </Card>
          )}
          <Card title="Colors">
            <div className="colors">
              {b.colors.map((c: any) => (
                <Swatch key={c.hex} c={c} />
              ))}
            </div>
          </Card>
          {b.images.length > 0 && (
            <Card title="Pictures they use">
              <div className="photos">
                {b.images.slice(0, 8).map((i: any) => (
                  <img
                    key={i.url}
                    src={picture(i.url)}
                    alt={i.alt}
                    loading="lazy"
                    onError={(e) => (e.currentTarget.style.display = 'none')}
                  />
                ))}
              </div>
            </Card>
          )}
        </div>
        <div className="stack" style={{ gap: 20 }}>
          <Card title="Fonts">
            {b.fonts.length ? (
              b.fonts.map((f: any) => (
                <div key={f.family} style={{ padding: '6px 0 12px' }}>
                  <p style={{ fontFamily: `"${f.family}", sans-serif`, fontSize: 26, lineHeight: '34px' }}>{f.family}</p>
                  <p className="m s">{f.uses}</p>
                </div>
              ))
            ) : (
              <p className="m">They use whatever font your device has.</p>
            )}
          </Card>
          {b.voice.length > 0 && (
            <Card title="How they write">
              {b.voice.map((v: any) => (
                <div key={v.label} className="between" style={{ padding: '6px 0' }}>
                  <span className="m">{v.label}</span>
                  <span className="end">{v.value}</span>
                </div>
              ))}
              {b.quotes.length > 0 && (
                <div style={{ borderTop: '1px solid var(--line)', marginTop: 10, paddingTop: 12 }}>
                  {b.quotes.slice(0, 3).map((q: string) => (
                    <p key={q} style={{ marginBottom: 6 }}>
                      “{q}”
                    </p>
                  ))}
                </div>
              )}
            </Card>
          )}
          {b.offers.length > 0 && (
            <Card title="What they offer">
              <p>{b.offers.join(', ')}</p>
            </Card>
          )}
          {(b.contact.length > 0 || b.places.length > 0) && (
            <Card title="Contact">
              {b.contact.map((c: any) => (
                <div key={c.label + c.value} className="between" style={{ padding: '5px 0' }}>
                  <span className="m">{c.label}</span>
                  <span className="cut">{c.value}</span>
                </div>
              ))}
              {b.places.map((p: string) => (
                <p key={p} style={{ padding: '5px 0' }}>
                  {p}
                </p>
              ))}
            </Card>
          )}
          {b.social.length > 0 && (
            <Card title="Where else they are">
              <div className="row wrap" style={{ gap: 8 }}>
                {b.social.map((s: any) => (
                  <a key={s.name} className="chip" href={s.url} target="_blank" rel="noreferrer noopener">
                    {s.name}
                  </a>
                ))}
              </div>
            </Card>
          )}
          {b.missing.length > 0 && <p className="m">We couldn’t find {b.missing.join(', ').replace(/, ([^,]*)$/, ' or $1')}.</p>}
        </div>
      </div>
    </Head>
  );
};
const Design = ({ k }: { k: any }) => {
  const d = k.design;
  return (
    <div className="stack" style={{ gap: 20 }}>
      <p className="m" style={{ maxWidth: 640 }}>
        Worked out from the site’s own style files. Use it to understand their system or stay close to your own brand, not to copy someone
        else’s.
      </p>
      <Card title="Colors">
        <div className="colors">
          {d.colors.map((c: any) => (
            <Swatch key={c.hex} c={c} />
          ))}
        </div>
        {d.gradients.length > 0 && (
          <div className="colors" style={{ marginTop: 16 }}>
            {d.gradients.slice(0, 4).map((g: string) => (
              <div key={g} className="color">
                <i style={{ background: g }} />
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card title="Type">
        {d.type.map((t: any) => (
          <div
            key={t.role}
            className="between"
            style={{ padding: '10px 0', borderBottom: '1px solid var(--line)', alignItems: 'baseline' }}
          >
            <span
              className="cut"
              style={{
                fontFamily: `"${t.family}", sans-serif`,
                fontSize: Math.min(t.size, 44),
                lineHeight: 1.25,
                fontWeight: t.weight,
                letterSpacing: t.spacing,
              }}
            >
              {t.sample?.slice(0, 48) || t.role}
            </span>
            <span className="m s end nw">
              {t.role}
              <br />
              {t.family}, {t.size}px{t.phone && t.phone !== t.size ? `, ${t.phone}px on phones` : ''}
            </span>
          </div>
        ))}
      </Card>
      <div className="cols half">
        <Card title="Spacing">
          {d.space.slice(0, 12).map((s: number) => (
            <div key={s} className="row" style={{ height: 24 }}>
              <span className="m s" style={{ width: 44 }}>
                {s}px
              </span>
              <i style={{ height: 10, width: Math.min(s * 2, 300), background: 'var(--bar)', borderRadius: 2 }} />
            </div>
          ))}
          {d.spaceBase > 0 && (
            <p className="m s" style={{ marginTop: 8 }}>
              Built on steps of {d.spaceBase}px.
            </p>
          )}
        </Card>
        <Card title="Corners and shadows">
          <div className="row wrap" style={{ gap: 14 }}>
            {d.radii.slice(0, 6).map((r: any) => (
              <div key={r.value} style={{ textAlign: 'center' }}>
                <i
                  style={{ display: 'block', width: 64, height: 64, border: '1.5px solid var(--bar)', borderRadius: Math.min(r.value, 32) }}
                />
                <span className="m s">{r.value >= 999 ? 'Round' : `${r.value}px`}</span>
              </div>
            ))}
            {!d.radii.length && <p className="m">Square corners everywhere.</p>}
          </div>
          <div className="row wrap" style={{ gap: 18, marginTop: 18 }}>
            {d.shadows.slice(0, 4).map((s: string) => (
              <i key={s} title={s} style={{ width: 84, height: 60, borderRadius: 10, background: '#fff', boxShadow: s }} />
            ))}
            {!d.shadows.length && <p className="m s">No shadows. They use lines instead.</p>}
          </div>
        </Card>
      </div>
      {d.parts.length > 0 && (
        <Card title="Pieces">
          <div className="cols c3">
            {d.parts.slice(0, 9).map((p: any) => (
              <div key={p.name} style={{ border: '1px solid var(--line)', borderRadius: 10, overflow: 'hidden' }}>
                <div
                  style={{
                    display: 'grid',
                    placeItems: 'center',
                    minHeight: 104,
                    background:
                      light(p.look.background ?? p.look['background-color'] ?? '#ffffff') && /#fff|white/i.test(p.look.color ?? '')
                        ? '#17181b'
                        : (d.colors[0]?.hex ?? '#fff'),
                    padding: 16,
                  }}
                >
                  <Piece p={p} d={d} />
                </div>
                <div style={{ padding: '10px 14px 14px' }}>
                  <p className="b">{p.name}</p>
                  <p className="m s">
                    Used {p.count === 1 ? 'once' : `${p.count} times`} here{p.hover ? '. Changes when you point at it' : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
      <div className="cols half">
        <Card title="Easy to read?">
          {(k.checks ?? []).slice(0, 6).map((c: any, i: number) => (
            <div key={i} className="row" style={{ padding: '7px 0' }}>
              <span
                style={{
                  background: c.on,
                  color: c.text,
                  border: '1px solid var(--line)',
                  borderRadius: 6,
                  padding: '3px 10px',
                  fontWeight: 500,
                }}
              >
                Aa
              </span>
              <span className="grow">{c.where}</span>
              <span className={c.ok ? 'm s nw' : 'warn s nw'}>
                {c.ok ? 'Easy to read' : 'Hard to read'}, {c.ratio} to 1
              </span>
            </div>
          ))}
        </Card>
        <Card title="Layout">
          {[
            ['Widest content', d.containers.length ? d.containers.map((c: number) => `${c}px`).join(', ') : 'Full width'],
            ['Layout changes at', d.breakpoints.length ? d.breakpoints.map((c: number) => `${c}px`).join(', ') : 'It doesn’t change'],
            ['Dark version', d.dark ? 'Yes' : 'No'],
            ['Lines', d.borders.slice(0, 2).join(', ') || 'None'],
          ].map(([a, b]) => (
            <div key={a} className="between" style={{ padding: '7px 0' }}>
              <span className="m">{a}</span>
              <span className="end">{b}</span>
            </div>
          ))}
          {d.notes.length > 0 && (
            <div style={{ borderTop: '1px solid var(--line)', marginTop: 8, paddingTop: 10 }}>
              {d.notes.map((n: string) => (
                <p key={n} className="m">
                  {n}
                </p>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
const OK =
  /^(background|background-color|color|border|border-radius|padding|font-size|font-weight|font-family|box-shadow|letter-spacing|text-transform|height|border-color|border-width|border-style|border-bottom|text-decoration)$/;
const Piece = ({ p, d }: { p: any; d: any }) => {
  const st = Object.fromEntries(
    Object.entries(p.look)
      .filter(([k]) => OK.test(k))
      .map(([k, v]) => [k.replace(/-([a-z])/g, (_m, c) => c.toUpperCase()), String(v)]),
  ) as any;
  if (/url\(/i.test(JSON.stringify(st))) return null;
  const n = p.name.toLowerCase();
  const text = /button/.test(n)
    ? 'Button'
    : /field|input/.test(n)
      ? 'Type here'
      : /link/.test(n)
        ? 'A link'
        : /label|tag|badge/.test(n)
          ? 'New'
          : /nav|menu|bar/.test(n)
            ? 'Home   About'
            : 'A card';
  return (
    <span
      style={{
        display: 'inline-block',
        color: d.colors[1]?.hex,
        fontFamily: `"${d.fonts[0]?.family}", sans-serif`,
        whiteSpace: 'pre',
        maxWidth: '100%',
        overflow: 'hidden',
        ...st,
        height: undefined,
      }}
    >
      {text}
    </span>
  );
};
const Export = ({ k }: { k: any }) => {
  const q = useQuery();
  const as = q.get('as') ?? 'design-md';
  const { data: t } = useData(`/brands/${k.id}/export?as=${as}`);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 300px) minmax(0, 1fr)', gap: 20 }} className="exp">
      <div className="stack tight">
        {k.formats.map((f: any) => (
          <button
            key={f.id}
            type="button"
            className="card pad"
            aria-pressed={f.id === as}
            style={{
              padding: '12px 14px',
              borderColor: f.id === as ? 'var(--acc)' : undefined,
              background: f.id === as ? 'var(--tint)' : undefined,
            }}
            onClick={() => setQuery({ as: f.id })}
          >
            <span className="b">{f.name}</span>
            <span className="m s" style={{ display: 'block' }}>
              {f.about}
            </span>
          </button>
        ))}
      </div>
      <div>
        {!t ? (
          <Wait rows={10} />
        ) : (
          <>
            <Code title={t.file} text={t.text} max={640} />
            <div className="row" style={{ marginTop: 12 }}>
              <Btn
                kind="line"
                i={Copy}
                onClick={async () => {
                  await copyText(t.text);
                  say('Copied');
                }}
              >
                Copy
              </Btn>
              <Btn i={Download} href={`/api/brands/${k.id}/export?as=${as}&save=1`} save>
                Save file
              </Btn>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const BrandCompare = () => {
  const q = useQuery();
  const { data: l } = useData<any[]>('/brands');
  const a = q.get('a') ?? l?.[0]?.id,
    b = q.get('b') ?? l?.find((x) => x.id !== a)?.id;
  const { data: A_ } = useData(a ? `/brands/${a}` : null);
  const { data: B_ } = useData(b ? `/brands/${b}` : null);
  const side = (id: string | undefined, key: string) => (
    <Field label={key === 'a' ? 'First' : 'Second'}>
      {(i) => (
        <Pick
          id={i}
          value={id ?? ''}
          set={(v) => setQuery({ [key]: v })}
          list={[...(id ? [] : [{ id: '', name: 'Choose one' }]), ...(l ?? []).map((x) => ({ id: x.id, name: x.name }))]}
        />
      )}
    </Field>
  );
  const rows: [string, (k: any) => any][] = [
    [
      'Colors',
      (k) => (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {k.design.colors.slice(0, 6).map((c: any) => (
            <i
              key={c.hex}
              title={`${c.name}, ${c.hex}`}
              style={{ width: 34, height: 34, borderRadius: 8, background: c.hex, border: '1px solid rgba(128,128,128,.3)' }}
            />
          ))}
        </div>
      ),
    ],
    [
      'Main color',
      (k) => {
        const c = k.design.colors.find((x: any) => /Main buttons|Accent/.test(x.role));
        return c ? `${c.name}, ${c.hex}` : 'None stands out';
      },
    ],
    [
      'Fonts',
      (k) =>
        k.design.fonts
          .slice(0, 2)
          .map((f: any) => f.family)
          .join(', ') || 'Device font',
    ],
    ['Biggest title', (k) => (k.design.type[0] ? `${k.design.type[0].size}px` : 'Unknown')],
    [
      'Reading text',
      (k) => {
        const t = k.design.type.find((x: any) => /Reading/.test(x.role));
        return t ? `${t.size}px` : 'Unknown';
      },
    ],
    [
      'Corners',
      (k) =>
        k.design.radii.length
          ? k.design.radii
              .slice(0, 3)
              .map((r: any) => (r.value >= 999 ? 'Round' : `${r.value}px`))
              .join(', ')
          : 'Square',
    ],
    ['Shadows', (k) => (k.design.shadows.length ? 'Yes' : 'No')],
    ['Sentences', (k) => k.brand.voice.find((v: any) => v.label === 'Sentences')?.value ?? 'Not enough text'],
    ['Words', (k) => k.brand.voice.find((v: any) => v.label === 'Words')?.value ?? 'Not enough text'],
    ['Tagline', (k) => k.brand.tagline || 'None'],
    ['Dark version', (k) => (k.design.dark ? 'Yes' : 'No')],
  ];
  return (
    <Screen
      path={[
        ['Pages', '/pages'],
        ['Brands', '/pages?type=brands'],
      ]}
      title="Compare two brands"
    >
      <div className="wrap mid">
        {!l ? (
          <Wait tall />
        ) : l.length < 2 ? (
          <Empty
            i={Palette}
            title="You need two brands to compare"
            action={
              <Btn kind="main" to="/brands/new">
                Look up a brand
              </Btn>
            }
          >
            Look up one more and you can see them side by side.
          </Empty>
        ) : (
          <>
            <div className="cols half" style={{ marginBottom: 20 }}>
              {side(a, 'a')}
              {side(b, 'b')}
            </div>
            {!A_ || !B_ ? (
              <Wait tall />
            ) : (
              <Card pad={false}>
                <div className="diff">
                  <div>
                    <span />
                    <span className="row">
                      <Fav host={A_.host} icon={A_.brand.icon} />
                      <A to={`/brands/${A_.id}`}>
                        <b className="b">{A_.name}</b>
                      </A>
                    </span>
                    <span className="row">
                      <Fav host={B_.host} icon={B_.brand.icon} />
                      <A to={`/brands/${B_.id}`}>
                        <b className="b">{B_.name}</b>
                      </A>
                    </span>
                  </div>
                  {rows.map(([n, f]) => (
                    <div key={n}>
                      <span className="m">{n}</span>
                      <span>{f(A_)}</span>
                      <span>{f(B_)}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </Screen>
  );
};
void Check;
void Icon;

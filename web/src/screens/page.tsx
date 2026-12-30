import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AlignLeft,
  Bell,
  Building2,
  Calendar,
  Camera,
  CircleSlash,
  Clock,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  Hash,
  History,
  KeyRound,
  Layers,
  LineChart,
  Scale,
  Upload,
  ListChecks,
  Lock,
  MapPin,
  MousePointerClick,
  PackageCheck,
  Palette,
  Phone,
  Plus,
  RefreshCw,
  Ruler,
  Star,
  Tag,
  Trash2,
  Truck,
  Type,
  User,
} from 'lucide-react';
import {
  ago,
  calm,
  changed,
  copyText,
  fresh,
  go,
  host,
  many,
  num,
  pathOf,
  picture,
  post,
  api,
  setQuery,
  size,
  troubleOf,
  useData,
  useQuery,
  get,
  mid,
} from '../lib.ts';
import {
  A,
  Btn,
  Card,
  Code,
  copy,
  CopyBtn,
  Dialog,
  Empty,
  Fav,
  Icon,
  Menu,
  Pick,
  Reading,
  say,
  Seg,
  Sorry,
  sure,
  Tabs,
  Thumb,
  Tick,
  Tile,
  useMe,
  Wait,
} from '../ui.tsx';
import { Head, NewCollection, Screen } from '../shell.tsx';
import { Frame, type Spot } from '../frame.tsx';
import { Thread } from '../visuals.tsx';

const ICONS: [RegExp, any][] = [
  [/^(name|title)$/, Type],
  [/price|save|cost|pay|discount/, Tag],
  [/color/, Palette],
  [/stock|avail/, PackageCheck],
  [/deliver|ship/, Truck],
  [/rating|review/, Star],
  [/size|dimension|holds/, Ruler],
  [/made|material|category|brand/, Layers],
  [/publish|date|posted|when|start|end/, Calendar],
  [/length|time|hours|cook|prep/, Clock],
  [/author|written|by|company|employer|sold/, User],
  [/place|address|location/, MapPin],
  [/phone/, Phone],
  [/number|sku/, Hash],
  [/site|business/, Building2],
];
const iconOf = (k: string) => ICONS.find(([r]) => r.test(k))?.[1] ?? AlignLeft;
const SWATCH: Record<string, string> = {
  clay: '#C24A2B',
  sage: '#8C9A78',
  bone: '#E9E0CC',
  ink: '#22252B',
  smoke: '#8D9296',
  mustard: '#D3A02F',
  brass: '#B8923F',
  white: '#ffffff',
  black: '#17181b',
  red: '#C4402F',
  blue: '#3B62B0',
  green: '#4C8A5B',
  grey: '#8a8f98',
  gray: '#8a8f98',
  oak: '#C39B6A',
  walnut: '#6B4A32',
  pink: '#E6A4B4',
  yellow: '#E8C547',
  orange: '#E07B39',
  brown: '#7A5236',
  navy: '#22304F',
  beige: '#E4D8C2',
  cream: '#F4ECD8',
  silver: '#C5C8CC',
  gold: '#C9A24B',
  purple: '#7A5AA6',
  teal: '#0C6F70',
};
const Colors = ({ v }: { v: string }) => (
  <>
    {v.split(', ').map((c) => {
      const k = c
        .toLowerCase()
        .split(' ')
        .find((w) => SWATCH[w]);
      return (
        <span key={c} className="swatch">
          {k && <i style={{ background: SWATCH[k] }} />}
          {c}
        </span>
      );
    })}
  </>
);
export const Details = ({ d, on, pick }: { d: any[]; on?: string | null; pick?: (x: any) => void }) => (
  <div>
    {d.map((x, i) => (
      <div
        key={x.key}
        role={pick ? 'button' : undefined}
        tabIndex={pick ? 0 : undefined}
        aria-pressed={pick ? on === x.key : undefined}
        className={`kv ${on === x.key ? 'on' : ''}`}
        style={{ cursor: pick ? 'pointer' : undefined, '--n': i } as CSSProperties}
        onClick={() => pick?.(x)}
        onKeyDown={(e) => {
          if (pick && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            pick(x);
          }
        }}
      >
        <span className="k">
          <Icon i={iconOf(x.key)} />
          <span className="cut">{x.label}</span>
        </span>
        <span className="v">
          {x.key === 'colors' ? <Colors v={x.value} /> : x.value}
          {x.sure === 'unsure' && <span className="warn s"> Check this one</span>}
        </span>
        <span className="o">
          {on === x.key &&
            (x.source?.el
              ? 'Marked on the page'
              : x.source?.from === 'page data'
                ? 'From the page’s own data'
                : x.source?.from === 'worked out'
                  ? 'Worked out from the page'
                  : '')}
          <CopyBtn text={x.value} label={`Copy ${x.label.toLowerCase()}`} />
        </span>
      </div>
    ))}
  </div>
);
/** Many of the same thing on one page, as a table. */
export const Rows = ({ r, on, pick, max = 300 }: { r: any; on?: string | null; pick?: (row: any) => void; max?: number }) => {
  const cols = r.columns.filter((c: any) => c.type !== 'image');
  const pic = r.columns.some((c: any) => c.type === 'image') || r.rows.some((x: any) => x.image);
  return (
    <div className="scroll">
      <table className="grid sticky">
        <thead>
          <tr>
            {cols.map((c: any) => (
              <th key={c.key} className={c.type === 'price' || c.type === 'number' ? 'num' : ''}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {r.rows.slice(0, max).map((x: any, i: number) => (
            <tr key={i} className={`${pick ? 'go' : ''} ${on === x.el ? 'on' : ''}`} onClick={() => pick?.(x)}>
              {cols.map((c: any, j: number) => (
                <td key={c.key} className={c.type === 'price' || c.type === 'number' ? 'num nw' : ''}>
                  {j === 0 ? (
                    <span className="row">
                      {pic && x.image && (
                        <img
                          src={picture(x.image)}
                          alt=""
                          loading="lazy"
                          style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'cover' }}
                          onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
                        />
                      )}
                      <b className="b">{x.values[c.key]}</b>
                    </span>
                  ) : c.type === 'list' ? (
                    <span className="prompt m">{x.values[c.key]}</span>
                  ) : (
                    (x.values[c.key] ?? <span aria-label="The page doesn’t say" />)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
const Grid = ({ t, max = 200 }: { t: any; max?: number }) => (
  <div className="scroll">
    <table className="grid">
      <thead>
        <tr>
          {t.head.map((h: string, i: number) => (
            <th key={i}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {t.rows.slice(0, max).map((r: string[], i: number) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    {t.rows.length > max && (
      <p className="m s" style={{ padding: '12px 0' }}>
        Showing {max} of {num(t.rows.length)} rows. Export to get all of them.
      </p>
    )}
  </div>
);

export const samples = (o: { url: string; key?: string; path?: string; body?: any; method?: string }) => {
  const body = o.body ?? { url: 'https://…' };
  const js = JSON.stringify(body, null, 2);
  const u = `${o.url}/v1${o.path ?? '/read'}`;
  const k = o.key ?? 'YOUR_KEY';
  const has = (o.method ?? 'POST') === 'POST';
  const py = JSON.stringify(body, null, 4)
    .replace(/\btrue\b/g, 'True')
    .replace(/\bfalse\b/g, 'False')
    .replace(/\bnull\b/g, 'None');
  return {
    terminal: has
      ? `curl ${u} \\\n  -H "Authorization: Bearer ${k}" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(body).replace(/'/g, "'\\''")}'`
      : `curl ${o.method === 'GET' ? '' : `-X ${o.method} `}${u} \\\n  -H "Authorization: Bearer ${k}"`,
    python: `import requests\n\nanswer = requests.${(o.method ?? 'POST').toLowerCase()}(\n    "${u}",\n    headers={"Authorization": "Bearer ${k}"},${has ? `\n    json=${py.split('\n').join('\n    ')},` : ''}\n    timeout=120,\n)\nanswer.raise_for_status()\nprint(answer.json())`,
    javascript: `const answer = await fetch("${u}", {\n  method: "${o.method ?? 'POST'}",\n  headers: {\n    Authorization: "Bearer ${k}",\n    "Content-Type": "application/json",\n  },${has ? `\n  body: JSON.stringify(${js.split('\n').join('\n  ')}),` : ''}\n});\nif (!answer.ok) throw new Error(await answer.text());\nconsole.log(await answer.json());`,
  };
};
export const LANGS = [
  { id: 'terminal', name: 'Terminal' },
  { id: 'python', name: 'Python' },
  { id: 'javascript', name: 'JavaScript' },
];
const CodeTab = ({ id, url, plain }: { id: string; url: string; plain: any }) => {
  const me = useMe();
  const [l, set] = useState('terminal');
  const file = url.startsWith('file:');
  const s = samples({ url: me.url, body: { url } }) as any;
  return (
    <div className="stack" style={{ paddingTop: 14 }}>
      {file ? (
        <p className="m">This is what your own app would get for a file like this.</p>
      ) : (
        <>
          <p className="m">Get this page from your own app. It takes 1 credit each time.</p>
          <Seg label="Language" list={LANGS} on={l} set={set} />
          <Code title="Ask for the page" text={s[l]} />
        </>
      )}
      <Code title="The details, as data" text={JSON.stringify(plain, null, 2)} max={420} />
      {!file && (
        <p className="m">
          Looking for the data the site itself loads?{' '}
          <A to={`/pages/${id}/behind`} className="link">
            See behind the page
          </A>
        </p>
      )}
      {!file && me.user?.role === 'owner' && (
        <Card>
          <p className="b">You’ll need a key</p>
          <p className="m" style={{ margin: '2px 0 12px' }}>
            It tells us the request comes from you.
          </p>
          <Btn kind="line" i={KeyRound} to="/connect/keys?new=1">
            Make a key
          </Btn>
        </Card>
      )}
    </div>
  );
};

export const PageList = () => {
  const q = useQuery();
  const type = q.get('type') ?? '';
  const { data: d, problem, reload } = useData(`/pages?type=${type}`);
  const [sel, pick] = useState<Set<string>>(new Set());
  const [col, setCol] = useState(false);
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  const COLS = `${edit ? '22px ' : ''}minmax(0, 2.3fr) minmax(0, .9fr) minmax(0, 1.35fr) 104px`;
  const all = useMemo(() => [...sel], [sel]);
  const big = ['sites', 'collections', 'brands'].includes(type) ? type : '';
  const kinds = [
    { id: '', name: 'All' },
    { id: 'products', name: 'Products' },
    { id: 'files', name: 'Files' },
    { id: 'trouble', name: 'Couldn’t read' },
  ];
  const [add, setAdd] = useState(false);
  const turn = (x: string) => {
    pick(new Set());
    setQuery({ type: x || null });
  };
  return (
    <Screen
      title={big === 'collections' ? 'Collections' : big === 'brands' ? 'Brands' : big === 'sites' ? 'Sites and lists' : 'Pages'}
      soft={
        big === 'collections'
          ? 'kept together'
          : big === 'brands'
            ? 'and what they’re made of'
            : big === 'sites'
              ? 'read in one go'
              : 'you’ve read'
      }
      most="xl"
      acts={
        edit && (
          <Menu
            kind="main"
            label="Read something new"
            i={Plus}
            list={[
              { name: 'One page', i: FileText, to: '/?do=page', about: 'Or a file from your computer' },
              { name: 'Many links', i: ListChecks, to: '/bulk', about: 'The same details from each' },
              { name: 'A whole site', i: Layers, to: '/?do=site', about: 'See its pages first' },
              { name: 'A brand', i: Palette, to: '/?do=brand', about: 'Logo, colors and fonts' },
              { name: 'A collection', i: FolderPlus, do: () => setAdd(true), about: 'Pages about the same thing' },
            ]}
          >
            New
          </Menu>
        )
      }
    >
      {add && <NewCollection close={() => setAdd(false)} />}
      <Tabs
        list={[
          { id: '', name: 'Pages' },
          { id: 'sites', name: 'Sites and lists' },
          { id: 'collections', name: 'Collections' },
          { id: 'brands', name: 'Brands' },
        ]}
        on={big}
        set={turn}
        right={d && !big ? many(d.total, 'page') : ''}
      />
      {!big && (
        <div
          className="row"
          style={{ gap: 6, margin: '14px 0 6px', overflowX: 'auto', scrollbarWidth: 'none' }}
          role="group"
          aria-label="Show"
        >
          {kinds.map((k) => (
            <button key={k.id} type="button" className="chip" aria-pressed={type === k.id} onClick={() => turn(k.id)}>
              {k.name}
            </button>
          ))}
        </div>
      )}
      <div>
        {type === 'sites' ? (
          <Jobs />
        ) : type === 'collections' ? (
          <Sets add={edit ? () => setAdd(true) : undefined} />
        ) : type === 'brands' ? (
          <Kits />
        ) : problem ? (
          <Sorry p={problem} retry={reload} />
        ) : !d ? (
          <Wait tall />
        ) : !d.pages.length ? (
          <Empty
            i={FileText}
            title={
              type === 'trouble'
                ? 'Every page could be read'
                : type === 'products'
                  ? 'No products yet'
                  : type === 'files'
                    ? 'No files yet'
                    : 'No pages yet'
            }
            action={
              type !== 'trouble' && (
                <Btn kind="main" to="/">
                  Read a page
                </Btn>
              )
            }
          >
            {type === 'trouble'
              ? 'Pages that said no, or went missing, show up here.'
              : type === 'products'
                ? 'Read a product page and its price history starts here.'
                : type === 'files'
                  ? 'Drop a PDF, Word, PowerPoint, Excel or picture on Home.'
                  : 'Paste a link on Home and it’ll be kept here.'}
          </Empty>
        ) : (
          <>
            <div className="table" style={{ marginTop: 6 }}>
              <div className="tr th" style={{ gridTemplateColumns: COLS }}>
                {edit && (
                  <Tick
                    label="Select all"
                    on={sel.size > 0 && sel.size === d.pages.length}
                    set={(v) => pick(v ? new Set(d.pages.map((p: any) => p.id)) : new Set())}
                  />
                )}
                <span>Name</span>
                <span>What’s inside</span>
                <span>Needs a look</span>
                <span className="end">Last read</span>
              </div>
              {d.pages.map((p: any) => (
                <div
                  key={p.id}
                  className={`tr go ${sel.has(p.id) ? 'on' : ''}`}
                  style={{ gridTemplateColumns: COLS }}
                  onClick={() => go(`/pages/${p.id}`)}
                >
                  {edit && (
                    <span className="skip" onClick={(e) => e.stopPropagation()}>
                      <Tick
                        label={`Select ${p.title}`}
                        on={sel.has(p.id)}
                        set={(v) =>
                          pick((s) => {
                            const n = new Set(s);
                            if (v) n.add(p.id);
                            else n.delete(p.id);
                            return n;
                          })
                        }
                      />
                    </span>
                  )}
                  <span className="name">
                    <Thumb image={p.image} host={p.url.startsWith('file:') ? undefined : p.host} icon={p.icon} />
                    <div>
                      <A to={`/pages/${p.id}`} className="b cut">
                        <span className="cut" style={{ display: 'block' }}>
                          {p.title}
                        </span>
                      </A>
                      <div className="m cut">
                        {p.url.startsWith('file:') ? 'Your file' : p.host}
                        {p.sample ? ', sample' : ''}
                      </div>
                    </div>
                  </span>
                  <span className="under cut m">{p.inside}</span>
                  <span className="under cut">
                    {p.state === 'failed' ? (
                      <span className="status">
                        <i className="dot bad" />
                        {p.words?.title}
                      </span>
                    ) : p.note_level === 'change' ? (
                      <span className="status">
                        <i className="dot change" />
                        {p.note}
                      </span>
                    ) : null}
                  </span>
                  <span className="m end time nw">{ago(p.read_at)}</span>
                </div>
              ))}
            </div>
            {d.total > d.pages.length && (
              <p className="m s" style={{ marginTop: 14 }}>
                Showing the latest {d.pages.length} of {num(d.total)}. Search to find older ones.
              </p>
            )}
          </>
        )}
        {sel.size > 0 && (
          <div
            className="card row stickybar"
            style={{ position: 'sticky', bottom: 16, padding: '10px 12px 10px 22px', marginTop: 18, boxShadow: 'var(--float)', zIndex: 20 }}
          >
            <b className="b grow">{many(sel.size, 'page')} selected</b>
            <Btn i={FolderPlus} onClick={() => setCol(true)}>
              Collect
            </Btn>
            {sel.size >= 2 && sel.size <= 6 && d.pages.filter((p: any) => sel.has(p.id)).every((p: any) => p.kind === 'product') && (
              <Btn i={LineChart} to={`/compare/products?ids=${all.join(',')}`}>
                Compare prices
              </Btn>
            )}
            <Btn
              i={Trash2}
              onClick={async () => {
                if (!(await sure(`Delete ${many(sel.size, 'page')}?`, 'Their history goes too. This can’t be undone.'))) return;
                for (const id of all) await api('DELETE', `/pages/${id}`);
                pick(new Set());
                changed();
                say('Deleted');
              }}
            >
              Delete
            </Btn>
          </div>
        )}
        {col && (
          <Collect
            pages={all}
            close={() => {
              setCol(false);
              pick(new Set());
            }}
          />
        )}
      </div>
    </Screen>
  );
};
const Jobs = () => {
  const { data: d } = useData<any[]>('/jobs', (l) => (l.some((j) => ['running', 'waiting'].includes(j.state)) ? 1500 : false));
  return !d ? (
    <Wait tall />
  ) : !d.length ? (
    <Empty
      i={Layers}
      title="No sites or lists yet"
      action={
        <>
          <Btn kind="main" to="/?do=site">
            Read a whole site
          </Btn>
          <Btn kind="line" to="/bulk">
            Read many links
          </Btn>
        </>
      }
    >
      Read a whole site, or paste a long list of links and get one table back.
    </Empty>
  ) : (
    <div className="table" style={{ marginTop: 6 }}>
      <div className="tr th" style={{ gridTemplateColumns: 'minmax(0,2.3fr) minmax(0,.9fr) minmax(0,1.35fr) 104px' }}>
        <span>Name</span>
        <span>What’s inside</span>
        <span>Needs a look</span>
        <span className="end">Started</span>
      </div>
      {d.map((j) => (
        <a
          key={j.id}
          href={`/jobs/${j.id}`}
          className="tr"
          style={{ gridTemplateColumns: 'minmax(0,2.3fr) minmax(0,.9fr) minmax(0,1.35fr) 104px' }}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey) return;
            e.preventDefault();
            go(`/jobs/${j.id}`);
          }}
        >
          <span className="name">
            {j.type === 'site' ? <Fav host={j.title} s={52} /> : <Tile i={ListChecks} s={52} />}
            <div>
              <div className="b cut">{j.title}</div>
              <div className="m">{j.type === 'site' ? 'Whole site' : 'Many links'}</div>
            </div>
          </span>
          <span className="under m">{many(j.done - j.failed, 'page')}</span>
          <span className="under">
            {j.state === 'paused' ? (
              `Paused at ${j.done} of ${j.total}`
            ) : ['running', 'waiting'].includes(j.state) ? (
              `${j.done} of ${j.total || '…'}`
            ) : j.failed ? (
              <span className="status">
                <i className="dot bad" />
                {many(j.failed, 'page')} couldn’t be read
              </span>
            ) : (
              ''
            )}
          </span>
          <span className="m end time nw">{ago(j.created)}</span>
        </a>
      ))}
    </div>
  );
};
/** Every collection, with a look at what's in it. */
const Sets = ({ add }: { add?: () => void }) => {
  const { data: d } = useData<any[]>('/collections');
  return !d ? (
    <Wait tall />
  ) : !d.length ? (
    <Empty
      i={Folder}
      title="No collections yet"
      action={
        add && (
          <Btn kind="main" i={Plus} onClick={add}>
            New collection
          </Btn>
        )
      }
    >
      Keep pages about the same thing together, then ask one question about all of them.
    </Empty>
  ) : (
    <div className="cols c3" style={{ marginTop: 22, gap: 12 }}>
      {d.map((c) => (
        <A key={c.id} to={`/collections/${c.id}`} className="card collection">
          <span className="stackpics">
            {c.faces.length ? (
              c.faces.map((f: any, i: number) => <Thumb key={i} image={f.image} host={f.host} icon={f.icon} s={150} />)
            ) : (
              <i style={{ background: c.color, opacity: 0.35 }} />
            )}
          </span>
          <span className="t">
            <span className="sq" style={{ background: c.color }} />
            <span className="cut">{c.name}</span>
            <em>{many(c.n, 'page')}</em>
          </span>
        </A>
      ))}
    </div>
  );
};
const Kits = () => {
  const { data: d } = useData<any[]>('/brands');
  return !d ? (
    <Wait tall />
  ) : !d.length ? (
    <Empty
      i={Palette}
      title="No brands yet"
      action={
        <Btn kind="main" to="/?do=brand">
          Look up a brand
        </Btn>
      }
    >
      Give us a company’s website and get its logo, colors, fonts and tone.
    </Empty>
  ) : (
    <>
      <div className="cols c3" style={{ marginTop: 22, gap: 12 }}>
        {d.map((k) => (
          <A key={k.id} to={`/brands/${k.id}`} className="card collection">
            <span className="stackpics">
              {k.colors.map((c: string) => (
                <i key={c} style={{ background: c, boxShadow: 'inset 0 0 0 1px rgba(128,128,128,.2)' }} />
              ))}
            </span>
            <span className="t">
              <Fav host={k.host} icon={k.icon} s={30} />
              <span className="cut">{k.name}</span>
            </span>
            <p className="m s cut" style={{ padding: '6px 12px 0' }}>
              {k.fonts.length ? k.fonts.join(', ') : k.host}
            </p>
          </A>
        ))}
      </div>
      <div className="row" style={{ marginTop: 20, flexWrap: 'wrap' }}>
        <Btn kind="line" i={Plus} to="/?do=brand">
          Look up a brand
        </Btn>
        {d.length > 1 && <Btn to={`/brands/compare?a=${d[0].id}&b=${d[1].id}`}>Compare two brands</Btn>}
      </div>
    </>
  );
};

export const Collect = ({ pages, close, job }: { pages?: string[]; job?: string; close: () => void }) => {
  const { data: s } = useData('/side');
  const [add, setAdd] = useState(false);
  const put = async (id: string) => {
    if (job) await post(`/jobs/${job}/collect`, { collection: id });
    else await post(`/collections/${id}/pages`, { pages });
    changed();
    say('Added');
    close();
  };
  if (add) return <NewCollection close={close} then={put} />;
  return (
    <Dialog title="Add to a collection" close={close}>
      {!s ? (
        <Wait rows={3} />
      ) : (
        <div className="picklist">
          {s.collections.map((c: any) => (
            <button key={c.id} type="button" onClick={() => void put(c.id)}>
              <span className="sq" style={{ background: c.color }} />
              {c.name}
              <em>{c.n || ''}</em>
            </button>
          ))}
          <button type="button" onClick={() => setAdd(true)}>
            <Icon i={Plus} />
            New collection
          </button>
        </div>
      )}
    </Dialog>
  );
};

const Sheets = ({ id, data, mark }: { id: string; data: any; mark?: string | null }) => {
  const pdf = data.file?.format === 'PDF';
  const on = Number(/page-(\d+)/.exec(mark ?? '')?.[1] ?? 0);
  const [as, set] = useState(pdf ? 'look' : 'text');
  const list = data.file?.pages?.length ? data.file.pages : [{ n: 1, text: data.text }];
  const pic = data.file?.format === 'Picture';
  return (
    <div className="sheet">
      {pdf && (
        <div style={{ marginBottom: 14 }}>
          <Seg
            label="Show"
            list={[
              { id: 'look', name: 'Pages' },
              { id: 'text', name: 'Just the text' },
            ]}
            on={as}
            set={set}
          />
        </div>
      )}
      {pic && (
        <figure>
          <img src={`/api/pages/${id}/file`} alt={data.title} />
        </figure>
      )}
      {list.slice(0, 60).map((p: any) => (
        <figure
          key={p.n}
          id={`page-${p.n}`}
          className={on === p.n ? 'on' : ''}
          ref={(e) => {
            if (e && on === p.n) e.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
          }}
        >
          <figcaption>
            {data.file?.format === 'PowerPoint'
              ? 'Slide'
              : data.file?.format === 'Excel'
                ? 'Sheet'
                : pic
                  ? 'Text in the picture'
                  : list.length > 1
                    ? 'Page'
                    : ''}{' '}
            {list.length > 1 ? p.n : ''}
          </figcaption>
          {as === 'look' ? (
            <img src={`/api/pages/${id}/sheet/${p.n}`} alt={`Page ${p.n}`} loading="lazy" />
          ) : (
            <div className="paper">
              <Reading text={(pic ? p.text.replace(/\n+/g, '\n\n') : p.text) || 'Nothing to read on this page.'} max={20_000} />
            </div>
          )}
        </figure>
      ))}
      {list.length > 60 && <p className="m">Showing 60 of {list.length} pages. The rest are in the export.</p>}
    </div>
  );
};
export const Refused = ({ p, again }: { p: any; again: () => unknown }) => {
  const me = useMe();
  return (
    <Sorry
      p={{ ...(p.words ?? { title: 'We couldn’t read this page', body: '' }), reason: p.reason }}
      retry={['refused', 'robots', 'sign_in', 'private_address', 'bot_check'].includes(p.reason) ? undefined : again}
    >
      <Btn kind="line" i={ExternalLink} href={p.url}>
        Open it yourself
      </Btn>
      {['needs_browser', 'browser_broken'].includes(p.reason) && me.user?.role === 'owner' && (
        <Btn kind="main" to="/settings/health">
          {p.reason === 'needs_browser' ? 'Add the browser' : 'See how to fix it'}
        </Btn>
      )}
      {['refused', 'robots', 'gone', 'bot_check'].includes(p.reason) && (
        <Btn kind="line" to={`/sites/map?url=${encodeURIComponent(`https://${p.host}`)}`}>
          See the site’s other pages
        </Btn>
      )}
    </Sorry>
  );
};

/** Two versions of a contract or a price list: choose the other one and see every line that's different. */
const CompareFile = ({ page, version, close }: { page: any; version: string; close: () => void }) => {
  const { data: d } = useData('/pages?type=files');
  const [b, set] = useState('');
  const [busy, wait] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const l = (d?.pages ?? []).filter((x: any) => x.id !== page.id);
  return (
    <Dialog title="Compare with another file" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const o = await get(`/pages/${b}`);
          go(`/compare?a=${version}&b=${o.version.id}`);
        }}
      >
        <p className="m" style={{ marginBottom: 14 }}>
          We show every line that’s different from {page.title}.
        </p>
        <div className="row">
          <span className="grow field">
            <Pick
              label="The other file"
              value={b}
              set={set}
              list={[...(b ? [] : [{ id: '', name: 'Choose a file' }]), ...l.map((x: any) => ({ id: x.id, name: x.title }))]}
            />
          </span>
          <Btn kind="line" i={Upload} busy={busy} onClick={() => file.current?.click()}>
            Add a file
          </Btn>
        </div>
        <input
          ref={file}
          type="file"
          hidden
          aria-label="Add a file"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const x = new FormData();
            x.append('file', f);
            wait(true);
            try {
              const r = await post('/files', x);
              changed();
              set(r.id);
            } catch (y) {
              say(troubleOf(y).title, 'bad');
            } finally {
              wait(false);
              e.target.value = '';
            }
          }}
        />
        <div className="acts">
          <Btn onClick={close}>Cancel</Btn>
          <Btn kind="main" type="submit" disabled={!b}>
            Compare
          </Btn>
        </div>
      </form>
    </Dialog>
  );
};

export const Page = ({ id }: { id: string }) => {
  const q = useQuery();
  const v = q.get('v');
  const { data: d, problem, reload } = useData(`/pages/${id}${v ? `?v=${v}` : ''}`);
  const tab = q.get('tab') ?? 'data';
  const [on, mark] = useState<{ key: string; el?: string } | null>(null);
  const [col, setCol] = useState(false);
  const [more, setMore] = useState(false);
  const [other, setOther] = useState(false);
  const [busy, wait] = useState(false);
  const [spot, see] = useState<Spot>(null);
  const [isNew] = useState(() => fresh.id === id && !calm());
  useEffect(() => {
    if (fresh.id === id) fresh.id = '';
  }, [id]);
  const price = d?.data?.details?.find((y: any) => y.key === 'price' && y.source?.el);
  useEffect(() => {
    // The line between a detail and its place is the point of this screen, so it opens with one drawn.
    if (price) mark((o) => o ?? { key: price.key, el: price.source.el });
  }, [d?.version?.id]); // eslint-disable-line
  const me = useMe();
  const edit = me.user?.role !== 'viewer';
  if (problem && !d)
    return (
      <Screen path={[['Pages', '/pages']]} title="Not here">
        <Sorry p={problem}>
          <Btn kind="line" to="/pages">
            See your pages
          </Btn>
        </Sorry>
      </Screen>
    );
  if (!d)
    return (
      <Screen as="bare" title="Opening…">
        <div className="two">
          <div className="stage" />
          <div className="panel pane">
            <Head path={[['Pages', '/pages']]} title="Opening…" most="md" />
            <Wait rows={9} />
          </div>
        </div>
      </Screen>
    );
  const p = d.page;
  const x = d.data;
  const file = p.url.startsWith('file:');
  const isFile = p.type === 'file' || x?.kind === 'file';
  const again = async (o: any = {}) => {
    wait(true);
    try {
      const r = await post(`/pages/${id}/again`, o);
      changed();
      say(r.changed || (r.unchanged || !r.changed ? 'Read again. Nothing has changed' : ''));
    } catch {
      changed();
    } finally {
      wait(false);
    }
  };
  const rows = x?.records && !x.details.length;
  const exp = ['csv', 'xlsx', 'json', 'md', ...(isFile ? [] : ['html'])].map((f) => ({
    name: ({ csv: 'Table, CSV', xlsx: 'Excel', json: 'Data, JSON', md: 'Text, Markdown', html: 'The page, HTML' } as any)[f],
    href: `/api/pages/${id}/export?as=${f}`,
    save: true,
  }));
  const acts = (
    <>
      {edit && !file && p.state === 'ok' && (
        <Btn i={Bell} to={d.watches.length ? `/watching/${d.watches[0].id}` : `/watching/new?page=${id}`}>
          {d.watches.length ? 'Watching' : 'Watch'}
        </Btn>
      )}
      {x && (
        <Menu
          label="Export"
          i={Download}
          list={[...exp, ...(d.data?.original ? [{ name: 'The original file', href: `/api/pages/${id}/file`, save: true }] : [])]}
        >
          Export
        </Menu>
      )}
      <Menu
        label="More"
        i={Ellipsis}
        list={[
          edit && { name: 'Add to a collection', i: FolderPlus, do: () => setCol(true) },
          x?.kind === 'product' && { name: 'Price history', i: LineChart, to: `/pages/${id}/prices` },
          x && !isFile && { name: 'Pictures of the page', i: Camera, to: `/pages/${id}/pictures` },
          !file &&
            (d.kit || edit) && {
              name: 'Brand and colors',
              i: Palette,
              to: d.kit ? `/brands/${d.kit}` : `/?do=brand&text=${encodeURIComponent(p.host)}`,
            },
          isFile && { name: 'Compare with another file', i: Scale, do: () => setOther(true) },
          { name: 'History', i: History, to: `/pages/${id}/history`, about: 'Earlier versions, and how we read it' },
          edit && {
            name: 'Delete',
            i: Trash2,
            bad: true,
            do: async () => {
              if (!(await sure('Delete this page?', 'Its history goes too. This can’t be undone.'))) return;
              await api('DELETE', `/pages/${id}`);
              changed();
              say('Deleted');
              go('/pages');
            },
          },
        ]}
      />
      {x &&
        (tab === 'code' ? (
          <Btn kind="main" i={Copy} onClick={() => copy((samples({ url: me.url, body: { url: p.url } }) as any).terminal, 'Code copied')}>
            Copy code
          </Btn>
        ) : tab === 'text' ? (
          <Btn kind="main" i={Copy} onClick={() => copy(x.text, 'Text copied')}>
            Copy text
          </Btn>
        ) : (
          <Btn
            kind="main"
            i={Copy}
            onClick={async () => {
              const t = rows
                ? [
                    x.records.columns.map((c: any) => c.label).join('\t'),
                    ...x.records.rows.map((r: any) =>
                      x.records.columns.map((c: any) => (r.values[c.key] ?? '').replace(/\n/g, ', ')).join('\t'),
                    ),
                  ].join('\n')
                : x.details.map((y: any) => `${y.label}\t${y.value}`).join('\n');
              await copyText(t);
              say('Data copied. Paste it into a spreadsheet');
            }}
          >
            Copy data
          </Btn>
        ))}
    </>
  );
  if (!x)
    return (
      <Screen
        path={[['Pages', '/pages']]}
        title={/\s/.test(p.title) ? p.title : p.title.replaceAll('/', '/\u200b')}
        label={p.title}
        about={/\s/.test(p.title) ? <span className="cut">{p.host}</span> : undefined}
      >
        <Refused p={p} again={again} />
      </Screen>
    );
  const extra = x.records && x.details.length ? x.records : null;
  const pics = x.images.filter((i: any) => !/logo|icon|avatar|sprite/i.test(i.url)).slice(0, more ? 40 : 4);
  const face = x.image && !isFile ? picture(x.image) : '';
  return (
    <Screen as="bare" title={p.title}>
      <div className={`two ${rows || tab === 'code' ? 'even' : ''} ${isNew ? 'fresh' : ''}`}>
        <div className={`stage ${tab !== 'data' ? 'hide' : ''}`}>
          {face && <img className="blur" src={face} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />}
          <div className="window">
            <div className="addr">
              <Icon i={file ? FileText : Lock} s={16} c="m" />
              <span className="cut grow">
                {file ? (
                  x.file?.name
                ) : (
                  <>
                    {host(p.url)}
                    <span className="m">{pathOf(p.url)}</span>
                  </>
                )}
              </span>
              {!file && edit && <Btn small i={RefreshCw} label="Read it again" busy={busy} onClick={() => again()} />}
              {!file && <Btn small i={ExternalLink} label="Open the real page" href={p.url} />}
            </div>
            <div className={`in ${d.version.copy ? '' : 'app'}`}>
              {d.version.copy ? (
                <Frame src={`/api/copies/${d.version.id}`} mark={on?.el} onSpot={see} />
              ) : isFile ? (
                <Sheets id={id} data={x} mark={on?.el} />
              ) : (
                <Empty i={CircleSlash} title="There’s no copy of how it looked" />
              )}
              {isNew && <i className="scan" />}
            </div>
          </div>
        </div>
        <div className="panel pane">
          <Head
            path={[['Pages', '/pages']]}
            title={p.title}
            most="md"
            acts={acts}
            under={
              <p className="m s" style={{ marginTop: 10 }}>
                {file ? 'Your file' : p.host}, {v ? `from ${mid(ago(d.version.at))}` : `read ${mid(ago(p.read_at))}`}
              </p>
            }
          />
          {p.state === 'failed' && (
            <p className="status" style={{ marginBottom: 16 }}>
              <i className="dot bad" />
              <span>{p.words?.title} when we last tried. This is the copy from before.</span>
            </p>
          )}
          <Tabs
            list={[
              { id: 'data', name: 'Data' },
              { id: 'text', name: 'Text' },
              { id: 'code', name: 'Code' },
            ]}
            on={tab}
            set={(t) => setQuery({ tab: t === 'data' ? null : t })}
            right={tab === 'data' ? x.inside : tab === 'text' ? many(x.words, 'word') : ''}
          />
          <div>
            {tab === 'code' ? (
              <CodeTab id={id} url={p.url} plain={d.plain} />
            ) : tab === 'text' ? (
              <div style={{ paddingTop: 14 }}>
                <Reading text={x.text || 'There are no words on this page.'} />
              </div>
            ) : (
              <>
                {d.change && Date.now() - d.change.at < 7 * 86_400_000 && (
                  <A to={`/watching/changes/${d.change.id}`} className="kv">
                    <span className="k">
                      <i className="dot change" />
                      Changed
                    </span>
                    <span className="v">{d.change.title}</span>
                  </A>
                )}
                {x.notes.map((n: string) => (
                  <div key={n} className="m s" style={{ padding: '10px 0' }}>
                    {n}
                  </div>
                ))}
                {!!x.details.length && (
                  <Details d={x.details} on={on?.key} pick={(y) => mark(on?.key === y.key ? null : { key: y.key, el: y.source.el })} />
                )}
                {rows && <Rows r={x.records} on={on?.el} pick={(r) => mark(on?.el === r.el ? null : { key: r.el, el: r.el })} />}
                {!x.details.length && !rows && !x.tables.length && (
                  <Empty
                    i={AlignLeft}
                    title="This page is mostly text"
                    action={
                      <Btn kind="line" onClick={() => setQuery({ tab: 'text' })}>
                        Read the text
                      </Btn>
                    }
                  >
                    We didn’t find prices, lists or facts to pull out.
                  </Empty>
                )}
                {!!x.missing.length && (
                  <div className="blk m">
                    This page doesn’t say{' '}
                    {x.missing
                      .slice(0, 4)
                      .join(', ')
                      .replace(/, ([^,]*)$/, ' or $1')
                      .toLowerCase()}
                    .
                  </div>
                )}
                {pics.length > 0 && !rows && !isFile && (
                  <div className="blk">
                    <div className="between">
                      <h2>Photos</h2>
                      {x.images.length > 4 && (
                        <button type="button" className="btn small" style={{ marginBottom: 10 }} onClick={() => setMore(!more)}>
                          {more ? 'Show fewer' : `See all ${x.images.length}`}
                        </button>
                      )}
                    </div>
                    <div className="photos">
                      {pics.map((i: any) => (
                        <a
                          key={i.url}
                          href={i.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          title={i.alt}
                          onMouseEnter={() => i.el && mark({ key: i.el, el: i.el })}
                        >
                          <img
                            src={picture(i.url)}
                            alt={i.alt}
                            loading="lazy"
                            onError={(e) => (e.currentTarget.parentElement!.style.display = 'none')}
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                {extra && (
                  <div className="blk">
                    <h2>Also on this page</h2>
                    <div>
                      {extra.rows.slice(0, 6).map((r: any, i: number) => {
                        const price = extra.columns.find((c: any) => c.type === 'price');
                        return (
                          <div
                            key={i}
                            className="row"
                            style={{
                              minHeight: 60,
                              gap: 14,
                              borderBottom: i < Math.min(5, extra.rows.length - 1) ? '1px solid var(--line)' : 0,
                            }}
                          >
                            {r.image && (
                              <img src={picture(r.image)} alt="" style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'cover' }} />
                            )}
                            <span className="grow cut">{Object.values(r.values)[0] as string}</span>
                            <span className="nw">{price ? r.values[price.key] : ''}</span>
                            {r.link && edit && (
                              <button
                                type="button"
                                className="btn small"
                                onClick={async () => {
                                  try {
                                    const g = await post('/read', { url: r.link });
                                    changed();
                                    go(`/pages/${g.id}`);
                                  } catch (e: any) {
                                    if (e.problem?.page) go(`/pages/${e.problem.page}`);
                                  }
                                }}
                              >
                                Read page
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {x.tables
                  .filter((t: any) => t.rows.length)
                  .slice(0, 8)
                  .map((t: any, i: number) => (
                    <div key={i} className="blk">
                      <h2>{t.title || 'Table'}</h2>
                      <Grid t={t} />
                    </div>
                  ))}
                {isFile && x.file && (
                  <div className="blk">
                    <h2>About this file</h2>
                    {Object.entries({ Kind: x.file.format, Size: size(x.file.size), ...x.file.info } as Record<string, string>).map(
                      ([k, y]) => (
                        <div key={k} className="between" style={{ padding: '5px 0' }}>
                          <span className="m">{k}</span>
                          <span>{y}</span>
                        </div>
                      ),
                    )}
                  </div>
                )}
                {edit && !isFile && !v && (
                  <div className="blk">
                    <h2>Not what you need?</h2>
                    <div className="row wrap" style={{ gap: 8 }}>
                      <Btn small kind="line" i={MousePointerClick} to={`/pages/${id}/pick`}>
                        Pick your own details
                      </Btn>
                      <Btn small kind="line" i={ListChecks} to={`/pages/${id}/steps`}>
                        Press a button on the page first
                      </Btn>
                    </div>
                  </div>
                )}
                {!!d.collections.length && (
                  <div className="blk row wrap">
                    {d.collections.map((c: any) => (
                      <A key={c.id} to={`/collections/${c.id}`} className="chip">
                        <span className="sq" style={{ background: c.color, margin: 0 }} />
                        {c.name}
                      </A>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {tab === 'data' && <Thread spot={spot} on={on?.key ?? ''} />}
      </div>
      {col && <Collect pages={[id]} close={() => setCol(false)} />}
      {other && <CompareFile page={p} version={d.version.id} close={() => setOther(false)} />}
    </Screen>
  );
};

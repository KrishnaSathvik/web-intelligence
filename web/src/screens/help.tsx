import { useState } from 'react';
import { Bell, ChevronDown, ChevronRight, FileText, Layers, MessageCircle, Palette, Plug, Search, Workflow } from 'lucide-react';
import { A, Icon, useMe } from '../ui.tsx';
import { Screen } from '../shell.tsx';

const DO = [
  { i: FileText, t: 'Read a page', b: 'Paste a link. You get what’s on it: prices, jobs, dishes, or clean text.', to: '/?do=page' },
  { i: Layers, t: 'Read a whole site', b: 'See its pages first, choose the parts you want, and let it run.', to: '/?do=site' },
  { i: MessageCircle, t: 'Ask a question', b: 'An answer with the page behind every part of it.', to: '/search' },
  {
    i: Search,
    t: 'Find pages',
    b: 'Wikipedia, research papers and tech news are free. Add a service for the whole web.',
    to: '/search?for=pages',
  },
  { i: Bell, t: 'Watch for changes', b: 'Tell us what matters on a page. We only speak up about that.', to: '/watching/new' },
  { i: Workflow, t: 'Let it run by itself', b: 'Put steps in order and have them run every day.', to: '/automations/new' },
  { i: Palette, t: 'Look up a brand', b: 'A company’s logo, colors, fonts and tone, from its website.', to: '/?do=brand' },
  { i: Plug, t: 'Connect Claude or Cursor', b: 'They can read pages, search and watch for you too.', to: '/connect' },
];
const QA: [string, string][] = [
  [
    'What does a credit pay for?',
    'Reading one page, one search, or one look at a page you’re watching. An answer costs 1 on top of the pages it reads. Pages that fail, samples and saved copies are free. Credits only count work. This app never charges you money.',
  ],
  [
    'Why couldn’t a page be read?',
    'Some sites say no to tools, ask you to sign in, or check that you’re a person. We respect that and don’t try to get around it. If a page says it needs a browser, you can add one in Settings, under Health.',
  ],
  [
    'Is it a copy, or the page as it is now?',
    'The page on the left is a copy from when we read it. The time is under its name. Press the round arrows above it to read it again.',
  ],
  [
    'Where did this detail come from?',
    'Click any detail and we mark the exact spot on the page. A few come from data the page carries for search engines, or are worked out from what it says. Then we tell you.',
  ],
  [
    'Can I trust the answers?',
    'Every quote is checked against its page before you see it. Still, open the source for anything that matters. When pages disagree, or don’t say, the answer tells you.',
  ],
  [
    'Who can see what I read?',
    'Only the people you invite. It’s all kept in one folder on your computer or server. If you connect an AI model, it gets the parts of pages it needs to help you.',
  ],
];
export const Help = () => {
  const me = useMe();
  const [open, set] = useState<number | null>(0);
  return (
    <Screen title="What do you want" soft="to do?" label="Help" most="xl">
      <div>
        <div className="cols c4" style={{ gap: 12, margin: '0 0 56px' }}>
          {DO.map((x) => (
            <A key={x.t} to={x.to} className="card pad">
              <span style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 150 }}>
                <Icon i={x.i} s={28} />
                <span style={{ fontSize: 22, letterSpacing: '-.04em', lineHeight: 1.1, margin: 'auto 0 8px', paddingTop: 26 }}>{x.t}</span>
                <span className="m s">{x.b}</span>
              </span>
            </A>
          ))}
        </div>
        <h2 className="md" style={{ marginBottom: 18 }}>
          Questions <em>people ask</em>
        </h2>
        <div style={{ maxWidth: 900 }}>
          {QA.map(([q, a], i) => (
            <div key={q} style={{ borderTop: '1px solid var(--line)' }}>
              <button
                type="button"
                className="row"
                style={{ width: '100%', padding: '18px 0' }}
                aria-expanded={open === i}
                onClick={() => set(open === i ? null : i)}
              >
                <span className="grow" style={{ fontSize: 20, letterSpacing: '-.03em' }}>
                  {q}
                </span>
                <Icon i={open === i ? ChevronDown : ChevronRight} c="m" />
              </button>
              {open === i && (
                <p className="m" style={{ padding: '0 40px 22px 0', maxWidth: 760, fontSize: 17 }}>
                  {a}
                </p>
              )}
            </div>
          ))}
        </div>
        <p className="m s only-desk" style={{ marginTop: 20 }}>
          Press Command K or Control K anywhere in {me.app} to find something.
        </p>
      </div>
    </Screen>
  );
};

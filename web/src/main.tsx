import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { CloudOff, FileQuestion } from 'lucide-react';
import './app.css';
import { get, troubleOf, usePath, type Problem } from './lib.ts';
import { Btn, Empty, MeContext, Notes, Sorry, Sure, type Me } from './ui.tsx';
import { Screen, Shell } from './shell.tsx';
import { FindAll, Home, Try } from './screens/home.tsx';
import { Page, PageList } from './screens/page.tsx';
import { Behind, HowRead, PickFields, Pictures, StepsScreen, Versions } from './screens/tools.tsx';
import { Bulk, Job, SiteMapScreen } from './screens/sites.tsx';
import { Results, Searches } from './screens/search.tsx';
import { Answer, Answers, AskNew } from './screens/answers.tsx';
import { BrandCompare, BrandNew, BrandScreen } from './screens/brands.tsx';
import { CompareScreen, FilesCompare, Prices, SameItem } from './screens/products.tsx';
import { ChangeScreen, Watching, WatchNew, WatchOne } from './screens/watching.tsx';
import { FlowEdit, RunScreen } from './screens/automations.tsx';
import { Collection } from './screens/collections.tsx';
import { Alerts, Assistants, Docs, Keys, Requests, Services } from './screens/connect.tsx';
import { Limits, Spending } from './screens/spending.tsx';
import { General, Health, Hosting, People, Privacy } from './screens/settings.tsx';
import { Join, Setup, SignIn } from './screens/gate.tsx';
import { Help } from './screens/help.tsx';

const ROUTES: [string, (p: Record<string, string>) => ReactNode][] = [
  ['/', () => <Home />],
  ['/find', () => <FindAll />],
  ['/pages', () => <PageList />],
  ['/pages/:id', (p) => <Page key={p.id} id={p.id} />],
  ['/pages/:id/pick', (p) => <PickFields id={p.id} />],
  ['/pages/:id/pictures', (p) => <Pictures id={p.id} />],
  ['/pages/:id/steps', (p) => <StepsScreen id={p.id} />],
  ['/pages/:id/behind', (p) => <Behind id={p.id} />],
  ['/pages/:id/receipt', (p) => <HowRead id={p.id} />],
  ['/pages/:id/versions', (p) => <Versions id={p.id} />],
  ['/pages/:id/prices', (p) => <Prices id={p.id} />],
  ['/compare', () => <CompareScreen />],
  ['/compare/products', () => <SameItem />],
  ['/files/compare', () => <FilesCompare />],
  ['/sites/map', () => <SiteMapScreen />],
  ['/bulk', () => <Bulk />],
  ['/jobs/:id', (p) => <Job key={p.id} id={p.id} />],
  ['/searches', () => <Searches />],
  ['/searches/:id', (p) => <Results id={p.id} />],
  ['/answers', () => <Answers />],
  ['/answers/new', () => <AskNew />],
  ['/answers/:id', (p) => <Answer id={p.id} />],
  ['/brands/new', () => <BrandNew />],
  ['/brands/compare', () => <BrandCompare />],
  ['/brands/:id', (p) => <BrandScreen id={p.id} />],
  ['/brands/:id/:tab', (p) => <BrandScreen id={p.id} tab={p.tab} />],
  ['/watching', () => <Watching />],
  ['/watching/new', () => <WatchNew />],
  ['/watching/changes/:id', (p) => <ChangeScreen key={p.id} id={p.id} />],
  ['/watching/:id', (p) => <WatchOne key={p.id} id={p.id} />],
  ['/automations/new', () => <FlowEdit key="new" />],
  ['/automations/:id', (p) => <FlowEdit key={p.id} id={p.id} />],
  ['/automations/:id/runs/:run', (p) => <RunScreen id={p.id} run={p.run} />],
  ['/collections/:id', (p) => <Collection key={p.id} id={p.id} />],
  ['/collections/:id/ask', (p) => <Collection key={p.id} id={p.id} ask />],
  ['/connect', () => <Assistants />],
  ['/connect/keys', () => <Keys />],
  ['/connect/services', () => <Services />],
  ['/connect/alerts', () => <Alerts />],
  ['/connect/requests', () => <Requests />],
  ['/connect/docs', () => <Docs />],
  ['/spending', () => <Spending />],
  ['/spending/limits', () => <Limits />],
  ['/settings', () => <General />],
  ['/settings/people', () => <People />],
  ['/settings/privacy', () => <Privacy />],
  ['/settings/hosting', () => <Hosting />],
  ['/settings/health', () => <Health />],
  ['/help', () => <Help />],
];
const match = (path: string) => {
  for (const [r, f] of ROUTES) {
    const m = new RegExp(`^${r.replace(/:(\w+)/g, '(?<$1>[^/]+)')}/?$`).exec(path);
    if (m) return f(m.groups ?? {});
  }
  return null;
};
const Lost = () => (
  <Screen title="Nothing here">
    <Empty
      i={FileQuestion}
      title="There’s nothing at this address"
      action={
        <Btn kind="main" to="/">
          Go home
        </Btn>
      }
    >
      It may have been deleted, or the link has a typo.
    </Empty>
  </Screen>
);
export const App = () => {
  const full = usePath();
  const path = full.split('?')[0];
  const [me, set] = useState<Me | null>(null);
  const [bad, fail] = useState<Problem | null>(null);
  const [find, setFind] = useState(false);
  const load = useCallback(
    () =>
      get<Me>('/me')
        .then((m) => {
          set(m);
          fail(null);
        })
        .catch((e) => fail(troubleOf(e))),
    [],
  );
  useEffect(() => {
    void load();
    window.addEventListener('me', load);
    window.addEventListener('signed-out', load);
    return () => {
      window.removeEventListener('me', load);
      window.removeEventListener('signed-out', load);
    };
  }, [load]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && me?.user) {
        e.preventDefault();
        setFind(true);
      }
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [me]);
  if (!me)
    return bad ? (
      <main className="gate" style={{ background: 'var(--bg)' }}>
        <Empty
          i={CloudOff}
          title="The app isn’t answering"
          action={
            <Btn kind="main" onClick={load}>
              Try again
            </Btn>
          }
        >
          It may have been closed. Start it again, then come back to this page.
        </Empty>
      </main>
    ) : null;
  const join = /^\/join\/([\w-]+)$/.exec(path);
  void Sorry;
  return (
    <MeContext.Provider value={me}>
      {join ? (
        <Join t={join[1]} />
      ) : me.setup ? (
        <Setup />
      ) : path === '/try' ? (
        <Try />
      ) : !me.user || path === '/sign-in' ? (
        <SignIn />
      ) : (
        <Shell find={find} setFind={setFind}>
          {match(path) ?? <Lost />}
        </Shell>
      )}
      <Notes />
      <Sure />
    </MeContext.Provider>
  );
};
const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);

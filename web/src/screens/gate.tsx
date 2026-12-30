import { useState, type ReactNode } from 'react';
import { post, troubleOf, useData, go, type Problem } from '../lib.ts';
import { A, Btn, Field, Sorry, useMe, Wait, Wrong } from '../ui.tsx';
import { Mark } from '../shell.tsx';

/** A few pages in the background, so it's clear what this is for. */
const Behind = () => (
  <div className="behind" aria-hidden>
    {['clay', 'fern', 'bright', 'ostra', 'palma', 'arco'].map((k) => (
      <img key={k} src={`/front/s-${k}.webp`} alt="" />
    ))}
  </div>
);
const Gate = ({ title, about, children }: { title: string; about?: string; children: ReactNode }) => {
  const me = useMe();
  return (
    <main className="gate">
      <Behind />
      <div className="panel">
        <div className="brand">
          <Mark />
          {me.app}
        </div>
        <h1 className="md">{title}</h1>
        {about && (
          <p className="m" style={{ marginTop: 10 }}>
            {about}
          </p>
        )}
        <div style={{ marginTop: 26 }}>{children}</div>
      </div>
    </main>
  );
};
const In = ({
  label,
  v,
  set,
  type = 'text',
  auto,
  hint,
}: {
  label: string;
  v: string;
  set: (s: string) => void;
  type?: string;
  auto?: string;
  hint?: string;
}) => (
  <Field label={label} hint={hint}>
    {(i) => <input id={i} className="input" type={type} autoComplete={auto} value={v} onChange={(e) => set(e.target.value)} />}
  </Field>
);
const enter = () => window.dispatchEvent(new Event('me'));
export const SignIn = () => {
  const me = useMe();
  const [e, email] = useState('');
  const [p, pass] = useState('');
  const [bad, fail] = useState<Problem | null>(null);
  const [busy, wait] = useState(false);
  return (
    <Gate title="Sign in">
      <form
        className="stack"
        onSubmit={async (x) => {
          x.preventDefault();
          wait(true);
          fail(null);
          try {
            await post('/sign-in', { email: e, pass: p });
            enter();
            if (location.pathname === '/sign-in') go('/');
          } catch (y) {
            fail(troubleOf(y));
          } finally {
            wait(false);
          }
        }}
      >
        <In label="Email" type="email" auto="username" v={e} set={email} />
        <In label="Password" type="password" auto="current-password" v={p} set={pass} />
        <Wrong p={bad} />
        <Btn kind="main" type="submit" busy={busy}>
          Sign in
        </Btn>
        {me.visitors && (
          <p className="m s" style={{ textAlign: 'center' }}>
            No account?{' '}
            <A to="/try" className="link">
              Try one link first
            </A>
          </p>
        )}
        <p className="m s" style={{ textAlign: 'center' }}>
          Forgot your password? Ask the owner for a new invite.
        </p>
      </form>
    </Gate>
  );
};
export const Setup = () => {
  const [f, set] = useState({ name: '', email: '', pass: '', code: '' });
  const [bad, fail] = useState<Problem | null>(null);
  return (
    <Gate title="Make it yours" about="You’re the first one here, so you’ll be the owner.">
      <form
        className="stack"
        onSubmit={async (x) => {
          x.preventDefault();
          fail(null);
          try {
            await post('/setup', f);
            enter();
            go('/');
          } catch (y) {
            fail(troubleOf(y));
          }
        }}
      >
        <In label="Your name" auto="name" v={f.name} set={(v) => set({ ...f, name: v })} />
        <In label="Email" type="email" auto="username" hint="Only used to sign in here." v={f.email} set={(v) => set({ ...f, email: v })} />
        <In
          label="Password"
          type="password"
          auto="new-password"
          hint="At least 10 characters."
          v={f.pass}
          set={(v) => set({ ...f, pass: v })}
        />
        <In
          label="Setup code"
          hint="The one chosen when the app was set up. If nobody chose one, it’s shown in the window where the app was started."
          v={f.code}
          set={(v) => set({ ...f, code: v })}
        />
        <Wrong p={bad} />
        <Btn kind="main" type="submit">
          Start
        </Btn>
      </form>
    </Gate>
  );
};
export const Join = ({ t }: { t: string }) => {
  const { data: d, problem } = useData(`/invite/${t}`);
  const [f, set] = useState({ name: '', email: '', pass: '' });
  const [bad, fail] = useState<Problem | null>(null);
  if (problem)
    return (
      <main className="gate">
        <Behind />
        <div className="panel">
          <Sorry p={problem}>
            <Btn kind="line" to="/">
              Go to the app
            </Btn>
          </Sorry>
        </div>
      </main>
    );
  if (!d)
    return (
      <main className="gate">
        <div className="panel">
          <Wait rows={3} />
        </div>
      </main>
    );
  return (
    <Gate
      title={`${d.from === 'You' ? 'Someone' : d.from} invited you`}
      about={`You’ll be able to: ${d.about.charAt(0).toLowerCase() + d.about.slice(1)}.`}
    >
      <form
        className="stack"
        onSubmit={async (x) => {
          x.preventDefault();
          fail(null);
          try {
            await post(`/invite/${t}`, f);
            enter();
            go('/');
          } catch (y) {
            fail(troubleOf(y));
          }
        }}
      >
        <In label="Your name" auto="name" v={f.name} set={(v) => set({ ...f, name: v })} />
        <In label="Email" type="email" auto="username" hint="Only used to sign in here." v={f.email} set={(v) => set({ ...f, email: v })} />
        <In
          label="Password"
          type="password"
          auto="new-password"
          hint="At least 10 characters."
          v={f.pass}
          set={(v) => set({ ...f, pass: v })}
        />
        <Wrong p={bad} />
        <Btn kind="main" type="submit">
          Join
        </Btn>
      </form>
    </Gate>
  );
};

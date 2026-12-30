// Every way a request can end without a result, in words a person can use.
export type Reason =
  | 'bad_address'
  | 'private_address'
  | 'no_site'
  | 'refused'
  | 'sign_in'
  | 'bot_check'
  | 'robots'
  | 'gone'
  | 'moved'
  | 'site_down'
  | 'too_slow'
  | 'too_big'
  | 'needs_browser'
  | 'browser_broken'
  | 'not_readable'
  | 'too_many'
  | 'over_limit'
  | 'needs_ai'
  | 'needs_search'
  | 'provider'
  | 'cancelled'
  | 'not_allowed'
  | 'unknown';

export const WORDS: Record<Reason, { title: string; body: string }> = {
  bad_address: { title: 'That doesn’t look like a web address', body: 'Check for typos. It should look like example.com/page.' },
  private_address: { title: 'That address is on a private network', body: 'For safety, only public websites can be read.' },
  no_site: { title: 'We couldn’t find that website', body: 'Check the spelling. The site may also have closed.' },
  refused: { title: 'This site said no', body: 'It doesn’t let tools like this one read the page. We don’t try to get around that.' },
  sign_in: { title: 'You have to sign in to see this page', body: 'We only read pages anyone can open.' },
  bot_check: {
    title: 'This site wants to check you’re a person',
    body: 'We don’t get around those checks. You can still open the page yourself.',
  },
  robots: { title: 'This site asks tools not to read this page', body: 'We follow the rules a site sets. Other pages on it may be fine.' },
  gone: { title: 'This page is gone', body: 'The site says the page doesn’t exist any more.' },
  moved: { title: 'This page keeps sending us somewhere else', body: 'The site moves the page in circles, so it never opens.' },
  site_down: { title: 'The site isn’t working right now', body: 'The problem is on their side. Trying again later usually helps.' },
  too_slow: { title: 'The site took too long to answer', body: 'It may be busy. Trying again later usually helps.' },
  too_big: { title: 'This page is too big to read', body: 'It’s larger than the size we allow for one page.' },
  needs_browser: {
    title: 'This page only fills in inside a browser',
    body: 'Add the free browser once and pages like this one will work.',
  },
  browser_broken: {
    title: 'The browser couldn’t start',
    body: 'This page needs it. Settings, under Health, says how to fix it. Pages that don’t need a browser still work.',
  },
  not_readable: { title: 'We can’t read this kind of file', body: 'Try a web page, PDF, Word, PowerPoint, Excel, CSV or picture.' },
  too_many: { title: 'The site asked us to slow down', body: 'We’ll wait before asking it again.' },
  over_limit: { title: 'You’ve reached your credit limit', body: 'Nothing else runs until you raise the limit or the month starts over.' },
  needs_ai: { title: 'This needs an AI model', body: 'Connect one you already use and it works right away.' },
  needs_search: { title: 'Searching the whole web needs a search service', body: 'Connect one, or pick one of the free sources.' },
  provider: { title: 'A service you connected didn’t answer', body: 'Check its key in Connect apps.' },
  cancelled: { title: 'You stopped this', body: '' },
  not_allowed: { title: 'This key isn’t allowed to do that', body: 'Change what the key can do in Connect apps.' },
  unknown: { title: 'Something went wrong', body: 'Try again. If it keeps happening, look at Settings, then Health.' },
};

export class Stop extends Error {
  reason: Reason;
  status?: number;
  retryAfter?: number;
  detail?: string;
  constructor(reason: Reason, o: { status?: number; retryAfter?: number; detail?: string } = {}) {
    super(o.detail ? `${WORDS[reason].title}: ${o.detail}` : WORDS[reason].title);
    this.reason = reason;
    Object.assign(this, o);
  }
}
/** Worth trying again by itself. */
export const passing = (r: Reason) => r === 'site_down' || r === 'too_slow' || r === 'too_many';
export const asStop = (e: any): Stop => {
  if (e instanceof Stop) return e;
  const code = e?.code ?? e?.cause?.code ?? '';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return new Stop('no_site');
  if (/TIMEOUT|ETIMEDOUT/.test(code) || e?.name === 'TimeoutError' || e?.name === 'AbortError') return new Stop('too_slow');
  if (/ECONN|EPIPE|UND_ERR|CERT|SSL|EHOST|ENETUNREACH/.test(code)) return new Stop('site_down', { detail: code });
  return new Stop('unknown', { detail: String(e?.message ?? e).slice(0, 300) });
};

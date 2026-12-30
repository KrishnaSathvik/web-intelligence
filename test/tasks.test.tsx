// @vitest-environment jsdom
// The first things a new person would do, clicked through from an empty app.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { EMPTY, real, servers, show } from './stage.tsx';
servers(['empty']);
describe('a new person’s first tasks', () => {
  const u = userEvent.setup();
  const click = async (name: string | RegExp, o: { in?: HTMLElement; role?: string } = {}) => {
    const l = await (o.in ? within(o.in) : screen).findAllByRole(o.role ?? 'button', { name }, { timeout: 4000 });
    await u.click(l.at(-1)!);
  };
  const see = (t: string | RegExp) => screen.findAllByText(t, {}, { timeout: 8000 });
  const at = () => location.pathname;
  it('reads a page, checks where a detail came from, and watches it', async () => {
    await show('/', EMPTY);
    await screen.findByRole('heading', { name: 'Paste a link to read your first page' }); // two tones, so two pieces of text
    await click('Read page');
    await see(/Paste a link first/);
    await u.type(screen.getByLabelText('Paste any web address'), 'ostrahome.example/lamps/pebble');
    await click('Read page');
    await see('Painted steel');
    expect(at()).toMatch(/^\/pages\/p_/);
    await click('Text', { role: 'tab' });
    await see(/warm light/);
    await click('Watch', { role: 'link' }).catch(() => click('Watch'));
    await see('1. Which page?');
    await u.click(screen.getByText('The price drops'));
    await click('Start watching');
    await see(/Watching for/);
    expect(at()).toMatch(/^\/watching\/w_/);
  });
  it('gets a plain reason when a site says no', async () => {
    await show('/', EMPTY);
    await u.type(screen.getByLabelText('Paste any web address'), 'https://closed.example/forbidden{Enter}');
    await see('This site said no');
  });
  it('opens a sample from the first visit', async () => {
    await show('/', EMPTY);
    if (screen.queryByText('Turn a menu into a list')) {
      await u.click(screen.getByText('Turn a menu into a list'));
      await see('31 dishes');
    }
  });
  it('maps a site and reads part of it', async () => {
    await show('/', EMPTY);
    await click('Whole site', { role: 'radio' }).catch(() => click('Whole site'));
    await u.type(screen.getByLabelText(/Paste a site’s address/), 'quillkit.example/docs/start{Enter}');
    await waitFor(() => expect(at()).toBe('/sites/map'));
    await click(/^Read \d+ pages?/);
    await see(/Finished/);
  });
  it('asks a question from Home and lands on the answer', async () => {
    await show('/', EMPTY);
    await click('Ask a question', { role: 'radio' }).catch(() => click('Ask a question'));
    await see(/connect an AI model/);
    await u.type(screen.getByLabelText('Ask anything'), 'ferries{Enter}');
    await waitFor(() => expect(at()).toMatch(/^\/answers\/a_/), { timeout: 8000 });
  });
  it('looks up a brand and offers the guide', async () => {
    await show('/?do=brand', EMPTY);
    await u.type(screen.getByLabelText('Paste a company’s website'), 'ostrahome.example{Enter}');
    await see('Download guide');
    expect(at()).toMatch(/^\/brands\/b/);
  });
  it('makes a collection and puts pages in it', async () => {
    await show('/', EMPTY);
    await click('More'); // collections moved from the side menu into More
    await click('New collection');
    const d = await screen.findByRole('dialog');
    await u.type(within(d).getByLabelText('Name'), 'Lamps');
    await u.keyboard('{Enter}');
    await see('Nothing here yet');
    await click('Add pages');
    const a = await screen.findByRole('dialog');
    await u.type(within(a).getByLabelText('Paste links'), 'https://ostrahome.example/lamps/linen-drum-lamp');
    await click('Add 1', { in: a });
    await see('Linen drum lamp');
  });
  it('makes a key that shows once', async () => {
    await show('/connect/keys', EMPTY);
    await click('Make a key');
    const d = await screen.findByRole('dialog');
    await u.type(within(d).getByLabelText('Name'), 'My app');
    await click('Make key', { in: d });
    await see('Here’s your key');
    expect(document.body.textContent).toMatch(/wk_[\w-]{20,}/);
    await click('Copy and close');
    await waitFor(() => expect(document.body.textContent).not.toMatch(/wk_[\w-]{20,}/));
  });
  it('asks without a model, and gets the closest parts instead of a made-up answer', async () => {
    await show('/pages', EMPTY);
    await click('Collections', { role: 'tab' });
    await click(/Lamps/, { role: 'link' });
    await click('Ask about these pages', { role: 'tab' });
    await u.type(await screen.findByRole('textbox'), 'How big is the linen lamp?');
    await click('Ask');
    await waitFor(() => expect(at()).toMatch(/^\/answers\/a_/));
    await see(/closest/i);
  });
  it('builds an automation from an example and tries it', async () => {
    await show('/automations/new', EMPTY);
    await click('New job openings');
    const box = (await screen.findAllByRole('textbox')).find((b) => b.tagName === 'TEXTAREA')!;
    await u.clear(box);
    await u.type(box, 'https://norrvik.example/careers');
    await click('Try it');
    await see(/What each step did/);
  });
  it('raises the credit limit', async () => {
    await show('/spending', EMPTY);
    await click('Set a limit', { role: 'link' });
    const d = await screen.findByRole('dialog');
    await u.click(await within(d).findByRole('button', { name: '500' }));
    await click('Save', { in: d });
    await waitFor(async () => expect((await (await real(`${EMPTY}/api/settings`)).json()).limit).toBe(500));
  });
  it('finds anything from the keyboard', async () => {
    await show('/', EMPTY);
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    await u.type(await screen.findByLabelText('Find anything', { selector: 'input' }), 'pebble');
    await screen.findAllByRole('option', { name: /Pebble table lamp/ }, { timeout: 4000 });
    await u.keyboard('{Enter}');
    await see('Painted steel');
  });
});

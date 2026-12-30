// For AI tools that start a program on this computer instead of opening an address. It passes messages on to the running app.
import { createInterface } from 'node:readline';
const url = process.env.APP_URL ?? 'http://localhost:4310/mcp';
const key = process.env.APP_KEY ?? '';
const say = (o: unknown) => process.stdout.write(`${JSON.stringify(o)}\n`);
createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return;
  let m: any;
  try {
    m = JSON.parse(line);
  } catch {
    return;
  }
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${key}`,
        'mcp-protocol-version': '2025-06-18',
      },
      body: line,
    });
    const t = await r.text();
    if (m.id === undefined) return;
    if (t) say(JSON.parse(t));
  } catch (e) {
    if (m.id !== undefined)
      say({
        jsonrpc: '2.0',
        id: m.id,
        error: { code: -32000, message: `The app isn’t running at ${url}. Start it first. (${e.message})` },
      });
  }
});

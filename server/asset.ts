// Pictures and fonts from websites. They come through the app, so a site never sees who is looking.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, LIMITS } from './config.ts';
import { hash } from './engine/copy.ts';
import { fetchUrl } from './engine/net.ts';

const TYPES =
  /^(image\/(png|jpe?g|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon|bmp)|font\/|application\/(font|x-font|vnd\.ms-fontobject)|application\/octet-stream)/;
export const asset = async (u: string): Promise<Response> => {
  const no = (status: number) => new Response('', { status });
  const f = path.join(DATA_DIR, 'assets', hash(u));
  let type = '';
  let body: Buffer;
  if (fs.existsSync(f)) {
    const b = fs.readFileSync(f);
    const n = b.indexOf(10);
    type = b.subarray(0, n).toString();
    body = b.subarray(n + 1);
  } else {
    try {
      const r = await fetchUrl(u, { maxBytes: LIMITS.assetBytes, timeout: 12_000, accept: 'image/*,font/*,*/*' });
      if (r.status >= 400) return no(404);
      type = r.type || 'application/octet-stream';
      if (!TYPES.test(type)) return no(415);
      body = r.body;
      fs.writeFileSync(f, Buffer.concat([Buffer.from(`${type}\n`), body]));
    } catch {
      return no(404);
    }
  }
  if (type === 'application/octet-stream' && !/\.(woff2?|ttf|otf|png|jpe?g|webp|gif)(\?|$)/i.test(u)) return no(415);
  return new Response(body as any, {
    headers: {
      'content-type': type,
      'cache-control': 'private, max-age=604800',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
};

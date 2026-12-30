// Encrypts the keys people save. The master key is made on first run and kept next to the data, readable only by you.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.ts';

const file = path.join(DATA_DIR, 'master.key');
const master = (() => {
  if (process.env.MASTER_KEY) return createHash('sha256').update(process.env.MASTER_KEY).digest();
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomBytes(32), { mode: 0o600 });
  return fs.readFileSync(file);
})();

export const seal = (text: string) => {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', master, iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
};
export const unseal = (s: string) => {
  const b = Buffer.from(s, 'base64');
  const d = createDecipheriv('aes-256-gcm', master, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
};
export const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
export const sign = (s: string, key: string | Buffer = master) => createHmac('sha256', key).update(s).digest('hex');
export const same = (a: string, b: string) => {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
export const token = (n = 24) => randomBytes(n).toString('base64url');
export const hashPassword = (p: string) => {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(p, salt, 32).toString('hex')}`;
};
export const checkPassword = (p: string, h: string) => {
  const [s, k] = h.split(':');
  return same(scryptSync(p, Buffer.from(s, 'hex'), 32).toString('hex'), k);
};

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { hmac, safeEqual } from './crypto.js';
import { badRequest } from './errors.js';

const URL_MINUTES = 5;
let bucket;
async function gcs() {
  if (!bucket) { const { Storage } = await import('@google-cloud/storage'); bucket = new Storage().bucket(config.storage.bucket); }
  return bucket;
}
const localPath = (key) => {
  const root = path.resolve(config.storage.dir); const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw badRequest('Bad file key');
  return full;
};

const TYPES = [
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { mime: 'image/webp', ext: 'webp', test: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
  { mime: 'application/pdf', ext: 'pdf', test: (b) => b.toString('latin1', 0, 5) === '%PDF-' },
];
/** Trust the file's own bytes, never the name or type the browser sent. */
export function detectType(buffer, { pdf = false } = {}) {
  const t = TYPES.find((x) => x.test(buffer));
  if (!t || (t.ext === 'pdf' && !pdf)) throw badRequest(pdf ? 'Only JPG, PNG, WebP or PDF files are allowed' : 'Only JPG, PNG or WebP images are allowed');
  return t;
}

/** Files are always private. The tenant id is part of the path. */
export async function saveFile(tenantId, folder, buffer, type) {
  const key = `tenants/${tenantId}/${folder}/${crypto.randomUUID()}.${type.ext}`;
  if (config.storage.driver === 'gcs') await (await gcs()).file(key).save(buffer, { contentType: type.mime, resumable: false, metadata: { cacheControl: 'private, no-store' } });
  else { const p = localPath(key); await fs.mkdir(path.dirname(p), { recursive: true }); await fs.writeFile(p, buffer, { mode: 0o600 }); }
  return key;
}
export async function readFile(key) {
  if (config.storage.driver === 'gcs') return (await (await gcs()).file(key).download())[0];
  return fs.readFile(localPath(key));
}
export async function deleteFile(key) {
  if (config.storage.driver === 'gcs') return (await gcs()).file(key).delete({ ignoreNotFound: true });
  return fs.rm(localPath(key), { force: true });
}

/** Short-lived link to a private file. */
export async function signedUrl(key, mime) {
  const expires = Date.now() + URL_MINUTES * 60000;
  if (config.storage.driver === 'gcs') return (await (await gcs()).file(key).getSignedUrl({ version: 'v4', action: 'read', expires }))[0];
  const data = Buffer.from(JSON.stringify({ key, mime, expires })).toString('base64url');
  return `/api/v1/files/${data}.${hmac(data, config.fileSecret)}`;
}
export function openSigned(token) {
  const [data, sig] = String(token).split('.');
  if (!data || !safeEqual(hmac(data, config.fileSecret), sig)) return null;
  const f = JSON.parse(Buffer.from(data, 'base64url').toString());
  return f.expires > Date.now() ? f : null;
}

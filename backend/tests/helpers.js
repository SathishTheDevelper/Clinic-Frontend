import crypto from 'node:crypto';
import http from 'node:http';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27117/clinicos_test?replicaSet=clinicos';
process.env.ROOT_DOMAIN = 'localhost'; process.env.RUN_WORKER = '0'; process.env.STORAGE_DRIVER = 'local'; process.env.LOCAL_STORAGE_DIR = './storage/test'; process.env.SMTP_HOST = ''; process.env.TRUST_PROXY = '1';
for (const k of ['JWT_ACCESS_SECRET', 'FILE_URL_SECRET', 'DATA_ENCRYPTION_KEY', 'JOBS_SECRET']) process.env[k] = crypto.randomBytes(32).toString('hex');
process.env.RAZORPAY_KEY_ID = 'rzp_test_platform'; process.env.RAZORPAY_KEY_SECRET = 'platform-secret'; process.env.RAZORPAY_WEBHOOK_SECRET = 'platform-hook';

/** Stand-in for Razorpay and WhatsApp, so tests never touch the real ones. */
export const fake = { orders: {}, payments: {}, refunds: [], whatsapp: [], refuse: false };
const outside = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
    const j = b ? JSON.parse(b) : {}; const send = (s, d) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); };
    if (req.url === '/v1/orders') { const o = { id: `order_${crypto.randomBytes(6).toString('hex')}`, amount: j.amount }; fake.orders[o.id] = o; return send(200, o); }
    const m = /^\/v1\/payments\/([^/]+)(\/refund)?$/.exec(req.url);
    if (m?.[2]) { if (fake.refuse) return send(400, { error: { description: 'Refund not allowed' } }); const r = { id: `rfnd_${fake.refunds.length}`, status: 'processed', amount: j.amount }; fake.refunds.push(r); return send(200, r); }
    if (m) return fake.payments[m[1]] ? send(200, fake.payments[m[1]]) : send(404, {});
    if (req.url.endsWith('/messages')) { fake.whatsapp.push(j); return send(200, { messages: [{ id: 'x' }] }); }
    send(404, {});
  });
});
await new Promise((r) => { outside.listen(0, '127.0.0.1', r); });
process.env.RAZORPAY_API_BASE = `http://127.0.0.1:${outside.address().port}`; process.env.WHATSAPP_API_BASE = process.env.RAZORPAY_API_BASE;

const { connect } = await import('../src/db.js');
const mongoose = (await import('mongoose')).default;
const { app } = await import('../src/app.js');
const { ensurePlatform, hashPassword } = await import('../src/services/provision.js');
const { PlatformUser } = await import('../src/models/platform.js');

await mongoose.connect(process.env.MONGODB_URI);
if (!mongoose.connection.name.endsWith('_test')) throw new Error('Tests may only run on a database whose name ends in _test');
await mongoose.connection.dropDatabase(); await mongoose.disconnect();
await connect(); await ensurePlatform();
export const PASSWORD = `Pw${crypto.randomBytes(8).toString('hex')}1`;
await PlatformUser.create({ name: 'Boss', email: 'boss@example.com', role: 'super_admin', passwordHash: await hashPassword(PASSWORD) });
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
export const port = server.address().port;

// The tests ask more often than one visitor may in a minute, so every 400 requests come from another address.
let asked = 0; const visitor = () => { asked += 1; return `10.0.0.${1 + Math.floor(asked / 400)}`; };
export function call(host, method, path, { body, token, cookie, headers = {}, raw } = {}) {
  return new Promise((resolve, reject) => {
    const data = raw ?? (body !== undefined ? JSON.stringify(body) : undefined);
    const req = http.request({ host: '127.0.0.1', port, method, path: `/api/v1${path}`, headers: { host, 'x-forwarded-for': visitor(), ...(data !== undefined && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) }), ...(token && { authorization: `Bearer ${token}` }), ...(cookie && { cookie }), ...headers } }, (res) => {
      const parts = []; res.on('data', (d) => parts.push(d)); res.on('end', () => { const buf = Buffer.concat(parts); let json; try { json = JSON.parse(buf.toString()); } catch { /* file */ } resolve({ status: res.statusCode, json, data: json?.data, error: json?.error, meta: json?.meta, buf, headers: res.headers, cookie: res.headers['set-cookie']?.[0]?.split(';')[0] }); });
    });
    req.on('error', reject); if (data !== undefined) req.write(data); req.end();
  });
}
export class Client {
  constructor(host) { this.host = host; }
  async login(email, password) { const r = await call(this.host, 'POST', '/auth/login', { body: { email, password } }); if (r.status !== 200) throw new Error(JSON.stringify(r.json)); this.token = r.data.accessToken; this.cookie = r.cookie; this.me = r.data; return this; }
  async first(email, temp) { await this.login(email, temp); const r = await this.post('/auth/change-password', { current: temp, password: PASSWORD }); if (r.status !== 200) throw new Error(JSON.stringify(r.json)); return this.login(email, PASSWORD); }
  req(m, p, body, o) { return call(this.host, m, p, { body, token: this.token, ...o }); }
  get(p) { return this.req('GET', p); } post(p, b = {}) { return this.req('POST', p, b); } patch(p, b) { return this.req('PATCH', p, b); } put(p, b) { return this.req('PUT', p, b); } del(p) { return this.req('DELETE', p); }
  upload(p, fields, file, name = 'a.png') { const B = 'xBOUNDx'; const parts = Object.entries(fields).map(([k, v]) => Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)); const raw = Buffer.concat([...parts, Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: image/png\r\n\r\n`), file, Buffer.from(`\r\n--${B}--\r\n`)]); return call(this.host, 'POST', p, { raw, token: this.token, headers: { 'content-type': `multipart/form-data; boundary=${B}` } }); }
}
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
export const sign = (v, k) => crypto.createHmac('sha256', k).update(v).digest('hex');
export async function hook(path, secret, event, id) { const raw = JSON.stringify(event); return call('api.localhost', 'POST', path, { raw, headers: { 'x-razorpay-signature': sign(raw, secret), 'x-razorpay-event-id': id } }); }
export const stop = async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); server.closeAllConnections(); outside.close(); outside.closeAllConnections(); };

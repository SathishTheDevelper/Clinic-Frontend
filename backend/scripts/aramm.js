/** Adds "Aramm Skin Clinic & Hair Transplant Center" with its logo, Strands theme, treatments, doctor and pages. Uses the real API, so all normal checks apply.
 *    npm run demo:aramm                                       this computer (run "npm run demo" first)
 *    npm run demo:aramm -- https://your-website.onrender.com   the live website; asks for your Super Admin login
 *  Address, doctor and treatment names: public listings (Practo, Justdial, KiViHealth) seen on 29 Dec 2026. Hours and the spelling of the doctor's name differ between listings. The clinic must confirm everything before it goes public. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import readline from 'node:readline';

const SLUG = 'aramm'; const live = process.argv[2]?.replace(/\/+$/, ''); const file = new URL('../../.data/demo-logins.txt', import.meta.url); let base; let boss; let owner = { name: 'Clinic Owner', phone: '+91 90000 00000', email: 'owner@aramm.example' };
const ask = (q, hidden) => new Promise((done) => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); done(a.trim()); }); if (hidden) rl._writeToOutput = () => {}; });
if (live) {
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(live)) { console.error('Write the website address like https://name.onrender.com'); process.exit(1); }
  console.log(`This adds Aramm to the LIVE website ${live}\n`); boss = { email: await ask('Super Admin email: '), password: await ask('Super Admin password (hidden): ', true) }; owner = { name: await ask('Clinic owner name: '), email: await ask('Clinic owner email: '), phone: await ask('Clinic owner phone: ') };
} else {
  const { config } = await import('../src/config.js'); const hosts = config.mongoUri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, '').split('/')[0].split(',');
  if (config.isProd || !hosts.every((h) => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(h))) { console.error('Stopped: this backend uses an online database. For the live website, add its address after the command.'); process.exit(1); }
  const l = fs.readFileSync(file, 'utf8').split('\n').map((x) => x.trim()); const at = l.indexOf('Super Admin'); boss = { email: l[at + 2], password: l[at + 3] }; base = config;
}
/** `where` is '' for the Super Admin and the clinic's short name for a clinic. */
const call = async (where, token, method, path, b) => {
  const up = b instanceof FormData && new Response(b); const data = up ? Buffer.from(await up.arrayBuffer()) : b === undefined ? undefined : Buffer.from(JSON.stringify(b)); const headers = { ...(data && { 'content-type': up ? up.headers.get('content-type') : 'application/json', 'content-length': data.length }), ...(token && { authorization: `Bearer ${token}` }), ...(live ? { origin: live, ...(where && { 'x-clinic-slug': where }) } : { host: `${where || 'admin'}.${base.rootDomain}` }) };
  return new Promise((yes, no) => { const url = live ? `${live}/api/v1${path}` : `http://127.0.0.1:${base.port}/api/v1${path}`; const r = (live ? https : http).request(url, { method, headers }, (res) => { let s = ''; res.setEncoding('utf8'); res.on('data', (d) => { s += d; }); res.on('end', () => { let j; try { j = JSON.parse(s); } catch { no(new Error(`${method} ${path}: the server did not answer (${res.statusCode}). Try again in one minute.`)); return; } if (res.statusCode >= 400) no(new Error(`${method} ${path}: ${j.error?.message || res.statusCode}`)); else yes(j.data); }); }); r.on('error', no); if (data) r.write(data); r.end(); });
};
const enter = async (where, email, password) => { const { accessToken: t } = await call(where, null, 'POST', '/auth/login', { email, password }); return (m, p, b) => call(where, t, m, p, b); };

const TREATMENTS = [
  ['Acne Treatment', 'skin', 'Skin', ['face', 'back'], 'A plan for active acne, based on its cause and your skin type.'], ['Melasma Treatment', 'skin', 'Skin', ['face'], 'Care for brown patches on the cheeks, forehead and upper lip.'], ['Fungal Infection Treatment', 'skin', 'Skin', ['body', 'feet'], 'Diagnosis and medicine for ringworm and other fungal infections.'], ['Microdermabrasion', 'skin', 'Skin', ['face'], 'Gentle polishing of the top layer for dull and uneven skin.'], ['Botox Injections', 'skin', 'Skin', ['forehead', 'eyes'], 'Small injections that soften lines around the forehead and eyes.'],
  ['Hair Transplant', 'hair', 'Hair', ['scalp'], 'Your own hair moved to thinning areas, after a check of your scalp.'], ['Hair Loss Treatment', 'hair', 'Hair', ['scalp'], 'The doctor looks for the cause of hair fall and plans your care.'],
  ['Nail Problems Treatment', 'skin', 'Nail', ['feet', 'arms'], 'Care for nail infections, thick nails and changes in colour.'],
  ['Laser Hair Removal', 'skin', 'Laser', ['face', 'arms', 'underarms', 'legs', 'body'], 'Laser sessions that reduce hair growth, planned by area.'], ['Fractional Laser', 'skin', 'Laser', ['face'], 'Laser treatment for scars and rough skin texture.'],
];

const admin = await enter('', boss.email, boss.password); if (!(await admin('GET', '/superadmin/themes')).some((t) => t.key === 'strands')) throw new Error('The backend does not have the Strands theme yet. Deploy the new backend first.'); const plans = await admin('GET', '/superadmin/plans');
const made = await admin('POST', '/superadmin/clinics', { name: 'Aramm Skin Clinic & Hair Transplant Center', slug: SLUG, clinicType: 'Hair and Skin', phone: owner.phone, email: owner.email, address: { line1: '4/19, 1st Floor, RKS Castle', line2: 'Church Road, Pallavaram', city: 'Chennai', state: 'Tamil Nadu', pincode: '600043' }, owner, planId: (plans.find((p) => p.code === 'professional') || plans[0])._id, trialDays: 30, siteTheme: 'strands' });
const password = `Aramm${crypto.randomBytes(6).toString('hex')}7`; const temp = await enter(SLUG, made.login.email, made.login.temporaryPassword); await temp('POST', '/auth/change-password', { current: made.login.temporaryPassword, password });
if (!live) fs.appendFileSync(file, `\nAramm Skin Clinic owner\n  http://${made.host}:${base.originPort || 5300}/admin\n  ${made.login.email}\n  ${password}\n`); const c = await enter(SLUG, made.login.email, password);

for (const t of await c('GET', '/treatments?limit=100')) await c('PATCH', `/treatments/${t._id}`, { active: false, showOnWebsite: false });
const cats = {}; for (const [name, kind] of [['Skin', 'skin'], ['Hair', 'hair'], ['Nail', 'skin'], ['Laser', 'skin']]) cats[name] = (await c('POST', '/treatments/categories', { name, kind }))._id;
for (const [name, kind, cat, areas, description] of TREATMENTS) { await c('POST', '/treatments', { name, kind, categoryId: cats[cat], durationMinutes: 30, price: 0, areas, description }); }
const d = await c('POST', '/doctors', { name: 'Abhinesh N', specialization: 'Dermatologist', color: '#93278F', active: true, showOnWebsite: true });
await c('PUT', `/doctors/${d._id}/schedule`, { slotMinutes: 30, weekly: [1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '16:30', end: '21:30' })), leaves: [] });
const form = new FormData(); form.append('usage', 'Logo'); form.append('file', new Blob([fs.readFileSync(new URL('./assets/aramm-logo.png', import.meta.url))], { type: 'image/png' }), 'logo.png'); const logo = await c('POST', '/websites/assets', form);
await c('PUT', '/websites/settings', { logoAssetId: logo._id, tagline: 'Skin, hair, nail and laser care in Pallavaram, Chennai', phone: '', email: '', address: '4/19, 1st Floor, RKS Castle\nChurch Road, Pallavaram\nChennai 600043', hours: 'Monday to Saturday, 4:30 PM to 9:30 PM', seoTitle: 'Aramm Skin Clinic & Hair Transplant Center, Pallavaram, Chennai', seoDescription: 'Dermatologist in Pallavaram, Chennai. Skin, hair, nail and laser care, and hair transplant. Book an appointment online.' });
const pages = await c('GET', '/websites/pages'); const page = async (slug, b) => { const p = pages.find((x) => x.slug === slug); await c('PATCH', `/websites/pages/${p._id}`, b); if (b.draft) await c('POST', `/websites/pages/${p._id}/publish`, { published: true }); };
await page('home', { draft: [
  { type: 'hero', title: 'Every strand, every shade of skin', text: 'Skin, hair, nail and laser care, and hair transplant, in Pallavaram, Chennai.', buttonText: 'Book an appointment', buttonLink: '/book' },
  { type: 'features', title: 'How your care comes together', items: [{ title: 'Tell us', text: 'Choose a time online and say what bothers you.' }, { title: 'Get examined', text: 'The dermatologist looks at your skin, scalp or nails.' }, { title: 'Follow one plan', text: 'You know the steps before any treatment starts.' }] },
  { type: 'doctors', title: 'Your dermatologist' }, { type: 'cta', title: 'Evenings are for you', text: 'The clinic is open after work, Monday to Saturday.', buttonText: 'Book an appointment', buttonLink: '/book' }] });
await page('about', { draft: [{ type: 'text', title: 'About us', body: 'Aramm Skin Clinic & Hair Transplant Center is on the first floor of RKS Castle, Church Road, in Pallavaram, Chennai.\n\nPatients come for skin, hair and nail problems, laser treatment and hair transplant.' }, { type: 'doctors', title: 'Our doctor' }] });
await page('doctors', { title: 'Doctor', excerpt: 'Who you will meet at the clinic.' }); await page('skin-treatments', { title: 'Skin, nail and laser', excerpt: 'Acne, melasma, nail problems, laser hair removal and more.' }); await page('hair-treatments', { title: 'Hair', excerpt: 'Hair transplant and care for hair loss.' }); for (const s of ['packages', 'gallery', 'blog']) await page(s, { inMenu: false });
console.log(live ? `\nReady: ${live}/${SLUG}\nClinic login: ${live}/${SLUG}/admin\n  ${made.login.email}\n  ${password}\nSave this password now. It is not stored anywhere.` : `Ready: http://${made.host}:${base.originPort || 5300}  (${TREATMENTS.length} treatments). The login was added to .data/demo-logins.txt`);

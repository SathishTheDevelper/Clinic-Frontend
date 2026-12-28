/** Adds "Avira Skin and Hair Clinic" with its logo, Butterfly theme, treatments, doctor and pages. Uses the real API, so all normal checks apply.
 *    npm run demo:avira                                       this computer (run "npm run demo" first)
 *    npm run demo:avira -- https://your-website.onrender.com   the live website; asks for your Super Admin login
 *  Address, doctor and treatment names: public listings (Practo and others) seen on 27 Dec 2026. Hours differ between listings. The clinic must confirm everything before it goes public. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import readline from 'node:readline';

const SLUG = 'avira'; const live = process.argv[2]?.replace(/\/+$/, ''); const file = new URL('../../.data/demo-logins.txt', import.meta.url); let base; let boss; let owner = { name: 'Clinic Owner', phone: '+91 90000 00000', email: 'owner@avira.example' };
const ask = (q, hidden) => new Promise((done) => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); done(a.trim()); }); if (hidden) rl._writeToOutput = () => {}; });
if (live) {
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(live)) { console.error('Write the website address like https://name.onrender.com'); process.exit(1); }
  console.log(`This adds Avira to the LIVE website ${live}\n`); boss = { email: await ask('Super Admin email: '), password: await ask('Super Admin password (hidden): ', true) }; owner = { name: await ask('Clinic owner name: '), email: await ask('Clinic owner email: '), phone: await ask('Clinic owner phone: ') };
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
  ['Acne Treatment', 'skin', ['face', 'back'], 'A plan for active acne, based on its cause and your skin type.'], ['Hair Fall Treatment', 'hair', ['scalp'], 'The doctor checks your scalp, looks for the cause and plans your care.'], ['Laser Hair Removal', 'skin', ['face', 'arms', 'underarms', 'legs', 'body'], 'Laser sessions that reduce hair growth, planned by area.'], ['Pigmentation Treatment', 'skin', ['face', 'neck'], 'Care for dark patches and uneven skin tone.'],
  ['Acne Scar Treatment', 'skin', ['face'], 'Procedures chosen for the type and depth of your acne scars.'], ['Skin Allergy Treatment', 'skin', ['body'], 'Help for itching, rashes and hives, starting with what sets them off.'], ['Psoriasis Care', 'skin', ['scalp', 'body'], 'Long-term care for scaly, itchy patches on the skin or scalp.'], ['Vitiligo Care', 'skin', ['face', 'body'], 'Examination and a care plan for white patches on the skin.'],
  ['Non-surgical Scar Treatment', 'skin', ['face', 'body'], 'Options for scars that do not need surgery.'], ['Fungal Infection Treatment', 'skin', ['body', 'feet'], 'Diagnosis and medicine for ringworm and other fungal infections.'],
];

const admin = await enter('', boss.email, boss.password); if (!(await admin('GET', '/superadmin/themes')).some((t) => t.key === 'butterfly')) throw new Error('The backend does not have the Butterfly theme yet. Deploy the new backend first.'); const plans = await admin('GET', '/superadmin/plans');
const made = await admin('POST', '/superadmin/clinics', { name: 'Avira Skin and Hair Clinic', slug: SLUG, clinicType: 'Hair and Skin', phone: owner.phone, email: owner.email, address: { line1: '36/1, 7th Cross Street', line2: 'Near the Post Office, Besant Nagar', city: 'Chennai', state: 'Tamil Nadu', pincode: '600090' }, owner, planId: (plans.find((p) => p.code === 'professional') || plans[0])._id, trialDays: 30, siteTheme: 'butterfly' });
const password = `Avira${crypto.randomBytes(6).toString('hex')}7`; const temp = await enter(SLUG, made.login.email, made.login.temporaryPassword); await temp('POST', '/auth/change-password', { current: made.login.temporaryPassword, password });
if (!live) fs.appendFileSync(file, `\nAvira Skin and Hair Clinic owner\n  http://${made.host}:${base.originPort || 5300}/admin\n  ${made.login.email}\n  ${password}\n`); const c = await enter(SLUG, made.login.email, password);

for (const t of await c('GET', '/treatments?limit=100')) await c('PATCH', `/treatments/${t._id}`, { active: false, showOnWebsite: false });
const cats = {}; for (const [kind, name] of [['skin', 'Skin'], ['hair', 'Hair']]) cats[kind] = (await c('POST', '/treatments/categories', { name, kind }))._id;
for (const [name, kind, areas, description] of TREATMENTS) { await c('POST', '/treatments', { name, kind, categoryId: cats[kind], durationMinutes: 30, price: 0, areas, description }); }
const d = await c('POST', '/doctors', { name: 'Cordelia Babitha', specialization: 'Dermatologist', qualification: 'MBBS, MD (Dermatology, Venereology and Leprosy)', bio: 'Studied medicine and dermatology at Sri Ramachandra University, Chennai.', color: '#0E5E73', active: true, showOnWebsite: true });
await c('PUT', `/doctors/${d._id}/schedule`, { slotMinutes: 30, weekly: [1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '10:30', end: '20:00' })), leaves: [] });
const form = new FormData(); form.append('usage', 'Logo'); form.append('file', new Blob([fs.readFileSync(new URL('./assets/avira-logo.png', import.meta.url))], { type: 'image/png' }), 'logo.png'); const logo = await c('POST', '/websites/assets', form);
await c('PUT', '/websites/settings', { logoAssetId: logo._id, tagline: 'Skin and hair clinic in Besant Nagar, Chennai', phone: '', email: '', address: '36/1, 7th Cross Street\nNear the Post Office, Besant Nagar\nChennai 600090', hours: 'Monday to Saturday, 10:30 AM to 8 PM', seoTitle: 'Avira Skin and Hair Clinic, Besant Nagar, Chennai', seoDescription: 'Dermatologist in Besant Nagar, Chennai. Care for acne, scars, pigmentation, skin allergy and hair fall. Book an appointment online.' });
const pages = await c('GET', '/websites/pages'); const page = async (slug, b) => { const p = pages.find((x) => x.slug === slug); await c('PATCH', `/websites/pages/${p._id}`, b); if (b.draft) await c('POST', `/websites/pages/${p._id}/publish`, { published: true }); };
await page('home', { draft: [
  { type: 'hero', title: 'Skin that feels light again', text: 'Skin and hair care with a dermatologist in Besant Nagar, Chennai.', buttonText: 'Book an appointment', buttonLink: '/book' },
  { type: 'features', title: 'Your first visit', items: [{ title: 'Choose a time', text: 'Pick a day and time online.' }, { title: 'Meet the doctor', text: 'The dermatologist examines your skin or scalp.' }, { title: 'Leave with a plan', text: 'Talk through your options before you decide.' }] },
  { type: 'doctors', title: 'Your dermatologist' }, { type: 'cta', title: 'Ready when you are', text: 'Book a consultation in Besant Nagar.', buttonText: 'Book an appointment', buttonLink: '/book' }] });
await page('about', { draft: [{ type: 'text', title: 'About us', body: 'Avira Skin and Hair Clinic is a dermatology clinic on 7th Cross Street in Besant Nagar, Chennai, near the Post Office.\n\nThe clinic sees patients for skin and hair concerns, from acne and allergies to hair fall.' }, { type: 'doctors', title: 'Our doctor' }] });
await page('doctors', { title: 'Doctor', excerpt: 'Who you will meet at the clinic.' }); await page('skin-treatments', { title: 'Skin', excerpt: 'Acne, scars, pigmentation, allergies and more.' }); await page('hair-treatments', { title: 'Hair', excerpt: 'Care for hair fall and the scalp.' }); for (const s of ['packages', 'gallery', 'blog']) await page(s, { inMenu: false });
console.log(live ? `\nReady: ${live}/${SLUG}\nClinic login: ${live}/${SLUG}/admin\n  ${made.login.email}\n  ${password}\nSave this password now. It is not stored anywhere.` : `Ready: http://${made.host}:${base.originPort || 5300}  (${TREATMENTS.length} treatments). The login was added to .data/demo-logins.txt`);

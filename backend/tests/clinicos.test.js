import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { Client, PASSWORD, PNG, call, fake, hook, port, sign, stop } from './helpers.js';

const { dayjs, range, before: earlier } = await import('../src/lib/dates.js');
const { runAsTenant } = await import('../src/context.js');
const M = await import('../src/models/clinic.js'); const P = await import('../src/models/platform.js');
const { runJobs } = await import('../src/services/jobs.js'); const { runSubscriptionCycle } = await import('../src/services/subscriptions.js');
const is = (r, s) => { assert.equal(r.status, s, JSON.stringify(r.json)?.slice(0, 600)); return r; };
const phone = '9876543210'; const S = {}; let boss; let a; let b;
const nextDay = (h, m = 0) => { let d = dayjs().tz('Asia/Kolkata').add(3, 'day'); while (d.day() === 0) d = d.add(1, 'day'); return d.hour(h).minute(m).second(0).millisecond(0); };
const newClinic = async (slug, plan) => { const r = is(await boss.post('/superadmin/clinics', { name: `${slug} Clinic`, slug, clinicType: 'Hair and Skin', phone, email: `${slug}@example.com`, owner: { name: 'Owner', phone, email: 'owner@example.com' }, planId: S.plans[plan] }), 201); const c = await new Client(`${slug}.localhost`).first('owner@example.com', r.data.login.temporaryPassword); c.id = r.data.clinic._id; return c; };
const patient = async (c, firstName = 'Asha', extra = {}) => is(await c.post('/patients', { firstName, phone, ...extra }), 201).data;
const doctor = async (c, name = 'Dr One') => is(await c.post('/doctors', { name }), 201).data;
const staff = async (c, key) => { const roles = (await c.get('/roles')).data.roles; const r = is(await c.post('/staff', { name: key, email: `${key}@example.com`, roleId: roles.find((x) => x.key === key)._id }), 201); return new Client(c.host).first(r.data.email, r.data.temporaryPassword); };

before(async () => {
  boss = await new Client('admin.localhost').login('boss@example.com', PASSWORD);
  S.plans = Object.fromEntries(is(await boss.get('/superadmin/plans'), 200).data.map((p) => [p.code, p._id]));
  a = await newClinic('alpha', 'professional'); b = await newClinic('beta', 'professional');
  S.pa = await patient(a, 'Asha'); S.pb = await patient(b, 'Bala'); S.da = await doctor(a); S.db = await doctor(b);
});
after(stop);

test('login: wrong password, wrong address, first-login password change', async () => {
  is(await call('alpha.localhost', 'POST', '/auth/login', { body: { email: 'owner@example.com', password: 'nope' } }), 401);
  is(await call('nobody.localhost', 'POST', '/auth/login', { body: { email: 'owner@example.com', password: PASSWORD } }), 404);
  is(await call('alpha.localhost', 'POST', '/auth/login', { body: { email: { $ne: null }, password: 'x' } }), 400);
  is(await call('alpha.localhost', 'POST', '/auth/login', { body: { email: 'boss@example.com', password: PASSWORD } }), 401);
  is(await call('alpha.localhost', 'GET', '/patients', {}), 401);
});
test('refresh tokens work once; reuse closes the login', async () => {
  const c = await new Client('alpha.localhost').login('owner@example.com', PASSWORD);
  const r = is(await call(c.host, 'POST', '/auth/refresh', { cookie: c.cookie }), 200); assert.notEqual(r.cookie, c.cookie);
  is(await call('beta.localhost', 'POST', '/auth/refresh', { cookie: r.cookie }), 401);
  const c2 = await new Client('alpha.localhost').login('owner@example.com', PASSWORD);
  const r2 = is(await call(c2.host, 'POST', '/auth/refresh', { cookie: c2.cookie }), 200);
  await P.RefreshToken.updateMany({ usedAt: { $ne: null } }, { usedAt: new Date(Date.now() - 60000) });
  is(await call(c2.host, 'POST', '/auth/refresh', { cookie: c2.cookie }), 401);
  is(await call(c2.host, 'POST', '/auth/refresh', { cookie: r2.cookie }), 401);
});
test('account locks after 5 wrong passwords', async () => {
  const c = await newClinic('locky', 'starter'); for (let i = 0; i < 5; i++) await call(c.host, 'POST', '/auth/login', { body: { email: 'owner@example.com', password: 'bad' } });
  is(await call(c.host, 'POST', '/auth/login', { body: { email: 'owner@example.com', password: PASSWORD } }), 429);
});
test('clinic addresses must be unique and not reserved', async () => {
  const base = { name: 'X', clinicType: 'Hair', phone, email: 'x@example.com', owner: { name: 'O', phone, email: 'o@example.com' }, planId: S.plans.starter };
  is(await boss.post('/superadmin/clinics', { ...base, slug: 'alpha' }), 409); is(await boss.post('/superadmin/clinics', { ...base, slug: 'admin' }), 409); is(await boss.post('/superadmin/clinics', { ...base, slug: 'Bad Slug' }), 400);
});

test('ISOLATION: a login of one clinic is useless on another clinic', async () => {
  is(await call('beta.localhost', 'GET', '/patients', { token: a.token }), 401); is(await call('admin.localhost', 'GET', '/superadmin/clinics', { token: a.token }), 401); is(await call('alpha.localhost', 'GET', '/patients', { token: boss.token }), 401);
});
test('ISOLATION: every record type of clinic B is invisible to clinic A, even with the real id', async () => {
  const at = nextDay(11).toISOString();
  const appt = is(await b.post('/appointments', { patientId: S.pb._id, doctorId: S.db._id, start: at, minutes: 30 }), 201).data;
  const inv = is(await b.post('/invoices', { patientId: S.pb._id, items: [{ description: 'Visit', quantity: 1, unitPrice: 50000 }] }), 201).data;
  const pay = is(await b.post('/payments', { patientId: S.pb._id, invoiceId: inv._id, amount: 20000, method: 'Cash' }), 201).data;
  const tr = (await b.get('/treatments?q=GFC')).data[0]; const plan = is(await b.post('/treatment-plans', { patientId: S.pb._id, treatmentId: tr._id, totalSessions: 2 }), 201).data;
  const ses = (await b.get(`/treatment-sessions?planId=${plan._id}`)).data[0]; const item = is(await b.post('/inventory', { name: 'Kit', openingQuantity: 5 }), 201).data; const ex = is(await b.post('/expenses', { date: at, category: 'Rent', amount: 100, method: 'Cash' }), 201).data;
  const rx = is(await b.post('/prescriptions', { patientId: S.pb._id, doctorId: S.db._id, medicines: [{ name: 'M' }] }), 201).data; const note = is(await b.post('/notes', { patientId: S.pb._id, type: 'Consultation', diagnosis: 'secret' }), 201).data; const fu = is(await b.post('/follow-ups', { patientId: S.pb._id, dueOn: at }), 201).data;
  const pages = (await b.get('/websites/pages')).data; const role = (await b.get('/roles')).data.roles[1]; const user = (await b.get('/staff')).data[0]; const pkg = (await b.get('/packages')).data[0];
  for (const u of [`/patients/${S.pb._id}`, `/appointments/${appt._id}`, `/invoices/${inv._id}`, `/invoices/${inv._id}/pdf`, `/payments/${pay._id}/receipt`, `/treatment-plans/${plan._id}`, `/prescriptions/${rx._id}/pdf`, `/doctors/${S.db._id}`, `/websites/pages/${pages[0]._id}`]) is(await a.get(u), 404);
  for (const [m, u, body] of [['patch', `/patients/${S.pb._id}`, { firstName: 'Hacked' }], ['patch', `/doctors/${S.db._id}`, { name: 'H' }], ['patch', `/treatments/${tr._id}`, { name: 'H' }], ['patch', `/packages/${pkg._id}`, { name: 'H' }], ['patch', `/inventory/${item._id}`, { name: 'H' }], ['patch', `/expenses/${ex._id}`, { category: 'H' }], ['patch', `/notes/${note._id}`, { diagnosis: 'H' }], ['patch', `/follow-ups/${fu._id}`, { status: 'Completed' }], ['patch', `/staff/${user._id}`, { name: 'H' }], ['put', `/roles/${role._id}`, { name: 'H', permissions: [] }], ['patch', `/websites/pages/${pages[0]._id}`, { title: 'H' }], ['post', `/appointments/${appt._id}/status`, { status: 'Cancelled' }], ['post', `/treatment-sessions/${ses._id}/complete`, {}], ['post', `/inventory/${item._id}/move`, { type: 'Used', quantity: 1 }], ['post', `/invoices/${inv._id}/cancel`, { reason: 'x' }], ['post', '/refunds', { paymentId: pay._id, amount: 100, reason: 'x' }], ['post', `/websites/pages/${pages[0]._id}/publish`, { published: true }], ['post', `/staff/${user._id}/reset-password`, {}], ['post', `/patients/${S.pb._id}/records`, { type: 'Allergy', title: 'x' }]]) is(await a[m](u, body), 404);
  for (const u of [`/patients/${S.pb._id}`, `/expenses/${ex._id}`]) is(await a.del(u), 404);
  for (const u of ['/patients', '/appointments', '/invoices', '/payments', '/treatment-plans', '/treatment-sessions', '/inventory', '/expenses', '/prescriptions', '/notes', '/follow-ups', '/gallery']) assert.equal(is(await a.get(u), 200).data.length, 0 + (u === '/patients' ? 1 : 0), u);
  assert.equal((await b.get(`/patients/${S.pb._id}`)).data.firstName, 'Bala');
  // Mixing clinic B's ids into clinic A's new records
  is(await a.post('/appointments', { patientId: S.pb._id, doctorId: S.da._id, start: at, minutes: 30 }), 404); is(await a.post('/invoices', { patientId: S.pb._id, items: [{ description: 'x', quantity: 1, unitPrice: 1 }] }), 404); is(await a.post('/notes', { patientId: S.pa._id, doctorId: S.db._id, type: 'Consultation' }), 400); is(await a.post('/follow-ups', { patientId: S.pb._id, dueOn: at }), 400); is(await a.patch(`/treatments/${(await a.get('/treatments')).data[0]._id}`, { categoryId: (await b.get('/treatments/categories')).data[0]._id }), 400);
});
test('ISOLATION: a tenantId sent by the browser is ignored', async () => {
  const p = is(await a.post('/patients', { firstName: 'Mix', phone, tenantId: b.id }), 201).data; assert.equal(p.tenantId, a.id); assert.equal((await b.get('/patients?q=Mix')).data.length, 0); is(await a.patch(`/patients/${p._id}`, { tenantId: b.id, city: 'Chennai' }), 200); assert.equal((await a.get(`/patients/${p._id}`)).data.tenantId, a.id);
  assert.equal((await a.get(`/patients?tenantId=${b.id}&q=Bala`)).data.length, 0);
});
test('ISOLATION: the database layer refuses unsafe calls', async () => {
  await assert.rejects(async () => { await M.Patient.find(); }, /without a clinic context/); await assert.rejects(async () => { await M.Patient.aggregate([{ $match: {} }]); }, /without a clinic context/);
  await assert.rejects(() => runAsTenant(a.id, () => M.Patient.find({ tenantId: b.id })), /another clinic/); await assert.rejects(() => runAsTenant(a.id, () => M.Patient.updateMany({}, { $set: { tenantId: b.id } })), /cannot be changed/);
  await assert.rejects(() => runAsTenant(a.id, () => M.Patient.aggregate([{ $lookup: { from: 'patients', pipeline: [], as: 'x' } }])), /not allowed/); await assert.rejects(() => runAsTenant(a.id, () => M.Patient.bulkWrite([])), /not allowed/);
  for (const [n, m] of Object.entries(M)) if (m?.schema?.indexes) for (const [k] of m.schema.indexes()) assert.equal(Object.keys(k)[0], 'tenantId', n);
});

test('patients: validation, search, export, archive', async () => {
  is(await a.post('/patients', { firstName: '', phone }), 400); is(await a.post('/patients', { firstName: 'X', phone: 'abc' }), 400);
  const p = await patient(a, 'Zed', { lastName: '=HYPER()', email: 'zed@example.com', dob: '1990-01-01' }); assert.match(p.patientNo, /^PAT-\d{5}$/);
  assert.equal((await a.get('/patients?q=zed')).data.length, 1); assert.equal((await a.get('/patients?q=.*')).data.length, 0); assert.equal((await a.get('/patients?limit=1')).meta.limit, 1);
  const x = is(await a.get('/patients/export'), 200); assert.match(x.buf.toString(), /'=HYPER/); is(await a.del(`/patients/${p._id}`), 200); assert.equal((await a.get('/patients?q=zed')).data.length, 0); is(await a.post(`/patients/${p._id}/restore`), 200);
  assert.ok((await a.get(`/patients/${p._id}/timeline`)).data.length >= 3);
});
test('roles: receptionist, therapist and accountant see only their work', async () => {
  S.rec = await staff(a, 'receptionist'); S.ther = await staff(a, 'therapist'); S.acc = await staff(a, 'accountant'); S.adm = await staff(a, 'admin');
  const p = await patient(a, 'Clin', { allergies: 'Penicillin' }); const seen = is(await S.rec.get(`/patients/${p._id}`), 200).data; assert.equal('allergies' in seen, false); assert.equal((await S.rec.get(`/patients?q=Clin`)).data[0].allergies, undefined);
  for (const u of [`/patients/${p._id}/records`, `/patients/${p._id}/images`, '/notes', '/prescriptions', '/invoices', '/gallery', '/audit', '/roles', '/expenses']) is(await S.rec.get(u), 403);
  is(await S.rec.post('/notes', { patientId: p._id, type: 'Consultation', diagnosis: 'x' }), 403); is(await S.rec.patch(`/patients/${p._id}`, { allergies: 'x' }), 403); is(await S.adm.post('/notes', { patientId: p._id, type: 'Consultation' }), 403);
  is(await S.ther.get('/patients'), 403); is(await S.ther.get('/appointments'), 403); is(await S.acc.get('/invoices'), 200); is(await S.acc.get(`/patients/${p._id}/records`), 403); is(await S.acc.get('/appointments'), 403);
  const roles = (await a.get('/roles')).data.roles; const owner = roles.find((r) => r.key === 'owner'); is(await S.adm.post('/staff', { name: 'E', email: 'e@example.com', roleId: owner._id }), 403); is(await S.adm.patch(`/staff/${(await a.get('/staff?role=owner')).data[0]._id}`, { active: false }), 403); is(await a.put(`/roles/${owner._id}`, { name: 'x', permissions: [] }), 409); is(await a.patch(`/staff/${a.me.user._id}`, { active: false }), 409);
  const role = is(await S.adm.post('/roles', { name: 'Helper', permissions: ['patients.read'] }), 201).data; is(await S.adm.put(`/roles/${role._id}`, { name: 'Helper', permissions: ['subscription.manage'] }), 403); is(await S.rec.post('/roles', { name: 'q', permissions: [] }), 403);
});

test('appointments: hours, conflicts, rooms, reschedule, status flow', async () => {
  const start = nextDay(12); const base = { patientId: S.pa._id, doctorId: S.da._id, minutes: 30 };
  const x = is(await a.post('/appointments', { ...base, start: start.toISOString() }), 201).data; is(await a.post('/appointments', { ...base, start: start.add(15, 'minute').toISOString() }), 409); is(await a.post('/appointments', { ...base, start: start.subtract(15, 'minute').toISOString() }), 409);
  const y = is(await a.post('/appointments', { ...base, start: start.add(30, 'minute').toISOString() }), 201).data; is(await a.post('/appointments', { ...base, start: nextDay(20).toISOString() }), 409); is(await a.post('/appointments', { ...base, start: nextDay(20).toISOString(), outsideHours: true }), 201); is(await a.post('/appointments', { ...base, start: dayjs().subtract(2, 'day').startOf('hour').toISOString() }), 400);
  is(await a.post(`/appointments/${y._id}/reschedule`, { start: start.toISOString(), minutes: 30 }), 409); assert.equal((await a.get(`/appointments/${y._id}`)).data.start, start.add(30, 'minute').toISOString());
  assert.equal(is(await a.post(`/appointments/${y._id}/reschedule`, { start: start.add(60, 'minute').toISOString(), minutes: 30 }), 200).data.status, 'Rescheduled'); is(await a.post('/appointments', { ...base, start: start.add(30, 'minute').toISOString() }), 201);
  is(await a.post(`/appointments/${x._id}/status`, { status: 'Completed' }), 409); for (const status of ['Checked In', 'In Consultation', 'Completed']) is(await a.post(`/appointments/${x._id}/status`, { status }), 200); is(await a.post(`/appointments/${x._id}/status`, { status: 'Cancelled' }), 409);
  is(await a.post(`/appointments/${y._id}/status`, { status: 'Cancelled', note: 'sick' }), 200); is(await a.post('/appointments', { ...base, start: start.add(60, 'minute').toISOString() }), 201);
  is(await a.patch('/tenants/me', { rooms: [{ name: 'Room 1', active: true }] }), 200); const roomId = (await a.get('/tenants/me')).data.rooms[0]._id; const d2 = await doctor(a, 'Dr Two'); const t = nextDay(16).toISOString(); is(await a.post('/appointments', { ...base, start: t, roomId }), 201); is(await a.post('/appointments', { ...base, doctorId: d2._id, start: t, roomId }), 409); is(await a.post('/appointments', { ...base, doctorId: d2._id, start: t }), 201);
});
test('appointments: 12 people booking the same time at once, only one wins', async () => {
  const start = nextDay(17).toISOString(); const r = await Promise.all(Array.from({ length: 12 }, () => a.post('/appointments', { patientId: S.pa._id, doctorId: S.da._id, start, minutes: 30 }))); assert.deepEqual(r.map((x) => x.status).sort(), [201, ...Array(11).fill(409)]);
});
test('doctor leave blocks booking', async () => {
  const d = await doctor(a, 'Dr Leave'); const day = nextDay(10); is(await a.put(`/doctors/${d._id}/schedule`, { slotMinutes: 30, weekly: [{ day: day.day(), start: '10:00', end: '12:00' }], leaves: [] }), 200); assert.equal((await a.get(`/doctors/${d._id}/slots?date=${day.format('YYYY-MM-DD')}&minutes=30`)).data.length, 4);
  is(await a.put(`/doctors/${d._id}/schedule`, { slotMinutes: 30, weekly: [{ day: day.day(), start: '10:00', end: '12:00' }], leaves: [{ from: day.startOf('day').toISOString(), to: day.endOf('day').toISOString() }] }), 200); assert.equal((await a.get(`/doctors/${d._id}/slots?date=${day.format('YYYY-MM-DD')}&minutes=30`)).data.length, 0); is(await a.post('/appointments', { patientId: S.pa._id, doctorId: d._id, start: day.toISOString(), minutes: 30 }), 409);
});

test('GFC package: 6 sessions made, 2 completed, 4 remaining, stock used, therapist limits', async () => {
  const pkg = (await a.get('/packages?q=GFC')).data[0]; is(await a.patch(`/packages/${pkg._id}`, { active: true }), 400); is(await a.patch(`/packages/${pkg._id}`, { active: true, price: 3000000, discount: 300000, taxPercent: 18 }), 200);
  const ther = (await a.get('/staff?role=therapist')).data[0]; const plan = is(await a.post('/treatment-plans', { patientId: S.pa._id, packageId: pkg._id, doctorId: S.da._id, therapistId: ther._id, diagnosis: 'AGA', assessment: { hairLossGrade: 'III' }, createInvoice: true }), 201).data;
  const full = is(await a.get(`/treatment-plans/${plan._id}`), 200).data; assert.equal(full.sessions.length, 6); assert.equal(full.invoiceId.total, 3186000); assert.equal((await S.rec.get(`/treatment-plans?patientId=${S.pa._id}`)).data[0].diagnosis, undefined);
  const item = is(await a.post('/inventory', { name: 'GFC kit', openingQuantity: 3, reorderLevel: 2 }), 201).data; is(await S.ther.get('/treatment-sessions'), 200); assert.equal((await S.ther.get('/treatment-sessions')).data.length, 6);
  is(await S.ther.post(`/treatment-sessions/${full.sessions[0]._id}/complete`, { procedureNotes: 'ok', consumables: [{ itemId: item._id, quantity: 1 }] }), 200); is(await a.post(`/treatment-sessions/${full.sessions[1]._id}/complete`, { consumables: [{ itemId: item._id, quantity: 99 }] }), 409);
  const twice = await Promise.all([1, 2, 3].map(() => a.post(`/treatment-sessions/${full.sessions[1]._id}/complete`, {}))); assert.deepEqual(twice.map((r) => r.status).sort(), [200, 409, 409]);
  const when = nextDay(13, 30).toISOString(); const ap = is(await a.post('/appointments', { patientId: S.pa._id, doctorId: S.da._id, start: when, minutes: 45, sessionId: full.sessions[2]._id }), 201).data;
  const now = (await a.get(`/treatment-plans?patientId=${S.pa._id}`)).data[0]; assert.deepEqual([now.totalSessions, now.completedSessions, now.remainingSessions, now.upcoming.scheduledAt, now.status], [6, 2, 4, when, 'Active']); assert.equal((await a.get('/inventory?q=GFC')).data[0].quantity, 2); assert.equal((await a.get('/inventory?low=true')).data.length, 1);
  is(await a.post(`/appointments/${ap._id}/status`, { status: 'Cancelled' }), 200); assert.equal((await a.get(`/treatment-plans/${plan._id}`)).data.sessions[2].status, 'Not Scheduled');
  const other = is(await a.post('/treatment-plans', { patientId: S.pa._id, treatmentId: (await a.get('/treatments?q=Acne')).data[0]._id, totalSessions: 1 }), 201).data; const os = (await a.get(`/treatment-plans/${other._id}`)).data.sessions[0]; is(await S.ther.post(`/treatment-sessions/${os._id}/complete`, {}), 404); is(await a.post(`/treatment-sessions/${os._id}/complete`, {}), 200); assert.equal((await a.get(`/treatment-plans/${other._id}`)).data.status, 'Completed');
  S.gfcInvoice = full.invoiceId._id;
});

test('leave: visits already booked are shown before the leave is saved', async () => {
  const d = await doctor(a, 'Dr Away'); const day = nextDay(10); const text = day.format('YYYY-MM-DD'); const weekly = [{ day: day.day(), start: '10:00', end: '12:00' }]; is(await a.put(`/doctors/${d._id}/schedule`, { slotMinutes: 30, weekly, leaves: [] }), 200);
  const v = is(await a.post('/appointments', { patientId: S.pa._id, doctorId: d._id, start: day.toISOString(), minutes: 30 }), 201).data; const body = { slotMinutes: 30, weekly, leaves: [{ from: text, to: text }] }; const list = () => a.get(`/doctors/${d._id}/leave-visits?days=${text}~${text}`);
  const seen = is(await list(), 200).data; assert.equal(seen.count, 1); assert.equal(seen.visits[0].patientId.firstName, 'Asha'); const before = day.subtract(1, 'day').format('YYYY-MM-DD'); assert.equal((await a.get(`/doctors/${d._id}/leave-visits?days=${before}~${before}`)).data.count, 0); assert.equal((await b.get(`/doctors/${d._id}/leave-visits?days=${text}~${text}`)).data.count, 0); is(await S.rec.get(`/doctors/${d._id}/leave-visits?days=${text}~${text}`), 403);
  assert.equal(is(await a.put(`/doctors/${d._id}/schedule`, { ...body, checkVisits: true }), 409).error.code, 'LEAVE_HAS_VISITS'); assert.equal((await a.get(`/doctors/${d._id}`)).data.schedule.leaves.length, 0); is(await a.put(`/doctors/${d._id}/schedule`, body), 200); assert.equal((await a.get(`/appointments/${v._id}`)).data.status, 'Confirmed');
  is(await a.post(`/appointments/${v._id}/status`, { status: 'Cancelled', note: 'Doctor on leave' }), 200); assert.equal((await list()).data.count, 0); is(await a.put(`/doctors/${d._id}/schedule`, { ...body, checkVisits: true }), 200);
});

test('patients: a phone number that is already saved is found, family members can still be added', async () => {
  const p = is(await a.post('/patients', { firstName: 'Meena', phone: '+91 91234 50001', checkPhone: true }), 201).data; const twice = is(await S.rec.post('/patients', { firstName: 'Meena', phone: '091234-50001', checkPhone: true }), 409); assert.equal(twice.error.code, 'SAME_PHONE'); assert.match(twice.error.message, /Meena/);
  const same = is(await S.rec.get('/patients/same-phone?phone=9123450001'), 200).data; assert.deepEqual(same.map((x) => x._id), [p._id]); assert.equal(same[0].medicalHistory, undefined); assert.equal((await b.get('/patients/same-phone?phone=9123450001')).data.length, 0); assert.equal((await a.get('/patients/same-phone?phone=12')).data.length, 0); is(await S.ther.get('/patients/same-phone?phone=9123450001'), 403);
  is(await a.post('/patients', { firstName: 'Ravi', phone: '9123450001' }), 201); assert.equal((await a.get('/patients/same-phone?phone=9123450001')).data.length, 2);
});

test('a package that ran out can be extended, and its sessions work again', async () => {
  const t = (await a.get('/treatments?q=Acne')).data[0]; const p = is(await a.post('/treatment-plans', { patientId: S.pa._id, treatmentId: t._id, totalSessions: 2 }), 201).data; const past = dayjs().subtract(2, 'day').toDate(); await runAsTenant(a.id, () => M.TreatmentPlan.updateOne({ _id: p._id }, { expiresAt: past })); await runJobs();
  const plan = async () => (await a.get(`/treatment-plans/${p._id}`)).data; const s = (await plan()).sessions[0]; assert.equal((await plan()).status, 'Expired'); is(await a.post(`/treatment-sessions/${s._id}/complete`, {}), 409); is(await a.post(`/treatment-plans/${p._id}/status`, { status: 'Active' }), 409);
  const day = (n) => dayjs().tz('Asia/Kolkata').add(n, 'day').format('YYYY-MM-DD'); const extend = (c, until, reason = 'Travel') => c.post(`/treatment-plans/${p._id}/extend`, { until, reason }); is(await extend(a, day(-1)), 400); is(await extend(a, day(30), ''), 400); is(await extend(a, day(5000)), 400); is(await extend(S.rec, day(30)), 403); is(await extend(b, day(30)), 404);
  is(await extend(a, day(30)), 200); is(await extend(a, day(20)), 400); const now = await plan(); assert.equal(now.status, 'Active'); assert.equal(dayjs(now.expiresAt).tz('Asia/Kolkata').format('YYYY-MM-DD HH:mm'), `${day(30)} 23:59`); await runJobs(); assert.equal((await plan()).status, 'Active');
  is(await a.post(`/treatment-sessions/${s._id}/complete`, {}), 200); assert.ok((await a.get(`/patients/${S.pa._id}/timeline`)).data.some((x) => x.action === 'plan.extend' && /Travel/.test(x.summary))); is(await a.post(`/treatment-plans/${p._id}/status`, { status: 'Cancelled' }), 200); is(await extend(a, day(60)), 409);
});

test('a treatment that is booked or billed is counted in a plan, and never twice', async () => {
  const gfc = (await a.get('/treatments?q=GFC')).data[0]; const talk = (await a.get('/treatments?q=Hair%20Consultation')).data[0]; const pkg = (await a.get('/packages?q=GFC')).data[0]; let m = 0;
  const mine = async (p) => (await a.get(`/treatment-plans?patientId=${p._id}&kind=hair`)).data; const at = () => nextDay(9).add(4, 'week').add(m++, 'day').toISOString();
  const visit = async (p, treatmentId, type = 'Treatment Session') => is(await a.post('/appointments', { patientId: p._id, doctorId: S.da._id, treatmentId, type, start: at(), minutes: 30, outsideHours: true }), 201).data;
  const bill = async (p, item, more = {}) => is(await a.post('/invoices', { patientId: p._id, items: [{ description: 'x', quantity: 1, unitPrice: 100000, ...item }], ...more }), 201).data;
  // Booked first, then the package is billed: one plan with 6 sessions.
  const p1 = await patient(a, 'Booked'); const v1 = await visit(p1, gfc._id); let l = await mine(p1); assert.deepEqual([l.length, l[0].totalSessions, l[0].upcoming.scheduledAt], [1, 1, v1.start]);
  const inv = await bill(p1, { packageId: pkg._id, treatmentId: gfc._id }); l = await mine(p1); assert.deepEqual([l.length, l[0].totalSessions, l[0].packageId._id, l[0]._id], [1, 6, pkg._id, inv.planId]);
  await visit(p1, gfc._id); l = await mine(p1); assert.deepEqual([l.length, l[0].totalSessions], [1, 6]); assert.equal((await a.get(`/treatment-sessions?planId=${l[0]._id}&status=Scheduled`)).data.length, 2);
  const seen = (await a.get(`/appointments/${v1._id}`)).data; assert.equal(seen.session.planId.status, 'Active'); is(await a.post(`/treatment-sessions/${seen.session._id}/complete`, {}), 200); assert.equal((await mine(p1))[0].completedSessions, 1);
  // Billed first; paying for one visit of a running plan makes no new plan; cancelling an unused bill takes its plan away.
  const p2 = await patient(a, 'Billed'); const i2 = await bill(p2, { treatmentId: gfc._id, quantity: 3 }); assert.equal((await mine(p2))[0].totalSessions, 3); await bill(p2, { treatmentId: gfc._id }); assert.equal((await mine(p2)).length, 1);
  is(await a.post(`/invoices/${i2._id}/cancel`, { reason: 'wrong' }), 200); assert.equal((await mine(p2))[0].status, 'Cancelled');
  // A cancelled visit leaves nothing behind. A consultation, and a bill that asks not to be counted, make no plan.
  const p3 = await patient(a, 'None'); const v3 = await visit(p3, gfc._id); is(await a.post(`/appointments/${v3._id}/status`, { status: 'Cancelled', note: 'x' }), 200); assert.equal((await mine(p3))[0].status, 'Cancelled');
  const p4 = await patient(a, 'Talk'); await visit(p4, talk._id); await bill(p4, { treatmentId: talk._id }); await bill(p4, { treatmentId: gfc._id }, { countSessions: false }); assert.equal((await mine(p4)).length, 0);
  // Older records: found, added once, and a finished visit uses a session that was billed.
  const p5 = await patient(a, 'Old'); const v5 = await visit(p5, gfc._id, 'Consultation'); for (const status of ['Checked In', 'Completed']) is(await a.post(`/appointments/${v5._id}/status`, { status }), 200);
  const b5 = await bill(p5, { treatmentId: gfc._id, quantity: 2 }, { countSessions: false }); await runAsTenant(a.id, () => M.Invoice.updateOne({ _id: b5._id }, { $unset: { tracked: 1 } }));
  const missing = async () => is(await a.get('/treatment-plans/missing?kind=hair'), 200).data.filter((x) => x.patient._id === p5._id); const old = await missing(); assert.deepEqual(old.map((x) => x.type), ['bill', 'visit']); assert.equal((await a.get('/treatment-plans/missing?kind=skin')).data.length, 0);
  const items = old.map((x) => ({ type: x.type, id: x.id })).reverse(); is(await b.post('/treatment-plans/missing', { items }), 404);
  await Promise.all([a.post('/treatment-plans/missing', { items }), a.post('/treatment-plans/missing', { items })]); is(await a.post('/treatment-plans/missing', { items }), 200);
  l = await mine(p5); assert.deepEqual([l.length, l[0].totalSessions, l[0].completedSessions, l[0].status], [1, 2, 1, 'Active']); assert.equal((await missing()).length, 0);
  assert.ok((await a.get('/packages?usable=true')).data.every((x) => x.active || !x.price)); assert.ok((await a.get('/packages?usable=true')).data.some((x) => !x.active));
});
test('billing: partial, over-payment, advance, double click, refunds, PDFs', async () => {
  const p = await patient(a, 'Money'); const inv = is(await a.post('/invoices', { patientId: p._id, items: [{ description: 'Peel', quantity: 2, unitPrice: 100000, discount: 20000, taxPercent: 18 }], total: 1 }), 201).data; assert.deepEqual([inv.subtotal, inv.discount, inv.tax, inv.total], [200000, 20000, 32400, 212400]);
  is(await a.post('/payments', { patientId: p._id, invoiceId: inv._id, amount: 999999999, method: 'Cash' }), 400); is(await a.post('/payments', { patientId: p._id, invoiceId: inv._id, amount: 100, method: 'Online' }), 400);
  const key = 'double-click-1'; const r = await Promise.all([1, 2, 3].map(() => a.post('/payments', { patientId: p._id, invoiceId: inv._id, amount: 100000, method: 'UPI', idempotencyKey: key }))); assert.equal(new Set(r.map((x) => is(x, 201).data._id)).size, 1); assert.equal((await a.get(`/invoices/${inv._id}`)).data.status, 'Partially Paid');
  const adv = is(await a.post('/payments', { patientId: p._id, amount: 200000, method: 'Cash' }), 201).data; assert.equal((await a.get(`/patients/${p._id}`)).data.summary.advance, 200000); is(await a.post(`/invoices/${inv._id}/apply-advance`), 200); const f = (await a.get(`/invoices/${inv._id}`)).data; assert.equal(f.status, 'Paid'); assert.equal(f.advance, 87600);
  is(await a.post('/refunds', { paymentId: adv._id, amount: 87600, reason: 'extra' }), 201); assert.equal((await a.get(`/invoices/${inv._id}`)).data.advance, 0); is(await a.post(`/invoices/${inv._id}/cancel`, { reason: 'x' }), 409); is(await a.post('/refunds', { paymentId: adv._id, amount: 112401, reason: 'too much' }), 400); is(await a.post('/refunds', { paymentId: adv._id, amount: 112400, reason: 'service cancelled' }), 201); is(await a.post('/refunds', { paymentId: r[0].data._id, amount: 100000, reason: 'service cancelled' }), 201); assert.equal((await a.get(`/invoices/${inv._id}`)).data.status, 'Refunded'); is(await S.rec.post('/refunds', { paymentId: adv._id, amount: 1, reason: 'x' }), 403);
  for (const u of [`/invoices/${inv._id}/pdf`, `/payments/${adv._id}/receipt`]) assert.equal(is(await a.get(u), 200).buf.toString('latin1', 0, 5), '%PDF-');
});
test('billing: two people paying the last balance together cannot over-pay', async () => {
  const p = await patient(a, 'Race'); const inv = (await a.post('/invoices', { patientId: p._id, items: [{ description: 'x', quantity: 1, unitPrice: 10000 }] })).data; const r = await Promise.all([1, 2, 3, 4].map((i) => a.post('/payments', { patientId: p._id, invoiceId: inv._id, amount: 10000, method: 'Cash', idempotencyKey: `race-key-${i}` }))); assert.equal(r.filter((x) => x.status === 201).length, 1); assert.equal((await a.get(`/invoices/${inv._id}`)).data.paid, 10000);
});
test('Razorpay for patients: forged success refused, webhook verified, no double payment', async () => {
  is(await a.post(`/invoices/${S.gfcInvoice}/online`, {}), 503); is(await a.put('/tenants/me/razorpay', { keyId: 'rzp_test_a', enabled: true }), 400); const s = is(await a.put('/tenants/me/razorpay', { keyId: 'rzp_test_a', keySecret: 'sec-a', webhookSecret: 'hook-a', enabled: true }), 200); assert.doesNotMatch(JSON.stringify(s.json), /sec-a|hook-a|Enc/); assert.doesNotMatch(JSON.stringify((await P.Tenant.findById(a.id).select('+razorpay.keySecretEnc')).toObject()), /sec-a/);
  const o = is(await a.post(`/invoices/${S.gfcInvoice}/online`, { amount: 500000 }), 200).data; const pay = { id: 'pay_A1', order_id: o.orderId, amount: 500000, currency: 'INR', status: 'captured' }; is(await a.post('/payments/online/confirm', { orderId: o.orderId, paymentId: 'pay_A1', signature: 'forged' }), 400);
  fake.payments.pay_A1 = { ...pay, status: 'failed' }; is(await a.post('/payments/online/confirm', { orderId: o.orderId, paymentId: 'pay_A1', signature: sign(`${o.orderId}|pay_A1`, 'sec-a') }), 409); fake.payments.pay_A1 = pay;
  const ev = { event: 'payment.captured', payload: { payment: { entity: pay } } }; is(await hook(`/webhooks/razorpay/clinic/${a.id}`, 'wrong', ev, 'e0'), 400); is(await hook(`/webhooks/razorpay/clinic/${b.id}`, 'hook-a', ev, 'e0'), 503); is(await hook(`/webhooks/razorpay/clinic/${a.id}`, 'hook-a', { ...ev, payload: { payment: { entity: { ...pay, amount: 1 } } } }, 'e01'), 400);
  await Promise.all([hook(`/webhooks/razorpay/clinic/${a.id}`, 'hook-a', ev, 'e1'), hook(`/webhooks/razorpay/clinic/${a.id}`, 'hook-a', ev, 'e2'), a.post('/payments/online/confirm', { orderId: o.orderId, paymentId: 'pay_A1', signature: sign(`${o.orderId}|pay_A1`, 'sec-a') })]); is(await hook(`/webhooks/razorpay/clinic/${a.id}`, 'hook-a', ev, 'e1'), 200);
  const inv = (await a.get(`/invoices/${S.gfcInvoice}`)).data; assert.equal(inv.paid, 500000); assert.equal(inv.payments.length, 1);
  fake.refuse = true; is(await a.post('/refunds', { paymentId: inv.payments[0]._id, amount: 100000, reason: 'r' }), 502); assert.equal((await a.get(`/invoices/${S.gfcInvoice}`)).data.refunded, 0); fake.refuse = false; assert.equal(is(await a.post('/refunds', { paymentId: inv.payments[0]._id, amount: 100000, reason: 'r' }), 201).data.status, 'Completed'); assert.equal((await a.get(`/invoices/${S.gfcInvoice}`)).data.refunded, 100000);
  const { url } = is(await a.get(`/invoices/${S.gfcInvoice}/pay-link`), 200).data; const token = url.split('/pay/')[1]; const pub = is(await call('alpha.localhost', 'GET', `/public/pay/${token}`), 200).data; assert.deepEqual(Object.keys(pub).sort(), ['balance', 'clinic', 'invoiceNo', 'online', 'paid', 'status', 'total']); is(await call('alpha.localhost', 'GET', `/public/pay/${S.gfcInvoice}.${'0'.repeat(32)}`), 404); is(await call('beta.localhost', 'GET', `/public/pay/${token}`), 404);
});

test('photos: consent needed, private links, fake images refused', async () => {
  is(await a.upload(`/patients/${S.pa._id}/images`, { kind: 'Before' }, PNG), 409); is(await a.post(`/patients/${S.pa._id}/consents`, { type: 'Photography', given: true, method: 'Signed Form' }), 201); const i = is(await a.upload(`/patients/${S.pa._id}/images`, { kind: 'Before', title: 'Front' }, PNG), 201).data; assert.equal(i.storageKey, undefined); is(await a.upload(`/patients/${S.pa._id}/images`, { kind: 'After' }, Buffer.from('<script>alert(1)</script>')), 400);
  const u = i.url.replace('/api/v1', ''); assert.ok(is(await call('alpha.localhost', 'GET', u), 200).buf.equals(PNG)); is(await call('alpha.localhost', 'GET', `${u}x`), 404); is(await call('alpha.localhost', 'GET', `/public/assets/${i._id}`), 404); is(await b.get(`/patients/${S.pa._id}/images`), 200); assert.equal((await b.get(`/patients/${S.pa._id}/images`)).data.length, 0); is(await b.del(`/patients/${S.pa._id}/images/${i._id}`), 404); is(await S.rec.get('/gallery'), 403); assert.equal((await a.get('/gallery')).data.length, 1);
  is(await a.post(`/patients/${S.pa._id}/consents`, { type: 'Photography', given: false, method: 'Verbal' }), 201); is(await a.upload(`/patients/${S.pa._id}/images`, { kind: 'After' }, PNG), 409);
});

test('website: edit, publish, no scripts, other clinic untouched, no patient data in public', async () => {
  const home = (await a.get('/websites/pages')).data.find((p) => p.slug === 'home'); is(await a.patch(`/websites/pages/${home._id}`, { draft: [{ type: 'hero', title: 'New headline', buttonLink: 'javascript:alert(1)' }] }), 400); is(await a.patch(`/websites/pages/${home._id}`, { draft: [{ type: 'hero', title: 'New headline', buttonLink: '/book' }] }), 200);
  assert.notEqual((await call('alpha.localhost', 'GET', '/public/pages/home')).data.sections[0].title, 'New headline'); is(await a.post(`/websites/pages/${home._id}/publish`, { published: true }), 200); assert.equal((await call('alpha.localhost', 'GET', '/public/pages/home')).data.sections[0].title, 'New headline'); assert.notEqual((await call('beta.localhost', 'GET', '/public/pages/home')).data.sections[0].title, 'New headline');
  is(await a.put('/websites/settings', { primaryColor: 'red' }), 400); is(await a.put('/websites/settings', { primaryColor: '#112233' }), 200); assert.equal((await call('alpha.localhost', 'GET', '/public/site')).data.primaryColor, '#112233');
  const logo = is(await a.upload('/websites/assets', { usage: 'Logo' }, PNG), 201).data; is(await b.put('/websites/settings', { logoAssetId: logo._id }), 400); is(await call('alpha.localhost', 'GET', logo.url.replace('/api/v1', '')), 200); is(await call('beta.localhost', 'GET', logo.url.replace('/api/v1', '')), 404);
  for (const u of ['/public/site', '/public/doctors', '/public/treatments', '/public/packages', '/public/reviews', '/public/gallery', '/public/blog']) assert.doesNotMatch(JSON.stringify(is(await call('alpha.localhost', 'GET', u), 200).json), /Asha|diagnosis|patientId|patientNo|storageKey|passwordHash/); is(await call('alpha.localhost', 'GET', '/public/patients'), 401);
  const post = is(await a.post('/websites/pages', { title: 'Hair care tips', type: 'blog' }), 201).data; assert.equal((await call('alpha.localhost', 'GET', '/public/blog')).data.length, 0); is(await a.post(`/websites/pages/${post._id}/publish`, { published: true }), 200); assert.equal((await call('alpha.localhost', 'GET', '/public/blog/hair-care-tips')).data.title, 'Hair care tips');
  is(await call('alpha.localhost', 'POST', '/public/enquiries', { body: { name: 'V', phone, message: 'hi', consent: true } }), 201); assert.equal((await S.rec.get('/websites/enquiries')).data.length, 1); assert.equal((await b.get('/websites/enquiries')).data.length, 0);
});
test('website themes: only the Super Admin gives them, one clinic at a time', async () => {
  const theme = async (h) => is(await call(`${h}.localhost`, 'GET', '/public/site'), 200).data; const put = (who, body, id = a.id) => who.put(`/superadmin/clinics/${id}/theme`, body); assert.equal((await theme('alpha')).theme, 'classic');
  is(await put(boss, { theme: 'nope' }), 400); is(await put(boss, { theme: 'noir' }), 200); let s = await theme('alpha'); assert.equal(s.theme, 'noir'); assert.equal(s.primaryColor, '#112233'); assert.equal((await theme('beta')).theme, 'classic');
  is(await put(boss, { theme: 'atlas', useColours: true }), 200); s = await theme('alpha'); assert.equal(s.primaryColor, '#3A1230'); assert.notEqual((await theme('beta')).primaryColor, '#3A1230');
  assert.ok([401, 403, 404].includes((await put(a, { theme: 'glow' })).status)); await a.put('/websites/settings', { siteTheme: 'glow', theme: 'glow' }); assert.equal((await theme('alpha')).theme, 'atlas');
  is(await boss.patch('/superadmin/themes/glow', { offered: false }), 200); is(await put(boss, { theme: 'glow' }), 409); is(await boss.patch('/superadmin/themes/classic', { offered: false }), 409); is(await boss.patch('/superadmin/themes/glow', { offered: true }), 200); is(await put(boss, { theme: 'glow' }, b.id), 200);
  assert.equal((await theme('beta')).designs, undefined); is(await put(boss, { theme: 'glow', designPicker: true }, b.id), 200); assert.ok((await theme('beta')).designs.length >= 7); assert.equal((await theme('alpha')).designs, undefined); is(await put(boss, { theme: 'glow' }, b.id), 200); assert.ok((await theme('beta')).designs); is(await put(boss, { theme: 'glow', designPicker: false }, b.id), 200); assert.equal((await theme('beta')).designs, undefined);
  const list = is(await boss.get('/superadmin/themes'), 200).data; assert.deepEqual(list.find((t) => t.key === 'atlas').clinics.map((c) => c.slug), ['alpha']);
  const t = is(await a.post('/treatments', { name: 'Lip care', kind: 'skin', durationMinutes: 30, price: 0, areas: ['lips'] }), 201).data; is(await a.patch(`/treatments/${t._id}`, { areas: ['moon'] }), 400); assert.deepEqual((await call('alpha.localhost', 'GET', '/public/treatments')).data.find((x) => x.name === 'Lip care').areas, ['lips']);
});
test('online booking', async () => {
  const day = nextDay(10).add(7, 'day'); const slots = is(await call('alpha.localhost', 'GET', `/public/slots?doctorId=${S.da._id}&date=${day.format('YYYY-MM-DD')}`), 200).data; assert.ok(slots.length > 5); const body = { firstName: 'Web', phone: '9000000001', doctorId: S.da._id, start: slots[0], consent: true }; is(await call('alpha.localhost', 'POST', '/public/book', { body: { ...body, consent: false } }), 400);
  const r = is(await call('alpha.localhost', 'POST', '/public/book', { body }), 201); assert.deepEqual(Object.keys(r.data).sort(), ['appointmentNo', 'start', 'status']); assert.equal(r.data.status, 'Pending'); is(await call('alpha.localhost', 'POST', '/public/book', { body: { ...body, firstName: 'Late' } }), 409); assert.equal((await a.get('/patients?q=Late')).data.length, 0); is(await call('alpha.localhost', 'POST', '/public/book', { body: { ...body, doctorId: S.db._id } }), 404);
});

test('plans: Starter cannot use Growth and Professional features', async () => {
  const c = await newClinic('starter1', 'starter'); for (const u of ['/packages', '/treatment-plans', '/inventory', '/reports/doctors']) assert.equal(is(await c.get(u), 402).error.code, 'FEATURE_NOT_IN_PLAN'); is(await c.get('/reports/patients'), 200); await doctor(c); is(await c.post('/doctors', { name: 'Second' }), 402); is(await c.put('/websites/settings', { tagline: 'x' }), 402); is(await c.get('/patients'), 200);
  is(await boss.put(`/superadmin/clinics/${c.id}/features`, { added: ['inventory'], removed: [] }), 200); is(await c.get('/inventory'), 200); is(await boss.patch('/superadmin/features/inventory', { enabled: false }), 200); is(await c.get('/inventory'), 402); is(await boss.patch('/superadmin/features/inventory', { enabled: true }), 200);
});
test('subscription: pay, upgrade credit, downgrade later, coupon, renewal, grace, expiry', async () => {
  const c = await newClinic('subs', 'starter'); is(await boss.post('/superadmin/coupons', { code: 'HALF', percentOff: 50, amountOff: 0, plans: ['starter'], cycle: 'any', maxUses: 1 }), 201);
  is(await c.post('/subscriptions/choose', { planId: S.plans.growth, cycle: 'monthly', couponCode: 'HALF' }), 400); const inv = is(await c.post('/subscriptions/choose', { planId: S.plans.starter, cycle: 'monthly', couponCode: 'half' }), 200).data.invoice; assert.equal(inv.total, 74950); is(await c.post('/subscriptions/choose', { planId: S.plans.enterprise, cycle: 'monthly' }), 400);
  const o = is(await c.post(`/subscriptions/invoices/${inv._id}/pay`), 200).data; is(await a.post(`/subscriptions/invoices/${inv._id}/pay`), 404); is(await hook('/webhooks/razorpay/platform', 'platform-hook', { event: 'payment.failed', payload: { payment: { entity: { id: 'pay_S0', order_id: o.orderId, error_description: 'declined' } } } }, 's0'), 200); assert.equal((await boss.get('/superadmin/payments?status=Failed')).data.length, 1);
  const pay = { id: 'pay_S1', order_id: o.orderId, amount: 74950, currency: 'INR', status: 'captured' }; const ev = { event: 'payment.captured', payload: { payment: { entity: pay } } }; is(await hook('/webhooks/razorpay/platform', 'bad', ev, 's1'), 400); await Promise.all(['s1', 's2', 's3'].map((i) => hook('/webhooks/razorpay/platform', 'platform-hook', ev, i))); fake.payments.pay_S1 = pay; is(await c.post('/subscriptions/confirm', { orderId: o.orderId, paymentId: 'pay_S1', signature: sign(`${o.orderId}|pay_S1`, 'platform-secret') }), 200);
  let sub = (await c.get('/subscriptions')).data.subscription; assert.equal(sub.status, 'Active'); assert.equal(await P.PlatformPayment.countDocuments({ gatewayPaymentId: 'pay_S1', status: 'Success' }), 1); assert.ok(dayjs(sub.periodEnd).diff(dayjs(), 'day') > 40, 'trial days kept');
  await P.Subscription.updateOne({ tenantId: c.id }, { periodStart: dayjs().subtract(15, 'day'), periodEnd: dayjs().add(15, 'day') }); const up = is(await c.post('/subscriptions/choose', { planId: S.plans.professional, cycle: 'monthly' }), 200).data.invoice; assert.equal(up.type, 'Upgrade'); assert.ok(Math.abs(up.credit - 74950) < 5); is(await boss.post(`/superadmin/invoices/${up._id}/mark-paid`, { method: 'UPI', reference: 'utr1' }), 200); is(await boss.post(`/superadmin/invoices/${up._id}/mark-paid`, { method: 'UPI', reference: 'utr1' }), 409); assert.equal((await c.get('/subscriptions')).data.subscription.planId.code, 'professional'); is(await c.get('/inventory'), 200);
  assert.equal(is(await c.post('/subscriptions/choose', { planId: S.plans.growth, cycle: 'monthly' }), 200).data.scheduled, true); await P.Subscription.updateOne({ tenantId: c.id }, { periodEnd: dayjs().add(2, 'day') }); await runSubscriptionCycle(); await runSubscriptionCycle(); const ren = await P.PlatformInvoice.find({ tenantId: c.id, type: 'Renewal', status: 'Pending' }); assert.equal(ren.length, 1); assert.equal(ren[0].total, 249900);
  await runSubscriptionCycle(dayjs().add(3, 'day').toDate()); assert.equal((await P.Subscription.findOne({ tenantId: c.id })).status, 'Past Due'); is(await c.post('/patients', { firstName: 'InGrace', phone }), 201); await runSubscriptionCycle(dayjs().add(20, 'day').toDate()); assert.equal((await P.Subscription.findOne({ tenantId: c.id })).status, 'Expired'); assert.equal(is(await c.post('/patients', { firstName: 'No', phone }), 402).error.code, 'SUBSCRIPTION_EXPIRED'); is(await c.get('/patients'), 200);
  await P.Subscription.updateMany({ tenantId: { $ne: c.id }, status: 'Expired', trialEndsAt: { $gt: new Date() } }, { status: 'Trial' }); // the clock moved for every clinic
  is(await boss.post(`/superadmin/invoices/${ren[0]._id}/mark-paid`, { method: 'Bank Transfer', reference: 'n1' }), 200); sub = (await c.get('/subscriptions')).data.subscription; assert.equal(sub.status, 'Active'); assert.equal(sub.planId.code, 'growth'); is(await c.post('/subscriptions/cancel', { reason: 'closing' }), 200); is(await c.post('/subscriptions/undo-cancel'), 200); assert.equal(is(await c.get(`/subscriptions/invoices/${ren[0]._id}/pdf`), 200).buf.toString('latin1', 0, 5), '%PDF-');
});
test('suspended clinic is closed at once', async () => {
  const c = await newClinic('susp', 'starter'); is(await boss.post(`/superadmin/clinics/${c.id}/status`, { status: 'Suspended', reason: 'test' }), 200); assert.equal(is(await c.get('/patients'), 403).error.code, 'SUSPENDED'); is(await call(c.host, 'GET', '/public/site'), 403); is(await boss.post(`/superadmin/clinics/${c.id}/status`, { status: 'Active' }), 200); is(await c.get('/patients'), 200);
});
test('platform: dashboard, analytics, support role limits, tickets, no patient details', async () => {
  const d = is(await boss.get('/superadmin/dashboard'), 200).data; assert.ok(d.cards.totalClinics >= 5 && d.cards.mrr > 0 && d.cards.arr === d.cards.mrr * 12); is(await boss.get('/superadmin/analytics'), 200); assert.doesNotMatch(JSON.stringify(is(await boss.get(`/superadmin/clinics/${a.id}`), 200).json), /Asha|passwordHash|Enc"/);
  const u = is(await boss.post('/superadmin/users', { name: 'Sup', email: 'sup@example.com', role: 'support' }), 201).data; const sup = await new Client('admin.localhost').first(u.email, u.temporaryPassword); is(await sup.get('/superadmin/clinics'), 200); is(await sup.get('/superadmin/payments'), 403); is(await sup.post('/superadmin/plans', {}), 403); is(await sup.get('/superadmin/users'), 403);
  const t = is(await a.post('/tickets', { subject: 'Help', message: 'Hi', priority: 'High' }), 201).data; is(await b.post(`/tickets/${t._id}/reply`, { message: 'x' }), 404); is(await sup.patch(`/superadmin/tickets/${t._id}`, { reply: 'Hello' }), 200); assert.equal((await a.get('/tickets')).data[0].messages.length, 2); is(await boss.post('/superadmin/notifications', { subject: 'News', message: 'Update', byEmail: true, audience: 'all' }), 201); assert.ok((await a.get('/notifications/inbox')).data.items.some((n) => n.subject === 'News')); assert.ok(!(await S.rec.get('/notifications/inbox')).data.items.some((n) => n.subject === 'News')); is(await boss.get('/superadmin/audit'), 200); is(await boss.get('/superadmin/settings'), 200);
  is(await a.post('/domains', { host: 'evil.localhost' }), 400); const dm = is(await a.post('/domains', { host: 'www.alpha-clinic.example' }), 201).data; assert.equal(dm.verified, false); is(await call('www.alpha-clinic.example', 'GET', '/public/site'), 404); is(await b.post('/domains', { host: 'www.alpha-clinic.example' }), 409);
});
test('messages: reminders go once, WhatsApp template used, consent respected', async () => {
  is(await a.put('/tenants/me/whatsapp', { phoneNumberId: '12345', token: 'wa-token', enabled: true }), 200); const tpl = (await a.get('/notifications/templates')).data.find((t) => t.trigger === 'appointment_reminder'); is(await a.put(`/notifications/templates/${tpl._id}`, { email: tpl.email, whatsapp: true, inApp: false, subject: tpl.subject, body: tpl.body, whatsappTemplate: 'appt_reminder', hoursBefore: 24 }), 200);
  const d = await doctor(a, 'Dr Soon'); const soon = dayjs().add(5, 'hour').startOf('hour').toISOString(); const p1 = await patient(a, 'Remind', { email: 'r@example.com' }); const p2 = await patient(a, 'Quiet'); is(await a.post(`/patients/${p2._id}/consents`, { type: 'WhatsApp and Email Messages', given: false, method: 'Verbal' }), 201); is(await a.post('/appointments', { patientId: p1._id, doctorId: d._id, start: soon, minutes: 15, outsideHours: true }), 201); is(await a.post('/appointments', { patientId: p2._id, doctorId: d._id, start: dayjs(soon).add(15, 'minute').toISOString(), minutes: 15, outsideHours: true }), 201);
  await runJobs(); await runJobs(); const sent = fake.whatsapp.filter((w) => w.template.name === 'appt_reminder'); assert.equal(sent.length, 1); assert.equal(sent[0].to, '919876543210'); assert.equal(sent[0].template.components[0].parameters[0].text, 'Remind'); const log = (await a.get('/notifications/log?limit=100')).data; assert.ok(log.some((n) => n.status === 'Skipped' && /does not want/.test(n.error))); assert.ok(log.some((n) => n.channel === 'email' && n.status === 'Skipped' && /not set up/.test(n.error))); is(await call('api.localhost', 'POST', '/internal/jobs/run', { headers: { 'x-jobs-secret': 'no' } }), 401);
});
test('reports: all 12 work, as page and CSV; numbers match', async () => {
  const list = is(await a.get('/reports'), 200).data; assert.equal(list.length, 12); const to = dayjs().add(20, 'day').format('YYYY-MM-DD'); const from = dayjs().subtract(1, 'day').format('YYYY-MM-DD'); for (const r of list) { is(await a.get(`/reports/${r.key}?from=${from}&to=${to}`), 200); is(await a.get(`/reports/${r.key}?from=${from}&to=${to}&format=csv`), 200); }
  const cure = (await a.get('/treatments?limit=1')).data[0]; const old = (await a.get('/appointments?limit=1')).data[0]; const ago = dayjs().subtract(3, 'day');
  const past = await runAsTenant(a.id, () => M.Appointment.create({ appointmentNo: 'APT-OLD', patientId: old.patientId._id, doctorId: old.doctorId._id, treatmentId: cure._id, type: 'Treatment Session', start: ago.toDate(), end: ago.add(30, 'minute').toDate(), status: 'Completed' }));
  const home = is(await a.get('/reports/dashboard'), 200).data; const booked = home.today.filter((x) => !['Cancelled', 'No Show'].includes(x.status)).length; // the seven days start with today, and what comes next is never today
  assert.equal(home.week.length, 7); assert.equal(home.week[0].visits, booked); assert.ok(home.next.length <= 5 && home.next.every((x) => dayjs(x.start).isAfter(dayjs()) && !home.today.some((t) => t._id === x._id))); assert.deepEqual(home.popular.map((x) => [x.name, x.visits]), [[cure.name, 1]]); assert.equal(typeof home.money.lastMonth, 'number'); await runAsTenant(a.id, () => M.Appointment.deleteOne({ _id: past._id }));
  const c = (await a.get(`/reports/collection?from=${from}&to=${to}`)).data; const pays = (await a.get('/payments?limit=100')).data; const refs = (await a.get('/refunds?limit=100')).data.filter((r) => r.status !== 'Failed'); assert.equal(c.cards[0].value, pays.reduce((n, p) => n + p.amount, 0) - refs.reduce((n, r) => n + r.amount, 0)); is(await a.get('/reports/constructor'), 404); is(await S.rec.get('/reports/revenue'), 403); for (const u of [a, S.rec, S.ther, S.acc]) is(await u.get('/reports/dashboard'), 200); assert.equal((await S.ther.get('/reports/dashboard')).data.money, undefined);
});
test('reports: the overview gives the same numbers as each report, with the earlier dates beside them', async () => {
  const at = `from=${dayjs().startOf('month').format('YYYY-MM-DD')}&to=${dayjs().format('YYYY-MM-DD')}`; const o = is(await a.get(`/reports/overview?${at}`), 200).data; assert.equal(Object.keys(o.reports).length, 12);
  for (const [k, v] of Object.entries(o.reports)) { const d = is(await a.get(`/reports/${k}?${at}`), 200).data; assert.deepEqual(d.cards, v.cards, k); if (d.points) assert.equal(d.points.reduce((n, x) => n + x.value, 0), d.cards[0].value, `${k} trend`); assert.equal(Boolean(d.previous), !['outstanding', 'inventory'].includes(k)); }
  const pay = (await a.get(`/reports/collection?${at}`)).data; assert.equal(pay.parts[0].items.reduce((n, x) => n + x.value, 0), pay.cards[1].value); const ap = (await a.get(`/reports/appointments?${at}`)).data; assert.equal(ap.parts[0].items.reduce((n, x) => n + x.value, 0), ap.cards[0].value); assert.equal(ap.parts[1].items.reduce((n, x) => n + x.value, 0), ap.parts[2].items.reduce((n, x) => n + x.value, 0));
  const old = (await a.get(`/reports/collection?from=${o.previous.from}&to=${o.previous.to}`)).data; assert.equal(pay.cards[0].before, old.cards[0].value);
  assert.equal(is(await S.rec.get('/reports/overview'), 200).data.reports.revenue, undefined); const lead = (f, t) => { const b = earlier(range({ from: f, to: t })); return [b.from, b.to].map((d) => dayjs(d).tz('Asia/Kolkata').format('YYYY-MM-DD')).join(' '); };
  assert.equal(lead('2026-12-01', '2026-12-28'), '2026-11-01 2026-11-28'); assert.equal(lead('2026-11-01', '2026-11-30'), '2026-10-01 2026-10-31'); assert.equal(lead('2026-03-01', '2026-03-30'), '2026-02-01 2026-02-28'); assert.equal(lead('2026-01-01', '2026-12-28'), '2025-01-01 2025-12-28'); assert.equal(lead('2026-12-01', '2026-12-01'), '2026-11-30 2026-11-30'); assert.equal(lead('2026-12-22', '2026-12-28'), '2026-12-15 2026-12-21');
});
test('patient erase removes medical data and keeps money records', async () => {
  const p = await patient(a, 'Forget', { email: 'f@example.com', allergies: 'x' }); is(await a.post('/notes', { patientId: p._id, type: 'Consultation', diagnosis: 'd' }), 201); is(await a.post('/payments', { patientId: p._id, amount: 100, method: 'Cash' }), 201); is(await a.post(`/patients/${p._id}/erase`, { patientNo: 'PAT-0', reason: 'asked' }), 400); is(await a.post(`/patients/${p._id}/erase`, { patientNo: p.patientNo, reason: 'asked' }), 200); const g = (await a.get(`/patients/${p._id}`)).data; assert.equal(g.firstName, 'Erased'); assert.equal(g.email, undefined); assert.equal((await a.get(`/notes?patientId=${p._id}`)).data.length, 0); assert.equal((await a.get(`/payments?patientId=${p._id}`)).data.length, 1);
});
test('CORS: unknown websites are not allowed', async () => {
  const bad = await call('api.localhost', 'GET', '/plans', { headers: { origin: 'https://evil.example' } }); assert.equal(bad.headers['access-control-allow-origin'], undefined); const good = await call('api.localhost', 'GET', '/public/site', { headers: { origin: 'http://alpha.localhost:5300' } }); assert.equal(good.headers['access-control-allow-origin'], 'http://alpha.localhost:5300'); assert.equal(good.data.name, 'alpha Clinic');
});

test('one service: the backend sends the website, and a free host opens clinics by path', { skip: !fs.existsSync(new URL('../client/index.html', import.meta.url)) }, async () => {
  const page = (host, path) => new Promise((yes, no) => { http.get({ host: '127.0.0.1', port, path, headers: { host } }, (r) => { let s = ''; r.on('data', (d) => { s += d; }); r.on('end', () => yes({ status: r.statusCode, s })); }).on('error', no); });
  const free = 'clinicos-1234.asia-south1.run.app'; const root = await page(free, '/'); assert.match(root.s, new RegExp(`name="clinicos-root" content="${free}"`)); assert.doesNotMatch(root.s, /noindex/);
  const name = is(await call('alpha.localhost', 'GET', '/public/site'), 200).data.name; for (const [h, p] of [[free, '/alpha'], ['alpha.localhost', '/']]) { const r = await page(h, p); assert.ok(r.s.includes(name), `${h}${p}`); assert.doesNotMatch(r.s, /noindex/); }
  assert.match((await page(free, '/alpha/admin')).s, /noindex/); assert.match((await page(free, '/admin')).s, /noindex/); assert.match((await page('alpha.localhost', '/')).s, /content="localhost"/); assert.equal((await page(free, '/assets/old.js')).status, 404);
  const logo = is(await a.upload('/websites/assets', { usage: 'Logo' }, PNG), 201).data.url.replace('/api/v1', ''); is(await call(free, 'GET', logo, { headers: { referer: `https://${free}/alpha` } }), 200); is(await call(free, 'GET', logo, { headers: { referer: `https://${free}/beta` } }), 404);
});

test('the short memory never hides a change: suspend, plan features and role work at once', async () => {
  const id = (await P.Tenant.findOne({ slug: 'alpha' }).lean())._id; const open = () => a.get('/patients'); is(await open(), 200);
  await P.Tenant.updateOne({ _id: id }, { status: 'Suspended' }); assert.equal((await open()).status, 403); await P.Tenant.updateOne({ _id: id }, { status: 'Active' }); is(await open(), 200);
  await P.FeatureModule.updateOne({ key: 'patients' }, { enabled: false }); assert.equal((await open()).error.code, 'FEATURE_NOT_IN_PLAN'); await P.FeatureModule.updateOne({ key: 'patients' }, { enabled: true }); is(await open(), 200);
  await runAsTenant(id, async () => { const r = await M.Role.findOne({ key: 'owner' }).lean(); await M.Role.updateOne({ _id: r._id }, { permissions: r.permissions.filter((p) => p !== 'patients.read') }); assert.equal((await open()).status, 403); await M.Role.updateOne({ _id: r._id }, { permissions: r.permissions }); }); is(await open(), 200);
});

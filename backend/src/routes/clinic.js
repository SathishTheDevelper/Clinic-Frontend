import { AREAS } from '../lib/themes.js';
import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { encrypt, temporaryPassword } from '../lib/crypto.js';
import { dayjs, range } from '../lib/dates.js';
import { AppError, badRequest, conflict, forbidden, notFound, paymentRequired } from '../lib/errors.js';
import { body, created, escapeRegex, ok, paginate, str } from '../lib/http.js';
import { ALL_PERMISSIONS, PERMISSIONS } from '../lib/permissions.js';
import { colour, email, id, need, opt, optDate, optEmail, optId, optPhone, paise, percent, phone, text, z } from '../lib/schema.js';
import { revokeUser } from '../lib/tokens.js';
import { can, feature } from '../middleware/index.js';
import { Appointment, ClinicAuditLog, ClinicUser, Doctor, DoctorSchedule, FollowUp, InventoryItem, Notification, NotificationTemplate, Patient, Role, Treatment, TreatmentCategory, TreatmentPackage, TreatmentPlan, TreatmentSession, Expense, StockMovement } from '../models/clinic.js';
import { Domain, Tenant } from '../models/platform.js';
import { NEXT_STATUS, book, changeStatus, freeSlots, reschedule, visitsOnLeave } from '../services/booking.js';
import { addMissing, missingPlans, cancelPlan, completeSession, createPlan, extendPlan, moveStock } from '../services/plans.js';
import { TRIGGERS } from '../services/notify.js';
import { hashPassword, slugify } from '../services/provision.js';
import { tx } from '../lib/tx.js';
import { assessment, idParam } from './patients.js';
import { addDomain, customHost, verifyDomain } from './superadmin.js';

const router = () => { const r = Router(); r.param('id', idParam); return r; };
const oid = (v) => (id.safeParse(v).success ? v : undefined);
const like = (v) => new RegExp(escapeRegex(v), 'i');
const PATIENT = { path: 'patientId', select: 'firstName lastName patientNo phone' }; const DOCTOR = { path: 'doctorId', select: 'name color' }; const TREATMENT = { path: 'treatmentId', select: 'name kind' };

/* ---------- Doctors ---------- */
export const doctors = router();
const doctorShape = { name: need(100), specialization: opt(120), qualification: opt(150), registrationNo: opt(60), experienceYears: z.number().min(0).max(70).nullable().optional(), phone: optPhone, email: optEmail, consultationFee: paise.optional(), bio: opt(3000), color: colour.optional(), photoAssetId: optId, showOnWebsite: z.boolean().optional(), active: z.boolean().optional() };
const roomForDoctor = async (req, skip) => { if (!req.features.includes('multiple_doctors') && await Doctor.countDocuments({ active: true, ...(skip && { _id: { $ne: skip } }) }) >= 1) throw paymentRequired('Your plan allows one active doctor. Upgrade to add more.', 'FEATURE_NOT_IN_PLAN'); };
doctors.get('/', can('doctors.read', 'appointments.read'), async (req, res) => { const f = {}; if (str(req.query.active)) f.active = req.query.active === 'true'; if (str(req.query.q)) f.$or = [{ name: like(str(req.query.q)) }, { specialization: like(str(req.query.q)) }]; const r = await paginate(Doctor, f, req, { sort: 'name' }); ok(res, r.items, r.meta); });
doctors.post('/', can('doctors.write'), body(z.object(doctorShape)), async (req, res) => {
  if (req.body.active !== false) await roomForDoctor(req);
  const d = await Doctor.create(req.body); await DoctorSchedule.create({ doctorId: d._id, slotMinutes: 30, weekly: [1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '10:00', end: '18:00' })) });
  await audit(req, 'doctor.create', { entity: 'Doctor', id: d._id, summary: `Doctor ${d.name} added` }); created(res, d);
});
doctors.get('/:id', can('doctors.read'), async (req, res) => { const d = await Doctor.findById(req.params.id).lean(); if (!d) throw notFound(); ok(res, { ...d, schedule: await DoctorSchedule.findOne({ doctorId: d._id }).lean() }); });
doctors.patch('/:id', can('doctors.write'), body(z.object(doctorShape).partial()), async (req, res) => { const d = await Doctor.findById(req.params.id); if (!d) throw notFound(); if (req.body.active && !d.active) await roomForDoctor(req, d._id); d.set(req.body); await d.save(); await audit(req, 'doctor.update', { entity: 'Doctor', id: d._id, summary: `Doctor ${d.name} updated` }); ok(res, d); });
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5][05]$/, 'Use a time like 10:00, in 5-minute steps');
doctors.put('/:id/schedule', can('doctors.write'), body(z.object({ slotMinutes: z.number().int().min(5).max(240).multipleOf(5), weekly: z.array(z.object({ day: z.number().int().min(0).max(6), start: hhmm, end: hhmm }).refine((w) => w.start < w.end, 'End time must be after start time')).max(28), leaves: z.array(z.object({ from: z.coerce.date(), to: z.coerce.date(), reason: opt(150) }).refine((l) => l.from <= l.to, 'Leave end must be after start')).max(100), checkVisits: z.boolean().optional() })), async (req, res) => {
  if (!(await Doctor.exists({ _id: req.params.id }))) throw notFound(); const { checkVisits, ...times } = req.body;
  const n = checkVisits ? (await visitsOnLeave(req.tenant, req.params.id, times.leaves)).length : 0; if (n) throw new AppError(409, `${n} ${n === 1 ? 'patient is' : 'patients are'} already booked on the leave days`, 'LEAVE_HAS_VISITS');
  const s = await DoctorSchedule.findOneAndUpdate({ doctorId: req.params.id }, { $set: times }, { upsert: true, returnDocument: 'after' }); await audit(req, 'doctor.schedule', { entity: 'Doctor', id: req.params.id, summary: 'Doctor timings changed' }); ok(res, s);
});
/** `days` holds the leave days as 2026-01-05~2026-01-07, with commas between them. */
doctors.get('/:id/leave-visits', can('doctors.write'), async (req, res) => {
  const leaves = str(req.query.days).split(',').slice(0, 100).map((d) => /^(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})$/.exec(d)).filter((m) => m && dayjs(m[1]).isValid() && dayjs(m[2]).isValid()).map((m) => ({ from: dayjs.tz(m[1], req.tenant.timezone), to: dayjs.tz(m[2], req.tenant.timezone) }));
  const list = await visitsOnLeave(req.tenant, req.params.id, leaves); ok(res, { count: list.length, visits: req.permissions.has('appointments.read') ? list : [] });
});
doctors.get('/:id/slots', can('appointments.read'), async (req, res) => ok(res, await freeSlots(req.tenant, req.params.id, str(req.query.date), Math.min(480, Math.max(5, Number(req.query.minutes) || 30)))));

/* ---------- Appointments ---------- */
export const appointments = router(); appointments.use(feature('appointments'));
function apptFilter(req) {
  const f = {}; const { from, to } = range(req.query, req.tenant.timezone); if (str(req.query.from) || str(req.query.to)) f.start = { $gte: from, $lte: to };
  for (const k of ['doctorId', 'treatmentId', 'patientId']) if (oid(req.query[k])) f[k] = req.query[k]; if (str(req.query.status)) f.status = { $in: str(req.query.status).split(',') }; if (str(req.query.source)) f.source = str(req.query.source); return f;
}
appointments.get('/', can('appointments.read'), async (req, res) => {
  const f = apptFilter(req); const q = str(req.query.q);
  if (q) { const r = like(q); f.$or = [{ appointmentNo: r }, { patientId: { $in: (await Patient.find({ $or: [{ firstName: r }, { lastName: r }, { phone: r }] }).select('_id').limit(500).lean()).map((p) => p._id) } }]; }
  const r = await paginate(Appointment, f, req, { sort: '-start', sortable: ['start'], populate: [PATIENT, DOCTOR, TREATMENT], max: 1000 }); ok(res, r.items.map((a) => ({ ...a, next: NEXT_STATUS[a.status] })), r.meta);
});
const bookShape = { doctorId: id, start: z.coerce.date(), minutes: z.number().int(), roomId: optId, outsideHours: z.boolean().optional(), note: opt(1000) };
appointments.post('/', can('appointments.write'), body(z.object({ ...bookShape, patientId: id, treatmentId: optId, sessionId: optId, type: z.enum(['Consultation', 'Treatment Session', 'Follow-up']).optional(), source: z.enum(['Reception', 'Phone', 'Follow-up']).optional(), status: z.enum(['Pending', 'Confirmed']).optional(), followUpId: optId })), async (req, res) => {
  const { followUpId, ...d } = req.body; const a = await book(req.tenant, req.user.name, d, { track: req.features.includes('treatments') }); if (followUpId) await FollowUp.updateOne({ _id: followUpId, patientId: a.patientId }, { status: 'Booked', appointmentId: a._id });
  await audit(req, 'appointment.create', { entity: 'Appointment', id: a._id, patientId: a.patientId, summary: `Appointment ${a.appointmentNo} booked` }); created(res, a);
});
appointments.get('/:id', can('appointments.read'), async (req, res) => { const a = await Appointment.findById(req.params.id).populate([PATIENT, DOCTOR, TREATMENT]).lean(); if (!a) throw notFound(); const session = a.sessionId && await TreatmentSession.findById(a.sessionId).select('number status planId').populate({ path: 'planId', select: 'status' }).lean(); ok(res, { ...a, session, next: NEXT_STATUS[a.status] }); });
appointments.post('/:id/reschedule', can('appointments.write'), body(z.object({ ...bookShape, doctorId: id.optional() })), async (req, res) => { const a = await reschedule(req.tenant, req.user.name, req.params.id, req.body); await audit(req, 'appointment.reschedule', { entity: 'Appointment', id: a._id, patientId: a.patientId, summary: `Appointment ${a.appointmentNo} moved` }); ok(res, a); });
appointments.post('/:id/status', can('appointments.write'), body(z.object({ status: z.enum(['Confirmed', 'Checked In', 'In Consultation', 'Completed', 'Cancelled', 'No Show']), note: opt(500) })), async (req, res) => { const a = await changeStatus(req.tenant, req.user.name, req.params.id, req.body.status, req.body.note); await audit(req, 'appointment.status', { entity: 'Appointment', id: a._id, patientId: a.patientId, summary: `Appointment ${a.appointmentNo}: ${a.status}` }); ok(res, a); });

/* ---------- Treatments, categories, packages ---------- */
export const treatments = router();
treatments.get('/categories', can('treatments.read'), async (_req, res) => ok(res, await TreatmentCategory.find().sort('kind name').lean()));
treatments.post('/categories', can('treatments.write'), feature('treatments'), body(z.object({ name: need(80), kind: z.enum(['hair', 'skin']) })), async (req, res) => created(res, await TreatmentCategory.create(req.body)));
const treatmentShape = { name: need(120), kind: z.enum(['hair', 'skin']), categoryId: optId, description: opt(500), content: opt(8000), durationMinutes: z.number().int().min(5).max(480).multipleOf(5), price: paise, taxPercent: percent.optional(), defaultSessions: z.number().int().min(1).max(100).optional(), areas: z.array(z.enum(AREAS)).max(18).optional(), aftercare: opt(3000), imageAssetId: optId, showOnWebsite: z.boolean().optional(), active: z.boolean().optional() };
treatments.get('/', can('treatments.read', 'appointments.read'), async (req, res) => { const f = {}; if (['hair', 'skin'].includes(req.query.kind)) f.kind = req.query.kind; if (str(req.query.active)) f.active = req.query.active === 'true'; if (str(req.query.q)) f.name = like(str(req.query.q)); const r = await paginate(Treatment, f, req, { sort: 'name', populate: [{ path: 'categoryId', select: 'name' }] }); ok(res, r.items, r.meta); });
treatments.post('/', can('treatments.write'), feature('treatments'), body(z.object(treatmentShape)), async (req, res) => { let slug = slugify(req.body.name) || 'treatment'; if (await Treatment.exists({ slug })) slug += `-${Date.now().toString(36).slice(-4)}`; const t = await Treatment.create({ ...req.body, slug }); await audit(req, 'treatment.create', { entity: 'Treatment', id: t._id, summary: `Treatment ${t.name} added` }); created(res, t); });
treatments.patch('/:id', can('treatments.write'), body(z.object(treatmentShape).partial()), async (req, res) => { const t = await Treatment.findById(req.params.id); if (!t) throw notFound(); t.set(req.body); await t.save(); await audit(req, 'treatment.update', { entity: 'Treatment', id: t._id, summary: `Treatment ${t.name} updated` }); ok(res, t); });

export const packages = router(); packages.use(feature('packages'));
const packageShape = { name: need(120), treatmentId: id, description: opt(1000), totalSessions: z.number().int().min(1).max(100), price: paise, discount: paise.optional(), taxPercent: percent.optional(), validityDays: z.number().int().min(1).max(3650).optional(), showOnWebsite: z.boolean().optional(), active: z.boolean().optional() };
const checkPackage = (p) => { if ((p.discount || 0) > p.price) throw badRequest('Discount is more than the price'); if (p.active && !p.price) throw badRequest('Set a price before you switch this package on'); };
packages.get('/', can('treatments.read'), async (req, res) => {
  // usable: on sale, or new and only waiting for a price. A package with a price that was switched off stays hidden.
  const f = {}; if (str(req.query.active)) f.active = req.query.active === 'true'; if (req.query.usable === 'true') f.$or = [{ active: true }, { price: { $in: [0, null] } }]; if (str(req.query.q)) f.name = like(str(req.query.q)); const r = await paginate(TreatmentPackage, f, req, { sort: 'name', populate: [TREATMENT] });
  const use = await TreatmentPlan.aggregate([{ $match: { packageId: { $in: r.items.map((p) => p._id) }, status: 'Active' } }, { $group: { _id: '$packageId', plans: { $sum: 1 }, left: { $sum: { $subtract: ['$totalSessions', '$completedSessions'] } } } }]);
  ok(res, r.items.map((p) => { const u = use.find((x) => String(x._id) === String(p._id)); return { ...p, activePlans: u?.plans || 0, sessionsLeft: u?.left || 0 }; }), r.meta);
});
packages.post('/', can('treatments.write'), body(z.object(packageShape)), async (req, res) => { checkPackage({ active: true, ...req.body }); const p = await TreatmentPackage.create(req.body); await audit(req, 'package.create', { entity: 'TreatmentPackage', id: p._id, summary: `Package ${p.name} added` }); created(res, p); });
packages.patch('/:id', can('treatments.write'), body(z.object(packageShape).partial()), async (req, res) => { const p = await TreatmentPackage.findById(req.params.id); if (!p) throw notFound(); p.set(req.body); checkPackage(p); await p.save(); await audit(req, 'package.update', { entity: 'TreatmentPackage', id: p._id, summary: `Package ${p.name} updated` }); ok(res, p); });

/* ---------- Plans and sessions ---------- */
const CLIN = ['assessment', 'diagnosis', 'recommendation']; const SCLIN = ['procedureNotes', 'reaction', 'parameters'];
const hide = (req, o, keys) => { if (req.permissions.has('clinical.read')) return o; const c = { ...o }; keys.forEach((k) => delete c[k]); return c; };
export const plans = router(); plans.use(feature('treatments'));
plans.get('/', can('sessions.read', 'plans.write', 'clinical.read', 'patients.read'), async (req, res) => {
  const f = {}; if (['hair', 'skin'].includes(req.query.kind)) f.kind = req.query.kind; if (str(req.query.status)) f.status = str(req.query.status); for (const k of ['patientId', 'doctorId', 'treatmentId']) if (oid(req.query[k])) f[k] = req.query[k];
  if (str(req.query.q)) { const x = like(str(req.query.q)); f.$or = [{ planNo: x }, { patientId: { $in: (await Patient.find({ $or: [{ firstName: x }, { lastName: x }, { phone: x }] }).select('_id').limit(500).lean()).map((p) => p._id) } }]; }
  const r = await paginate(TreatmentPlan, f, req, { populate: [PATIENT, DOCTOR, TREATMENT, { path: 'packageId', select: 'name' }] });
  const next = await TreatmentSession.find({ planId: { $in: r.items.map((p) => p._id) }, status: 'Scheduled' }).sort('scheduledAt').select('planId number scheduledAt').lean();
  ok(res, r.items.map((p) => ({ ...hide(req, p, CLIN), remainingSessions: p.totalSessions - p.completedSessions, upcoming: next.find((s) => String(s.planId) === String(p._id)) || null })), r.meta);
});
plans.post('/', can('plans.write'), body(z.object({ patientId: id, packageId: optId, treatmentId: optId, totalSessions: z.number().int().min(1).max(100).nullable().optional(), doctorId: optId, therapistId: optId, startDate: optDate, firstSessionAt: optDate, gapDays: z.number().int().min(1).max(365).nullable().optional(), createInvoice: z.boolean().optional(), dueDate: optDate, assessment, diagnosis: opt(3000), recommendation: opt(3000) }).refine((d) => d.packageId || d.treatmentId, 'Choose a package or a treatment')), async (req, res) => {
  if (req.body.packageId && !req.features.includes('packages')) throw paymentRequired('Your plan does not include packages', 'FEATURE_NOT_IN_PLAN');
  if ((req.body.diagnosis || req.body.recommendation || Object.values(req.body.assessment || {}).some(Boolean)) && !req.permissions.has('clinical.write')) throw forbidden('Only clinical staff can enter diagnosis and assessment');
  const p = await createPlan(req.tenant, req.user.name, req.body); await audit(req, 'plan.create', { entity: 'TreatmentPlan', id: p._id, patientId: p.patientId, summary: `Treatment plan ${p.planNo} started with ${p.totalSessions} sessions` }); created(res, p);
});
plans.get('/missing', can('plans.write'), async (req, res) => ok(res, await missingPlans(['hair', 'skin'].includes(req.query.kind) ? req.query.kind : null)));
plans.post('/missing', can('plans.write'), body(z.object({ skip: z.boolean().optional(), items: z.array(z.object({ type: z.enum(['bill', 'visit']), id })).min(1).max(400) })), async (req, res) => {
  const n = await addMissing(req.tenant, req.user.name, req.body.items, req.body.skip); await audit(req, 'plan.missing', { entity: 'TreatmentPlan', summary: req.body.skip ? `${n} treatments marked as not needed` : `${n} treatments added to plans` }); ok(res, { done: n });
});
plans.get('/:id', can('sessions.read', 'clinical.read', 'plans.write'), async (req, res) => { const p = await TreatmentPlan.findById(req.params.id).populate([PATIENT, DOCTOR, TREATMENT, { path: 'packageId', select: 'name' }, { path: 'therapistId', select: 'name' }, { path: 'invoiceId', select: 'invoiceNo total paid status' }]).lean(); if (!p) throw notFound(); const sessions = await TreatmentSession.find({ planId: p._id }).sort('number').populate([{ path: 'therapistId', select: 'name' }, DOCTOR]).lean(); ok(res, { ...hide(req, p, CLIN), remainingSessions: p.totalSessions - p.completedSessions, sessions: sessions.map((s) => hide(req, s, SCLIN)) }); });
plans.patch('/:id', can('clinical.write'), body(z.object({ assessment, diagnosis: opt(3000), recommendation: opt(3000), doctorId: optId, therapistId: optId }).partial()), async (req, res) => {
  const p = await TreatmentPlan.findById(req.params.id); if (!p) throw notFound(); p.set(req.body); await p.save(); const who = {}; if (req.body.therapistId !== undefined) who.therapistId = p.therapistId; if (req.body.doctorId !== undefined) who.doctorId = p.doctorId;
  if (Object.keys(who).length) await TreatmentSession.updateMany({ planId: p._id, status: 'Not Scheduled' }, who); await audit(req, 'plan.update', { entity: 'TreatmentPlan', id: p._id, patientId: p.patientId, summary: `Treatment plan ${p.planNo} updated`, clinical: true }); ok(res, p);
});
plans.post('/:id/status', can('plans.write'), body(z.object({ status: z.enum(['Active', 'On Hold', 'Cancelled']) })), async (req, res) => { const p = await cancelPlan(req.params.id, req.body.status); await audit(req, 'plan.status', { entity: 'TreatmentPlan', id: p._id, patientId: p.patientId, summary: `Treatment plan ${p.planNo}: ${p.status}` }); ok(res, p); });
plans.post('/:id/extend', can('plans.write'), body(z.object({ until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date'), reason: need(300) })), async (req, res) => {
  const { plan, was } = await extendPlan(req.tenant, req.params.id, req.body.until); const text = (d) => (d ? dayjs(d).tz(req.tenant.timezone).format('DD MMM YYYY') : 'no end date');
  await audit(req, 'plan.extend', { entity: 'TreatmentPlan', id: plan._id, patientId: plan.patientId, summary: `Treatment plan ${plan.planNo}: valid until ${text(plan.expiresAt)} (was ${text(was)}). ${req.body.reason}` }); ok(res, plan);
});

export const sessions = router(); sessions.use(feature('treatments'));
const own = (req, perm) => (req.permissions.has(perm) ? {} : { therapistId: req.user._id }); // a therapist sees only sessions given to them
sessions.get('/', can('sessions.read', 'sessions.assigned'), async (req, res) => {
  const f = { ...own(req, 'sessions.read') }; if (str(req.query.status)) f.status = str(req.query.status); if (['hair', 'skin'].includes(req.query.kind)) f.kind = req.query.kind; for (const k of ['patientId', 'planId', 'doctorId']) if (oid(req.query[k])) f[k] = req.query[k]; if (oid(req.query.therapistId) && !f.therapistId) f.therapistId = req.query.therapistId;
  if (str(req.query.from)) { const { from, to } = range(req.query, req.tenant.timezone); f.scheduledAt = { $gte: from, $lte: to }; }
  const r = await paginate(TreatmentSession, f, req, { sort: str(req.query.status) === 'Scheduled' ? 'scheduledAt' : '-updatedAt', sortable: ['scheduledAt', 'completedAt'], populate: [{ ...PATIENT, select: req.permissions.has('patients.read') ? PATIENT.select : 'firstName lastName patientNo' }, DOCTOR, TREATMENT, { path: 'therapistId', select: 'name' }, { path: 'planId', select: 'planNo totalSessions completedSessions status' }] });
  ok(res, r.items.map((s) => (req.permissions.has('sessions.assigned') ? s : hide(req, s, SCLIN))), r.meta);
});
sessions.patch('/:id', can('sessions.write'), body(z.object({ scheduledAt: optDate, therapistId: optId, doctorId: optId })), async (req, res) => {
  const s = await TreatmentSession.findById(req.params.id); if (!s) throw notFound(); if (!['Not Scheduled', 'Scheduled'].includes(s.status)) throw conflict('This session is closed'); if (s.appointmentId && req.body.scheduledAt !== undefined) throw conflict('This session has an appointment. Move the appointment instead.');
  s.set(req.body); if (!s.appointmentId) s.status = s.scheduledAt ? 'Scheduled' : 'Not Scheduled'; await s.save(); await audit(req, 'session.schedule', { entity: 'TreatmentSession', id: s._id, patientId: s.patientId, summary: `Session ${s.number} updated` }); ok(res, s);
});
sessions.post('/:id/complete', can('sessions.write', 'sessions.assigned'), body(z.object({ procedureNotes: opt(5000), reaction: opt(2000), parameters: opt(2000), completedAt: optDate, followUpOn: optDate, consumables: z.array(z.object({ itemId: id, quantity: z.number().positive() })).max(30).optional() })), async (req, res) => {
  if (req.body.completedAt > new Date()) throw badRequest('Completion time is in the future'); const s = await completeSession(req.user, { _id: req.params.id, ...own(req, 'sessions.write') }, req.body);
  await audit(req, 'session.complete', { entity: 'TreatmentSession', id: s._id, patientId: s.patientId, summary: `Session ${s.number} completed` }); ok(res, s);
});
sessions.post('/:id/cancel', can('sessions.write'), async (req, res) => { const s = await TreatmentSession.findOneAndUpdate({ _id: req.params.id, status: { $in: ['Not Scheduled', 'Scheduled'] }, appointmentId: null }, { status: 'Cancelled' }, { returnDocument: 'after' }); if (!s) throw conflict('Cancel its appointment first, or it is already closed'); await audit(req, 'session.cancel', { entity: 'TreatmentSession', id: s._id, patientId: s.patientId, summary: `Session ${s.number} cancelled` }); ok(res, s); });

/* ---------- Stock and expenses ---------- */
export const inventory = router(); inventory.use(feature('inventory'));
const itemShape = { name: need(120), sku: opt(60), category: opt(60), unit: text(20).optional(), reorderLevel: z.number().min(0).optional(), costPrice: paise.optional(), supplier: opt(120), expiryDate: optDate, active: z.boolean().optional() };
const sku = (b) => { if ('sku' in b && !b.sku) delete b.sku; return b; };
inventory.get('/', can('inventory.read', 'sessions.write', 'sessions.assigned'), async (req, res) => { const f = { active: { $ne: false } }; if (str(req.query.q)) f.$or = [{ name: like(str(req.query.q)) }, { sku: like(str(req.query.q)) }]; if (req.query.low === 'true') f.$expr = { $lte: ['$quantity', '$reorderLevel'] }; if (req.query.expiring === 'true') f.expiryDate = { $ne: null, $lte: dayjs().add(60, 'day').toDate() }; const r = await paginate(InventoryItem, f, req, { sort: 'name' }); ok(res, r.items, r.meta); });
inventory.post('/', can('inventory.write'), body(z.object({ ...itemShape, openingQuantity: z.number().min(0).optional() })), async (req, res) => { const { openingQuantity, ...d } = sku(req.body); const i = await tx(async (session) => { const [x] = await InventoryItem.create([d], { session }); return openingQuantity ? moveStock({ itemId: x._id, type: 'Purchase', quantity: openingQuantity, note: 'Opening stock', by: req.user.name }, session) : x; }); await audit(req, 'inventory.create', { entity: 'InventoryItem', id: i._id, summary: `Stock item ${i.name} added` }); created(res, i); });
inventory.patch('/:id', can('inventory.write'), body(z.object(itemShape).partial()), async (req, res) => { const i = await InventoryItem.findById(req.params.id); if (!i) throw notFound(); i.set(sku(req.body)); await i.save({ validateModifiedOnly: true }); ok(res, i); });
inventory.post('/:id/move', can('inventory.write'), body(z.object({ type: z.enum(['Purchase', 'Used', 'Damaged', 'Returned', 'Correction']), quantity: z.number().refine((n) => n !== 0, 'Enter a quantity'), note: opt(300) })), async (req, res) => { const i = await tx((session) => moveStock({ ...req.body, itemId: req.params.id, by: req.user.name }, session)); await audit(req, 'inventory.move', { entity: 'InventoryItem', id: i._id, summary: `${i.name}: ${req.body.type} ${req.body.quantity}` }); ok(res, i); });
inventory.get('/:id/movements', can('inventory.read'), async (req, res) => { const r = await paginate(StockMovement, { itemId: req.params.id }, req); ok(res, r.items, r.meta); });

export const expenses = router(); expenses.use(feature('inventory'));
const expenseShape = { date: z.coerce.date(), category: need(60), description: opt(500), amount: paise.min(1, 'Enter an amount'), method: z.enum(['Cash', 'UPI', 'Card', 'Online', 'Bank Transfer']), vendor: opt(120) };
expenses.get('/', can('expenses.read'), async (req, res) => { const f = {}; if (str(req.query.from)) { const { from, to } = range(req.query, req.tenant.timezone); f.date = { $gte: from, $lte: to }; } if (str(req.query.category)) f.category = str(req.query.category); if (str(req.query.q)) f.$or = [{ description: like(str(req.query.q)) }, { vendor: like(str(req.query.q)) }]; const r = await paginate(Expense, f, req, { sort: '-date' }); ok(res, r.items, r.meta); });
expenses.post('/', can('expenses.write'), body(z.object(expenseShape)), async (req, res) => { const e = await Expense.create({ ...req.body, createdBy: req.user.name }); await audit(req, 'expense.create', { entity: 'Expense', id: e._id, summary: `${e.category} expense added` }); created(res, e); });
expenses.patch('/:id', can('expenses.write'), body(z.object(expenseShape).partial()), async (req, res) => { const e = await Expense.findById(req.params.id); if (!e) throw notFound(); e.set(req.body); await e.save(); await audit(req, 'expense.update', { entity: 'Expense', id: e._id, summary: `${e.category} expense changed` }); ok(res, e); });
expenses.delete('/:id', can('expenses.write'), async (req, res) => { const e = await Expense.findByIdAndDelete(req.params.id); if (!e) throw notFound(); await audit(req, 'expense.delete', { entity: 'Expense', id: e._id, summary: `${e.category} expense of ${e.amount / 100} deleted` }); ok(res, { done: true }); });

/* ---------- Follow-ups ---------- */
export const followups = router();
followups.get('/', can('followups.write', 'patients.read'), async (req, res) => { const f = {}; const today = dayjs().tz(req.tenant.timezone); const w = str(req.query.when); if (str(req.query.status)) f.status = str(req.query.status); if (oid(req.query.patientId)) f.patientId = req.query.patientId; if (w === 'overdue') f.dueOn = { $lt: today.startOf('day').toDate() }; if (w === 'today') f.dueOn = { $gte: today.startOf('day').toDate(), $lte: today.endOf('day').toDate() }; if (w === 'week') f.dueOn = { $gte: today.startOf('day').toDate(), $lte: today.add(7, 'day').endOf('day').toDate() }; const r = await paginate(FollowUp, f, req, { sort: 'dueOn', populate: [PATIENT, DOCTOR] }); ok(res, r.items, r.meta); });
followups.post('/', can('followups.write'), body(z.object({ patientId: id, doctorId: optId, dueOn: z.coerce.date(), reason: opt(300) })), async (req, res) => { const f = await FollowUp.create({ ...req.body, createdBy: req.user.name }); await audit(req, 'followup.create', { entity: 'FollowUp', id: f._id, patientId: f.patientId, summary: 'Follow-up added' }); created(res, f); });
followups.patch('/:id', can('followups.write'), body(z.object({ status: z.enum(['Pending', 'Contacted', 'Booked', 'Completed', 'Cancelled']), outcome: opt(500), dueOn: z.coerce.date(), reason: opt(300) }).partial()), async (req, res) => { const f = await FollowUp.findById(req.params.id); if (!f) throw notFound(); f.set(req.body); await f.save(); await audit(req, 'followup.update', { entity: 'FollowUp', id: f._id, patientId: f.patientId, summary: `Follow-up: ${f.status}` }); ok(res, f); });

/* ---------- Staff and roles ---------- */
export const staff = router();
const isOwner = (req) => req.user.roleId.key === 'owner';
async function roleFor(req, roleId) { const r = await Role.findById(roleId).lean(); if (!r) throw notFound('Role not found'); if (!isOwner(req) && (r.key === 'owner' || r.permissions.some((p) => !req.permissions.has(p) && p !== 'sessions.assigned' && p !== 'clinical.write'))) throw forbidden('You cannot give a role that has more access than you'); return r; }
staff.get('/', can('staff.read', 'sessions.write', 'plans.write'), async (req, res) => { const f = {}; if (str(req.query.active)) f.active = req.query.active === 'true'; if (str(req.query.role)) f.roleId = { $in: (await Role.find({ key: { $in: str(req.query.role).split(',') } }).lean()).map((r) => r._id) }; if (str(req.query.q)) f.$or = [{ name: like(str(req.query.q)) }, { email: like(str(req.query.q)) }]; const full = req.permissions.has('staff.read'); const r = await paginate(ClinicUser, f, req, { sort: 'name', select: full ? undefined : 'name roleId', populate: [{ path: 'roleId', select: 'name key' }, ...(full ? [{ path: 'doctorId', select: 'name' }] : [])] }); ok(res, r.items, r.meta); });
const staffShape = { name: need(100), phone: optPhone, designation: opt(80), roleId: id, doctorId: optId };
staff.post('/', can('staff.write'), body(z.object({ ...staffShape, email })), async (req, res) => { await roleFor(req, req.body.roleId); const password = temporaryPassword(); const u = await ClinicUser.create({ ...req.body, passwordHash: await hashPassword(password), mustChangePassword: true }); await audit(req, 'staff.create', { entity: 'ClinicUser', id: u._id, summary: `Staff ${u.name} added` }); created(res, { email: u.email, temporaryPassword: password }); });
async function target(req) { const u = await ClinicUser.findById(req.params.id).populate('roleId'); if (!u) throw notFound(); if (u.roleId.key === 'owner' && !isOwner(req)) throw forbidden('Only an owner can change an owner'); return u; }
staff.patch('/:id', can('staff.write'), body(z.object({ ...staffShape, active: z.boolean() }).partial()), async (req, res) => {
  const u = await target(req); if (req.body.roleId) await roleFor(req, req.body.roleId); const loses = u.roleId.key === 'owner' && (req.body.active === false || (req.body.roleId && req.body.roleId !== String(u.roleId._id)));
  if (loses && await ClinicUser.countDocuments({ roleId: u.roleId._id, active: true }) < 2) throw conflict('Keep at least one active owner'); if (req.body.active === false && String(u._id) === String(req.user._id)) throw conflict('You cannot switch off your own account');
  u.set(req.body); await u.save(); if (req.body.active === false) await revokeUser(u._id); await audit(req, 'staff.update', { entity: 'ClinicUser', id: u._id, summary: `Staff ${u.name} updated` }); ok(res, { done: true });
});
staff.post('/:id/reset-password', can('staff.write'), async (req, res) => { const u = await target(req); const password = temporaryPassword(); u.set({ passwordHash: await hashPassword(password), mustChangePassword: true, failedLogins: 0, lockedUntil: undefined }); await u.save(); await revokeUser(u._id); await audit(req, 'staff.reset_password', { entity: 'ClinicUser', id: u._id, summary: `Password reset for ${u.name}` }); ok(res, { email: u.email, temporaryPassword: password }); });

export const roles = router();
roles.get('/', can('staff.read', 'roles.write'), async (_req, res) => { const [n, list] = await Promise.all([ClinicUser.aggregate([{ $group: { _id: '$roleId', n: { $sum: 1 } } }]), Role.find().sort('createdAt').lean()]); ok(res, { roles: list.map((r) => ({ ...r, users: n.find((x) => String(x._id) === String(r._id))?.n || 0 })), permissions: PERMISSIONS }); });
const roleBody = body(z.object({ name: need(60), permissions: z.array(z.enum(ALL_PERMISSIONS)) }));
const within = (req, list, old = []) => { if (!isOwner(req) && list.some((p) => !req.permissions.has(p) && !old.includes(p))) throw forbidden('You cannot give access that you do not have'); };
roles.post('/', can('roles.write'), roleBody, async (req, res) => { within(req, req.body.permissions); const r = await Role.create({ ...req.body, key: `${slugify(req.body.name)}-${Date.now().toString(36)}` }); await audit(req, 'role.create', { entity: 'Role', id: r._id, summary: `Role ${r.name} added` }); created(res, r); });
roles.put('/:id', can('roles.write'), roleBody, async (req, res) => { const r = await Role.findById(req.params.id); if (!r) throw notFound(); if (r.locked) throw conflict('The owner role always has full access'); within(req, req.body.permissions, r.permissions); r.set(req.body); await r.save(); await audit(req, 'role.update', { entity: 'Role', id: r._id, summary: `Role ${r.name} permissions changed` }); ok(res, r); });
roles.delete('/:id', can('roles.write'), async (req, res) => { const r = await Role.findById(req.params.id); if (!r) throw notFound(); if (r.system) throw conflict('Built-in roles cannot be deleted'); if (await ClinicUser.exists({ roleId: r._id })) throw conflict('Move the staff in this role first'); await r.deleteOne(); await audit(req, 'role.delete', { entity: 'Role', id: r._id, summary: `Role ${r.name} deleted` }); ok(res, { done: true }); });

/* ---------- Notifications ---------- */
export const notifications = router();
const BILLING = ['payment_received', 'invoice_outstanding']; const OWNER = ['subscription_renewal', 'subscription_payment_failed', 'announcement'];
const inbox = (req) => { const no = []; if (!req.permissions.has('billing.read')) no.push(...BILLING); if (!req.permissions.has('settings.write')) no.push(...OWNER); if (!req.permissions.has('appointments.read')) no.push(...TRIGGERS.map((t) => t.trigger).filter((t) => !BILLING.includes(t) && !OWNER.includes(t))); return { channel: 'in_app', trigger: { $nin: no } }; };
notifications.get('/inbox', async (req, res) => { const [unread, items] = await Promise.all([Notification.countDocuments({ ...inbox(req), status: 'Unread' }), Notification.find(inbox(req)).sort('-createdAt').limit(30).lean()]); ok(res, { unread, items }); });
notifications.post('/inbox/read', async (req, res) => { await Notification.updateMany({ ...inbox(req), status: 'Unread' }, { status: 'Read' }); ok(res, { done: true }); });
notifications.get('/log', can('settings.write'), async (req, res) => { const f = { channel: { $ne: 'in_app' } }; if (['email', 'whatsapp'].includes(req.query.channel)) f.channel = req.query.channel; if (str(req.query.status)) f.status = str(req.query.status); const r = await paginate(Notification, f, req, { populate: [PATIENT] }); ok(res, r.items, r.meta); });
notifications.post('/log/:id/retry', can('settings.write'), async (req, res) => { const n = await Notification.findOneAndUpdate({ _id: req.params.id, status: { $in: ['Failed', 'Skipped'] }, to: { $ne: null } }, { $set: { status: 'Queued', attempts: 0, sendAfter: new Date() }, $unset: { error: 1 } }, { returnDocument: 'after' }); if (!n) throw conflict('This message cannot be sent again'); ok(res, n); });
notifications.get('/templates', can('settings.write'), async (_req, res) => ok(res, await NotificationTemplate.find().sort('createdAt').lean()));
notifications.put('/templates/:id', can('settings.write'), body(z.object({ email: z.boolean(), whatsapp: z.boolean(), inApp: z.boolean(), subject: need(150), body: need(1500), whatsappTemplate: opt(100), hoursBefore: z.number().int().min(1).max(168).nullable().optional() })), async (req, res) => { const t = await NotificationTemplate.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }); if (!t) throw notFound(); await audit(req, 'template.update', { entity: 'NotificationTemplate', id: t._id, summary: `Message changed: ${t.name}` }); ok(res, t); });

/* ---------- Clinic settings ---------- */
export const tenants = Router();
const publicTenant = (t) => ({ ...t, razorpay: { keyId: t.razorpay?.keyId, enabled: t.razorpay?.enabled, hasSecret: Boolean(t.razorpay?.keySecretEnc), hasWebhookSecret: Boolean(t.razorpay?.webhookSecretEnc) }, whatsapp: { phoneNumberId: t.whatsapp?.phoneNumberId, enabled: t.whatsapp?.enabled, hasToken: Boolean(t.whatsapp?.tokenEnc) }, featuresAdded: undefined, featuresRemoved: undefined });
const secretFields = '+razorpay.keySecretEnc +razorpay.webhookSecretEnc +whatsapp.tokenEnc';
tenants.get('/me', can('settings.write'), async (req, res) => ok(res, publicTenant(await Tenant.findById(req.tenant._id).select(secretFields).lean())));
tenants.patch('/me', can('settings.write'), body(z.object({
  name: need(120), phone, email, gstin: opt(20), address: z.object({ line1: opt(), line2: opt(), city: opt(80), state: opt(80), pincode: opt(10) }), rooms: z.array(z.object({ _id: id.optional(), name: need(60), active: z.boolean() })).max(50),
  invoice: z.object({ prefix: z.string().trim().regex(/^[A-Z0-9]{2,8}$/, 'Use 2 to 8 capital letters or numbers'), footer: opt(500), defaultTaxPercent: percent }), booking: z.object({ onlineEnabled: z.boolean(), autoConfirm: z.boolean(), maxDaysAhead: z.number().int().min(1).max(365), minHoursBefore: z.number().int().min(0).max(168) }), retention: z.object({ inactiveYears: z.number().int().min(3).max(50) }), emailEnabled: z.boolean(),
}).partial()), async (req, res) => { const t = await Tenant.findById(req.tenant._id).select(secretFields); t.set(req.body); await t.save(); await audit(req, 'settings.update', { summary: `Settings changed: ${Object.keys(req.body).join(', ')}` }); ok(res, publicTenant(t.toObject())); });
// Secrets can be saved or replaced, but the API never sends them back.
tenants.put('/me/razorpay', can('settings.write'), body(z.object({ keyId: z.string().trim().regex(/^$|^rzp_(test|live)_[A-Za-z0-9]+$/, 'This is not a Razorpay key ID'), keySecret: opt(200), webhookSecret: opt(200), enabled: z.boolean() })), async (req, res) => {
  const b = req.body; const t = await Tenant.findById(req.tenant._id).select(secretFields); t.razorpay.keyId = b.keyId; if (b.keySecret) t.razorpay.keySecretEnc = encrypt(b.keySecret); if (b.webhookSecret) t.razorpay.webhookSecretEnc = encrypt(b.webhookSecret);
  if (b.enabled && !(t.razorpay.keyId && t.razorpay.keySecretEnc && t.razorpay.webhookSecretEnc)) throw badRequest('Add the key ID, key secret and webhook secret first'); t.razorpay.enabled = b.enabled; await t.save(); await audit(req, 'settings.razorpay', { summary: 'Razorpay settings changed' }); ok(res, publicTenant(t.toObject()));
});
tenants.put('/me/whatsapp', can('settings.write'), feature('whatsapp'), body(z.object({ phoneNumberId: z.string().trim().regex(/^\d{0,30}$/), token: opt(1000), enabled: z.boolean() })), async (req, res) => { const b = req.body; const t = await Tenant.findById(req.tenant._id).select(secretFields); t.whatsapp.phoneNumberId = b.phoneNumberId; if (b.token) t.whatsapp.tokenEnc = encrypt(b.token); if (b.enabled && !(t.whatsapp.phoneNumberId && t.whatsapp.tokenEnc)) throw badRequest('Add the phone number ID and access token first'); t.whatsapp.enabled = b.enabled; await t.save(); await audit(req, 'settings.whatsapp', { summary: 'WhatsApp settings changed' }); ok(res, publicTenant(t.toObject())); });

export const domains = router();
domains.get('/', can('settings.write', 'website.write'), async (req, res) => ok(res, await Domain.find({ tenantId: req.tenant._id }).lean()));
domains.post('/', can('settings.write'), feature('custom_domain'), body(z.object({ host: customHost })), async (req, res) => { if (await Domain.countDocuments({ tenantId: req.tenant._id, type: 'custom' }) >= 5) throw conflict('You can add up to 5 domains'); const d = await addDomain(req.tenant._id, req.body.host); await audit(req, 'domain.add', { summary: `Domain ${d.host} added` }); created(res, d); });
domains.post('/:id/verify', can('settings.write'), async (req, res) => { const d = await Domain.findOne({ _id: req.params.id, tenantId: req.tenant._id }); if (!d) throw notFound(); ok(res, await verifyDomain(d)); });
domains.delete('/:id', can('settings.write'), async (req, res) => { const d = await Domain.findOneAndDelete({ _id: req.params.id, tenantId: req.tenant._id, type: 'custom' }); if (!d) throw notFound(); await audit(req, 'domain.remove', { summary: `Domain ${d.host} removed` }); ok(res, { done: true }); });

export const auditLog = Router();
auditLog.get('/', can('audit.read'), async (req, res) => { const f = {}; if (!req.permissions.has('clinical.read')) f.clinical = { $ne: true }; if (str(req.query.action)) f.action = new RegExp(`^${escapeRegex(str(req.query.action))}`); if (str(req.query.q)) f.$or = [{ userName: like(str(req.query.q)) }, { summary: like(str(req.query.q)) }]; const r = await paginate(ClinicAuditLog, f, req); ok(res, r.items, r.meta); });

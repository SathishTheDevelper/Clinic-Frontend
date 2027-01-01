import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { dayjs } from '../lib/dates.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { body, created, csv, escapeRegex, ok, paginate, str } from '../lib/http.js';
import { prescriptionPdf } from '../lib/pdf.js';
import { id, need, opt, optDate, optEmail, optId, optPhone, phone, z } from '../lib/schema.js';
import { deleteFile, detectType, saveFile, signedUrl } from '../lib/storage.js';
import { can, feature, upload } from '../middleware/index.js';
import { Appointment, ClinicAuditLog, ClinicalNote, Doctor, FollowUp, Invoice, Notification, Patient, PatientConsent, PatientImage, PatientMedicalRecord, Payment, Prescription, TreatmentPlan, TreatmentSession } from '../models/clinic.js';
import { nextNumber } from '../models/platform.js';

export const idParam = (_req, _res, next, v) => (id.safeParse(v).success ? next() : next(notFound()));
export const patients = Router(); patients.param('id', idParam); patients.param('rid', idParam);
patients.use(feature('patients'));

const CLINICAL = ['allergies', 'medicalHistory', 'currentMedications'];
const clean = (req, p) => { if (req.permissions.has('clinical.read')) return p; const o = { ...p }; CLINICAL.forEach((k) => delete o[k]); return o; };
const shape = {
  firstName: need(80), lastName: opt(80), phone, email: optEmail, dob: optDate, gender: z.enum(['Male', 'Female', 'Other', '']).nullable().optional(), address: opt(300), city: opt(80), pincode: opt(10),
  emergencyContact: z.object({ name: opt(80), phone: optPhone, relation: opt(40) }).optional(), allergies: opt(2000), medicalHistory: opt(5000), currentMedications: opt(2000), status: z.enum(['Active', 'Inactive']).optional(), source: opt(40),
};
const guard = (req, _res, next) => { if (CLINICAL.some((k) => req.body[k]) && !req.permissions.has('clinical.write')) throw forbidden('Only clinical staff can enter medical details'); if (req.body.dob > new Date()) throw badRequest('Date of birth is in the future'); next(); };
/** Patients who have the same phone number, however it was typed (+91, spaces, a zero in front). */
export async function samePhone(number) {
  const digits = String(number || '').replace(/\D/g, '').slice(-10); if (digits.length < 7) return [];
  return Patient.find({ phone: new RegExp(`${digits.split('').join('\\D*')}$`), firstName: { $ne: 'Erased' } }).sort('status firstName').limit(20).lean();
}
const get = async (pid) => { const p = await Patient.findById(pid).lean(); if (!p) throw notFound('Patient not found'); return p; };

function filter(req) {
  const f = {}; const q = str(req.query.q); f.status = str(req.query.status) || { $ne: 'Archived' };
  if (str(req.query.gender)) f.gender = str(req.query.gender); if (str(req.query.source)) f.source = str(req.query.source);
  if (q) { const words = q.split(/\s+/).slice(0, 4).map((w) => new RegExp(escapeRegex(w), 'i')); f.$and = words.map((r) => ({ $or: [{ firstName: r }, { lastName: r }, { phone: r }, { patientNo: r }, { email: r }] })); }
  const d = {}; if (dayjs(str(req.query.from)).isValid() && str(req.query.from)) d.$gte = dayjs.tz(str(req.query.from), req.tenant.timezone).startOf('day').toDate(); if (str(req.query.to) && dayjs(str(req.query.to)).isValid()) d.$lte = dayjs.tz(str(req.query.to), req.tenant.timezone).endOf('day').toDate();
  if (Object.keys(d).length) f.createdAt = d; return f;
}
patients.get('/', can('patients.read'), async (req, res) => { const r = await paginate(Patient, filter(req), req, { sortable: ['firstName', 'createdAt', 'patientNo'] }); ok(res, r.items.map((p) => clean(req, p)), r.meta); });
patients.get('/export', can('patients.export'), async (req, res) => {
  const rows = await Patient.find(filter(req)).sort('patientNo').limit(20000).lean(); await audit(req, 'patients.export', { entity: 'Patient', summary: `Exported ${rows.length} patients` });
  csv(res, 'patients.csv', [['patientNo', 'Patient ID'], ['firstName', 'First name'], ['lastName', 'Last name'], ['phone', 'Phone'], ['email', 'Email'], ['gender', 'Gender'], ['dob', 'Date of birth'], ['city', 'City'], ['status', 'Status'], ['createdAt', 'Added on']].map(([key, title]) => ({ key, title })), rows.map((p) => ({ ...p, dob: p.dob && dayjs(p.dob).format('YYYY-MM-DD'), createdAt: dayjs(p.createdAt).tz(req.tenant.timezone).format('YYYY-MM-DD') })));
});
/** Data retention: patients with no activity for longer than the clinic's own limit. */
patients.get('/retention/due', can('patients.delete'), async (req, res) => {
  const before = dayjs().subtract(req.tenant.retention?.inactiveYears || 7, 'year').toDate(); const recent = await Appointment.find({ start: { $gte: before } }).distinct('patientId');
  ok(res, await Patient.find({ _id: { $nin: recent }, updatedAt: { $lt: before }, firstName: { $ne: 'Erased' } }).select('patientNo firstName lastName updatedAt').limit(200).lean());
});
patients.get('/same-phone', can('patients.write'), async (req, res) => ok(res, (await samePhone(str(req.query.phone))).map(({ _id, firstName, lastName, patientNo, phone: number, dob, gender, status }) => ({ _id, firstName, lastName, patientNo, phone: number, dob, gender, status }))));
patients.post('/', can('patients.write'), body(z.object({ ...shape, consent: z.boolean().optional(), checkPhone: z.boolean().optional() })), guard, async (req, res) => {
  const { consent, checkPhone, ...d } = req.body; const same = checkPhone ? await samePhone(d.phone) : [];
  if (same.length) throw new AppError(409, `This phone number is already saved for ${same[0].firstName} ${same[0].lastName || ''}`.trim(), 'SAME_PHONE');
  const p = await Patient.create({ ...d, patientNo: await nextNumber(`${req.tenant._id}:patient`, 'PAT'), createdBy: req.user.name });
  if (consent) await PatientConsent.create({ patientId: p._id, type: 'Data Processing', given: true, method: 'Signed Form', recordedBy: req.user.name });
  await audit(req, 'patient.create', { entity: 'Patient', id: p._id, patientId: p._id, summary: 'Patient added' }); created(res, clean(req, p.toObject()));
});
patients.get('/:id', can('patients.read'), async (req, res) => {
  const p = await get(req.params.id); const has = (x) => req.permissions.has(x); const f = { patientId: p._id };
  const [next, visits, plans, due, consents, unused] = await Promise.all([Appointment.findOne({ ...f, start: { $gt: new Date() }, status: { $in: ['Pending', 'Confirmed', 'Rescheduled'] } }).sort('start').populate('doctorId', 'name').lean(), Appointment.countDocuments({ ...f, status: 'Completed' }), TreatmentPlan.countDocuments({ ...f, status: 'Active' }),
    has('billing.read') ? Invoice.find({ ...f, status: { $in: ['Unpaid', 'Partially Paid'] } }).select('total paid').lean() : [], PatientConsent.find(f).sort('-givenAt').lean(),
    has('billing.read') ? Payment.find({ ...f, unallocated: { $gt: 0 } }).select('unallocated').lean() : [], has('clinical.read') && audit(req, 'patient.view', { entity: 'Patient', id: p._id, patientId: p._id, summary: 'Medical profile opened', clinical: true })]);
  const advance = has('billing.read') ? unused.reduce((n, x) => n + x.unallocated, 0) : undefined;
  ok(res, { ...clean(req, p), summary: { nextAppointment: next && { start: next.start, doctor: next.doctorId?.name, status: next.status }, completedVisits: visits, activePlans: plans, outstanding: has('billing.read') ? due.reduce((n, i) => n + i.total - i.paid, 0) : undefined, advance }, consents });
});
patients.patch('/:id', can('patients.write'), body(z.object(shape).partial()), guard, async (req, res) => {
  const p = await Patient.findOne({ _id: req.params.id, status: { $ne: 'Archived' } }); if (!p) throw notFound('Patient not found'); p.set(req.body); const changed = p.modifiedPaths(); await p.save();
  await audit(req, 'patient.update', { entity: 'Patient', id: p._id, patientId: p._id, summary: `Updated: ${changed.filter((c) => !c.includes('.')).join(', ')}` }); ok(res, clean(req, p.toObject()));
});
patients.delete('/:id', can('patients.delete'), async (req, res) => { const p = await Patient.findByIdAndUpdate(req.params.id, { status: 'Archived', archivedAt: new Date() }); if (!p) throw notFound('Patient not found'); await audit(req, 'patient.archive', { id: p._id, patientId: p._id, entity: 'Patient', summary: 'Patient archived' }); ok(res, { done: true }); });
patients.post('/:id/restore', can('patients.delete'), async (req, res) => { const p = await Patient.findOneAndUpdate({ _id: req.params.id, status: 'Archived', firstName: { $ne: 'Erased' } }, { $set: { status: 'Active' }, $unset: { archivedAt: 1 } }); if (!p) throw notFound('Archived patient not found'); await audit(req, 'patient.restore', { id: p._id, patientId: p._id, entity: 'Patient', summary: 'Patient restored' }); ok(res, { done: true }); });
/** Erase on the patient's request: personal and medical details go, money records stay (the law needs them) without a name. */
patients.post('/:id/erase', can('patients.delete'), body(z.object({ patientNo: need(30), reason: need(300) })), async (req, res) => {
  const p = await get(req.params.id); if (p.patientNo !== req.body.patientNo) throw badRequest('Patient ID does not match'); const f = { patientId: p._id };
  if (await Appointment.exists({ ...f, start: { $gt: new Date() }, status: { $in: ['Pending', 'Confirmed', 'Rescheduled'] } })) throw conflict('Cancel the upcoming appointments first');
  for (const i of await PatientImage.find(f).select('+storageKey')) { await deleteFile(i.storageKey); await i.deleteOne(); }
  await Promise.all([PatientMedicalRecord.deleteMany(f), ClinicalNote.deleteMany(f), Prescription.deleteMany(f), Notification.deleteMany(f), FollowUp.deleteMany(f), TreatmentPlan.updateMany(f, { $unset: { diagnosis: 1, recommendation: 1, assessment: 1 } }), TreatmentSession.updateMany(f, { $unset: { procedureNotes: 1, reaction: 1, parameters: 1 } }), Appointment.updateMany(f, { $unset: { note: 1, cancelReason: 1 } }), ClinicAuditLog.updateMany(f, { summary: 'Erased' })]);
  await Patient.updateOne({ _id: p._id }, { $set: { firstName: 'Erased', lastName: 'Patient', phone: '0000000000', status: 'Archived', archivedAt: new Date() }, $unset: { email: 1, dob: 1, gender: 1, address: 1, city: 1, pincode: 1, emergencyContact: 1, allergies: 1, medicalHistory: 1, currentMedications: 1 } });
  await audit(req, 'patient.erase', { entity: 'Patient', id: p._id, patientId: p._id, summary: `Personal data erased. Reason: ${req.body.reason}` }); ok(res, { done: true });
});
patients.get('/:id/timeline', can('patients.read'), async (req, res) => { const f = { patientId: req.params.id }; if (!req.permissions.has('clinical.read')) f.clinical = { $ne: true }; f.action = { $ne: 'patient.view' }; const r = await paginate(ClinicAuditLog, f, req, { select: 'action userName summary createdAt' }); ok(res, r.items, r.meta); });

/* Medical history */
const record = z.object({ type: z.enum(['Condition', 'Allergy', 'Surgery', 'Medication', 'Family History', 'Lab Result', 'Vitals', 'Other']), title: need(200), detail: opt(4000), recordedOn: optDate });
patients.get('/:id/records', can('clinical.read'), async (req, res) => ok(res, await PatientMedicalRecord.find({ patientId: req.params.id }).sort('-recordedOn').lean()));
patients.post('/:id/records', can('clinical.write'), body(record), async (req, res) => { await get(req.params.id); const r = await PatientMedicalRecord.create({ ...req.body, recordedOn: req.body.recordedOn || new Date(), patientId: req.params.id, recordedBy: req.user.name }); await audit(req, 'record.create', { patientId: r.patientId, id: r._id, entity: 'PatientMedicalRecord', summary: `${r.type} added to medical history`, clinical: true }); created(res, r); });
patients.delete('/:id/records/:rid', can('clinical.write'), async (req, res) => { const r = await PatientMedicalRecord.findOneAndDelete({ _id: req.params.rid, patientId: req.params.id }); if (!r) throw notFound(); await audit(req, 'record.delete', { patientId: r.patientId, id: r._id, entity: 'PatientMedicalRecord', summary: `${r.type} removed from medical history`, clinical: true }); ok(res, { done: true }); });

/* Consent */
patients.post('/:id/consents', can('patients.write'), body(z.object({ type: z.enum(['Data Processing', 'Treatment', 'Photography', 'Marketing Use of Photos', 'WhatsApp and Email Messages']), given: z.boolean(), method: z.enum(['Signed Form', 'Verbal', 'Online']), text: opt(2000) })), async (req, res) => {
  await get(req.params.id); if (!req.body.given) await PatientConsent.updateMany({ patientId: req.params.id, type: req.body.type, withdrawnAt: null }, { withdrawnAt: new Date() });
  const c = await PatientConsent.create({ ...req.body, patientId: req.params.id, recordedBy: req.user.name }); await audit(req, 'consent.record', { patientId: c.patientId, id: c._id, entity: 'PatientConsent', summary: `${c.type} consent ${c.given ? 'given' : 'refused or withdrawn'}` }); created(res, c);
});

/* Photos and documents: private files, opened only by a 5-minute link */
const withUrl = async (i) => { const { storageKey, ...o } = i; return { ...o, url: await signedUrl(storageKey, i.mime) }; };
patients.get('/:id/images', can('clinical.read'), async (req, res) => { const f = { patientId: req.params.id, kind: str(req.query.kind) === 'Document' ? 'Document' : { $ne: 'Document' } }; ok(res, await Promise.all((await PatientImage.find(f).select('+storageKey').sort('-takenOn').limit(200).lean()).map(withUrl))); });
patients.post('/:id/images', can('clinical.write'), upload, body(z.object({ kind: z.enum(['Before', 'During', 'After', 'Document']), title: opt(150), bodyArea: opt(80), takenOn: optDate, planId: optId, sessionId: optId })), async (req, res) => {
  const p = await get(req.params.id); const doc = req.body.kind === 'Document';
  if (!doc) { const c = await PatientConsent.findOne({ patientId: p._id, type: 'Photography' }).sort('-givenAt').lean(); if (!c?.given || c.withdrawnAt) throw conflict('Record the patient’s photography consent first', { reason: 'consent' }); }
  const type = detectType(req.file.buffer, { pdf: doc }); const storageKey = await saveFile(req.tenant._id, 'patients', req.file.buffer, type);
  let i; try { i = await PatientImage.create({ ...req.body, takenOn: req.body.takenOn || new Date(), patientId: p._id, storageKey, mime: type.mime, size: req.file.size, uploadedBy: req.user.name }); } catch (e) { await deleteFile(storageKey); throw e; }
  await audit(req, 'image.upload', { patientId: p._id, id: i._id, entity: 'PatientImage', summary: `${i.kind} ${doc ? '' : 'photo '}added`, clinical: true }); created(res, await withUrl(i.toObject()));
});
patients.delete('/:id/images/:rid', can('clinical.write'), async (req, res) => { const i = await PatientImage.findOne({ _id: req.params.rid, patientId: req.params.id }).select('+storageKey'); if (!i) throw notFound(); await i.deleteOne(); await deleteFile(i.storageKey); await audit(req, 'image.delete', { patientId: i.patientId, id: i._id, entity: 'PatientImage', summary: `${i.kind} file deleted`, clinical: true }); ok(res, { done: true }); });

/* Gallery across patients */
export const gallery = Router();
gallery.get('/', can('clinical.read'), async (req, res) => { const f = { kind: str(req.query.kind) || { $ne: 'Document' } }; if (f.kind === 'Document') throw badRequest('Choose a photo type'); if (id.safeParse(req.query.patientId).success) f.patientId = req.query.patientId; const r = await paginate(PatientImage, f, req, { sort: '-takenOn', select: '+storageKey', populate: [{ path: 'patientId', select: 'firstName lastName patientNo' }] }); ok(res, await Promise.all(r.items.map(withUrl)), r.meta); });

/* Consultation notes */
export const notes = Router(); notes.param('id', idParam);
export const assessment = z.object(Object.fromEntries(['hairLossType', 'hairLossGrade', 'hairDensity', 'donorArea', 'scalpCondition', 'dandruff', 'scalpNotes', 'skinType', 'skinConcern', 'severity', 'affectedArea', 'lesions', 'skinNotes', 'durationOfProblem', 'previousTreatments'].map((k) => [k, opt(1000)]))).optional();
const noteShape = { type: z.enum(['Consultation', 'Progress', 'Procedure', 'Follow-up']), complaint: opt(3000), examination: opt(5000), assessment, diagnosis: opt(3000), recommendation: opt(3000), followUpOn: optDate, doctorId: optId, appointmentId: optId, planId: optId };
const people = [{ path: 'patientId', select: 'firstName lastName patientNo' }, { path: 'doctorId', select: 'name' }];
notes.get('/', can('clinical.read'), async (req, res) => { const f = {}; for (const k of ['patientId', 'planId', 'appointmentId']) if (id.safeParse(req.query[k]).success) f[k] = req.query[k]; const r = await paginate(ClinicalNote, f, req, { populate: people }); ok(res, r.items, r.meta); });
notes.post('/', can('clinical.write'), body(z.object({ ...noteShape, patientId: id })), async (req, res) => {
  await get(req.body.patientId); const n = await ClinicalNote.create({ ...req.body, doctorId: req.body.doctorId || req.user.doctorId, authorId: req.user._id, authorName: req.user.name });
  if (n.followUpOn) await FollowUp.create({ patientId: n.patientId, doctorId: n.doctorId, planId: n.planId, dueOn: n.followUpOn, reason: `After ${n.type.toLowerCase()}`, createdBy: req.user.name });
  await audit(req, 'note.create', { patientId: n.patientId, id: n._id, entity: 'ClinicalNote', summary: `${n.type} note written`, clinical: true }); created(res, n);
});
notes.patch('/:id', can('clinical.write'), body(z.object(noteShape).partial()), async (req, res) => {
  const n = await ClinicalNote.findById(req.params.id); if (!n) throw notFound(); if (String(n.authorId) !== String(req.user._id)) throw forbidden('Only the person who wrote this note can change it'); if (Date.now() - n.createdAt > 86400000) throw conflict('Notes are locked after 24 hours. Add a new note instead.');
  n.set(req.body); await n.save(); await audit(req, 'note.update', { patientId: n.patientId, id: n._id, entity: 'ClinicalNote', summary: `${n.type} note changed`, clinical: true }); ok(res, n);
});

/* Prescriptions */
export const prescriptions = Router(); prescriptions.param('id', idParam);
prescriptions.get('/', can('clinical.read'), async (req, res) => { const f = {}; if (id.safeParse(req.query.patientId).success) f.patientId = req.query.patientId; if (str(req.query.q)) f.prescriptionNo = new RegExp(escapeRegex(str(req.query.q)), 'i'); const r = await paginate(Prescription, f, req, { populate: people }); ok(res, r.items, r.meta); });
prescriptions.post('/', can('clinical.write'), body(z.object({ patientId: id, doctorId: id, appointmentId: optId, diagnosis: opt(2000), advice: opt(3000), followUpOn: optDate, medicines: z.array(z.object({ name: need(150), dosage: opt(80), frequency: opt(80), duration: opt(80), instructions: opt(200) })).min(1, 'Add at least one medicine').max(30) })), async (req, res) => {
  await get(req.body.patientId); if (req.user.doctorId && String(req.user.doctorId) !== req.body.doctorId) throw forbidden('You can only write prescriptions in your own name');
  const r = await Prescription.create({ ...req.body, prescriptionNo: await nextNumber(`${req.tenant._id}:rx`, 'RX'), createdBy: req.user.name });
  if (r.followUpOn) await FollowUp.create({ patientId: r.patientId, doctorId: r.doctorId, dueOn: r.followUpOn, reason: 'After prescription', createdBy: req.user.name });
  await audit(req, 'prescription.create', { patientId: r.patientId, id: r._id, entity: 'Prescription', summary: `Prescription ${r.prescriptionNo} written`, clinical: true }); created(res, r);
});
prescriptions.get('/:id/pdf', can('clinical.read'), async (req, res) => { const rx = await Prescription.findById(req.params.id).lean(); if (!rx) throw notFound(); const [patient, doctor] = await Promise.all([Patient.findById(rx.patientId).lean(), Doctor.findById(rx.doctorId).lean()]); prescriptionPdf(res, { tenant: req.tenant, rx, patient, doctor }); });

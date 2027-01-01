import { badRequest, conflict, notFound } from '../lib/errors.js';
import { dayjs } from '../lib/dates.js';
import { tx } from '../lib/tx.js';
import { Appointment, BookingSlot, Doctor, DoctorSchedule, Patient, Treatment, TreatmentPlan, TreatmentSession } from '../models/clinic.js';
import { nextNumber } from '../models/platform.js';
import { notify, when } from './notify.js';
import { hasSessions, sessionForVisit } from './plans.js';

const STEP = 5 * 60000;
export const NEXT_STATUS = {
  Pending: ['Confirmed', 'Checked In', 'Cancelled', 'No Show'], Confirmed: ['Checked In', 'Cancelled', 'No Show'], Rescheduled: ['Confirmed', 'Checked In', 'Cancelled', 'No Show'],
  'Checked In': ['In Consultation', 'Completed', 'Cancelled', 'No Show'], 'In Consultation': ['Completed'], Completed: [], Cancelled: [], 'No Show': [],
};
const MOVABLE = ['Pending', 'Confirmed', 'Rescheduled'];
const FREE = ['Cancelled', 'No Show'];

const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

export async function doctorHours(doctorId, day, tz) {
  const s = await DoctorSchedule.findOne({ doctorId }).lean();
  if (!s) return { slotMinutes: 30, windows: [], configured: false };
  const start = day.startOf('day'); const end = day.endOf('day');
  const leave = (s.leaves || []).some((l) => dayjs(l.from).tz(tz).startOf('day').valueOf() <= start.valueOf() && dayjs(l.to || l.from).tz(tz).endOf('day').valueOf() >= end.valueOf());
  return { slotMinutes: s.slotMinutes, configured: true, leave, windows: leave ? [] : s.weekly.filter((w) => w.day === day.day()).map((w) => ({ from: toMin(w.start), to: toMin(w.end) })) };
}

/** Visits still open on a doctor's leave days. A visit that has started or is in the past is left out. */
export async function visitsOnLeave(tenant, doctorId, leaves) {
  const day = (v) => dayjs(v).tz(tenant.timezone);
  const $or = leaves.map((l) => ({ start: { $gte: day(l.from).startOf('day').toDate(), $lte: day(l.to || l.from).endOf('day').toDate() } }));
  if (!$or.length) return [];
  return Appointment.find({ doctorId, status: { $in: MOVABLE }, start: { $gte: new Date() }, $or }).sort('start').limit(200).populate([{ path: 'patientId', select: 'firstName lastName patientNo phone' }, { path: 'doctorId', select: 'name color' }, { path: 'treatmentId', select: 'name' }]).lean();
}

async function checkHours(tenant, doctorId, start, end) {
  const d = dayjs(start).tz(tenant.timezone);
  const h = await doctorHours(doctorId, d, tenant.timezone);
  if (h.leave) throw conflict('The doctor is on leave on this day', { reason: 'leave' });
  const from = d.hour() * 60 + d.minute(); const to = from + (end - start) / 60000;
  if (!h.windows.some((w) => from >= w.from && to <= w.to)) throw conflict('This time is outside the doctor’s working hours', { reason: 'hours' });
}

/** Free start times for one doctor on one day. */
export async function freeSlots(tenant, doctorId, dateText, minutes, { minHours = 0 } = {}) {
  const day = dayjs.tz(dateText, tenant.timezone);
  if (!day.isValid()) throw badRequest('Choose a date');
  const h = await doctorHours(doctorId, day, tenant.timezone);
  const busy = new Set((await BookingSlot.find({ resource: `doctor:${doctorId}`, at: { $gte: day.startOf('day').toDate(), $lte: day.endOf('day').toDate() } }).lean()).map((b) => b.at.getTime()));
  const earliest = Date.now() + minHours * 3600000; const out = [];
  for (const w of h.windows) for (let m = w.from; m + minutes <= w.to; m += h.slotMinutes) {
    const start = day.startOf('day').add(m, 'minute').valueOf();
    if (start < earliest) continue;
    let ok = true; for (let t = start; t < start + minutes * 60000; t += STEP) if (busy.has(t)) { ok = false; break; }
    if (ok) out.push(new Date(start));
  }
  return out;
}

function slotRows(a) {
  const rows = [];
  for (let t = a.start.getTime(); t < a.end.getTime(); t += STEP) for (const resource of [`doctor:${a.doctorId}`, a.roomId && `room:${a.roomId}`]) if (resource) rows.push({ resource, at: new Date(t), appointmentId: a._id });
  return rows;
}
/** Take the time. The database's unique index decides, so two people booking at the same instant cannot both win. */
async function hold(a, session) {
  await BookingSlot.deleteMany({ appointmentId: a._id }).session(session);
  try { await BookingSlot.insertMany(slotRows(a), { session, ordered: true }); } catch (e) {
    if (e.code === 11000) throw conflict('This time is already booked for the doctor or room. Please choose another time.', { reason: 'taken' });
    throw e;
  }
}
function times(start, minutes) {
  const s = new Date(start);
  if (s.getTime() % STEP) throw badRequest('Start time must be on a 5-minute mark');
  if (!(minutes >= 5 && minutes <= 480) || minutes % 5) throw badRequest('Length must be 5 to 480 minutes, in steps of 5');
  if (s.getTime() < Date.now() - 3600000) throw badRequest('This time has already passed');
  return { start: s, end: new Date(s.getTime() + minutes * 60000) };
}
const checkRoom = (tenant, roomId) => { if (roomId && !tenant.rooms.some((r) => String(r._id) === String(roomId) && r.active)) throw badRequest('Choose an active room'); };

/** With `track`, a booked treatment is counted in a treatment plan. */
export async function book(tenant, by, d, { track } = {}) {
  const t = times(d.start, d.minutes); checkRoom(tenant, d.roomId);
  const [doctor, patient] = await Promise.all([Doctor.findOne({ _id: d.doctorId, active: true }).lean(), Patient.findOne({ _id: d.patientId, status: { $ne: 'Archived' } }).lean()]);
  if (!doctor) throw notFound('Doctor not found'); if (!patient) throw notFound('Patient not found');
  const treatment = d.treatmentId && await Treatment.findById(d.treatmentId).select('name').lean(); if (d.treatmentId && !treatment) throw notFound('Treatment not found');
  if (!d.outsideHours) await checkHours(tenant, d.doctorId, t.start, t.end);
  const appointmentNo = await nextNumber(`${tenant._id}:appointment`, 'APT');
  const status = d.status || 'Confirmed';
  const appt = await tx(async (session) => {
    let sessionDoc;
    if (d.sessionId) {
      sessionDoc = await TreatmentSession.findOne({ _id: d.sessionId, patientId: patient._id }).session(session);
      if (!sessionDoc) throw notFound('Treatment session not found');
      if (sessionDoc.status !== 'Not Scheduled' && sessionDoc.appointmentId) throw conflict('This session already has an appointment');
      if (['Completed', 'Cancelled'].includes(sessionDoc.status)) throw conflict('This session is already closed');
    } else if (track && d.type === 'Treatment Session' && hasSessions(treatment)) sessionDoc = await sessionForVisit(tenant, by, { ...d, start: t.start }, session);
    const [a] = await Appointment.create([{ ...d, ...t, appointmentNo, status, treatmentId: d.treatmentId || sessionDoc?.treatmentId, sessionId: sessionDoc?._id, type: sessionDoc ? 'Treatment Session' : d.type, createdBy: by, history: [{ by, status }] }], { session });
    await hold(a, session);
    if (sessionDoc) { sessionDoc.set({ appointmentId: a._id, scheduledAt: a.start, status: 'Scheduled', doctorId: a.doctorId }); await sessionDoc.save({ session }); }
    return a;
  });
  await notify(tenant, status === 'Pending' ? 'appointment_new' : 'appointment_confirmed', { patient, vars: { doctor: doctor.name, ...when(appt.start, tenant.timezone) }, link: '/admin/appointments' });
  return appt;
}

export async function reschedule(tenant, by, id, d) {
  const t = times(d.start, d.minutes); checkRoom(tenant, d.roomId);
  const appt = await tx(async (session) => {
    const a = await Appointment.findById(id).session(session);
    if (!a) throw notFound('Appointment not found');
    if (!MOVABLE.includes(a.status)) throw conflict(`A ${a.status.toLowerCase()} appointment cannot be moved`);
    if (d.doctorId && !(await Doctor.exists({ _id: d.doctorId, active: true }).session(session))) throw notFound('Doctor not found');
    const doctorId = d.doctorId || a.doctorId;
    if (!d.outsideHours) await checkHours(tenant, doctorId, t.start, t.end);
    a.history.push({ by, status: 'Rescheduled', from: a.start, note: d.note });
    a.set({ ...t, doctorId, roomId: d.roomId === undefined ? a.roomId : d.roomId, status: 'Rescheduled' });
    await a.save({ session }); await hold(a, session);
    if (a.sessionId) await TreatmentSession.updateOne({ _id: a.sessionId }, { scheduledAt: a.start, doctorId }).session(session);
    return a;
  });
  const [patient, doctor] = await Promise.all([Patient.findById(appt.patientId).lean(), Doctor.findById(appt.doctorId).lean()]);
  await notify(tenant, 'appointment_rescheduled', { patient, vars: { doctor: doctor.name, ...when(appt.start, tenant.timezone) }, link: '/admin/appointments' });
  return appt;
}

export async function changeStatus(tenant, by, id, status, note) {
  const appt = await tx(async (session) => {
    const a = await Appointment.findById(id).session(session);
    if (!a) throw notFound('Appointment not found');
    if (!NEXT_STATUS[a.status].includes(status)) throw conflict(`Cannot change ${a.status} to ${status}`);
    a.history.push({ by, status, note }); a.status = status;
    if (status === 'Checked In') a.checkedInAt = new Date();
    if (status === 'Completed') a.completedAt = new Date();
    if (status === 'Cancelled') a.cancelReason = note;
    await a.save({ session });
    if (FREE.includes(status)) {
      await BookingSlot.deleteMany({ appointmentId: a._id }).session(session);
      const s = a.sessionId && await TreatmentSession.findOneAndUpdate({ _id: a.sessionId, status: 'Scheduled' }, { $set: { status: 'Not Scheduled' }, $unset: { appointmentId: 1, scheduledAt: 1 } }, { returnDocument: 'after', session });
      // A plan that only existed for this visit goes with it.
      const gone = s && await TreatmentPlan.findOneAndUpdate({ _id: s.planId, source: 'booking', totalSessions: 1, completedSessions: 0, invoiceId: null, status: 'Active' }, { status: 'Cancelled' }, { session });
      if (gone) await TreatmentSession.updateOne({ _id: s._id }, { status: 'Cancelled' }).session(session);
    }
    return a;
  });
  const trigger = { Confirmed: 'appointment_confirmed', Cancelled: 'appointment_cancelled' }[status];
  if (trigger) {
    const [patient, doctor] = await Promise.all([Patient.findById(appt.patientId).lean(), Doctor.findById(appt.doctorId).lean()]);
    await notify(tenant, trigger, { patient, vars: { doctor: doctor.name, ...when(appt.start, tenant.timezone) }, link: '/admin/appointments' });
  }
  return appt;
}

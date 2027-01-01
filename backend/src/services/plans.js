import { badRequest, conflict, notFound } from '../lib/errors.js';
import { dayjs } from '../lib/dates.js';
import { tx } from '../lib/tx.js';
import { Appointment, BookingSlot, FollowUp, InventoryItem, Invoice, Patient, StockMovement, Treatment, TreatmentPackage, TreatmentPlan, TreatmentSession } from '../models/clinic.js';
import { nextNumber } from '../models/platform.js';
import { createInvoice } from './billing.js';

const OPEN = ['Not Scheduled', 'Scheduled'];
/** A consultation is a talk with the doctor, not a treatment with sessions. */
export const hasSessions = (t) => Boolean(t) && !/consult/i.test(t.name);

/** Start a plan: one plan, all its session records, and (if asked) the invoice, saved together. */
export const createPlan = (tenant, by, d) => tx((session) => startPlan(tenant, by, d, session));
async function startPlan(tenant, by, d, session) {
  const patient = await Patient.findOne({ _id: d.patientId, status: { $ne: 'Archived' } }).session(session); if (!patient) throw notFound('Patient not found');
  let pkg = null;
  if (d.packageId) { pkg = await TreatmentPackage.findOne({ _id: d.packageId, ...(!d.source && { active: true }) }).session(session); if (!pkg) throw notFound('Package not found or not active'); }
  const treatment = await Treatment.findById(pkg ? pkg.treatmentId : d.treatmentId).session(session); if (!treatment) throw notFound('Treatment not found');
  const total = d.source ? d.totalSessions : pkg ? pkg.totalSessions : d.totalSessions; if (!total) throw badRequest('Enter the number of sessions');
  const planNo = await nextNumber(`${tenant._id}:plan`, 'PLN', session); const startDate = d.startDate || new Date();
  const [plan] = await TreatmentPlan.create([{
    planNo, patientId: patient._id, treatmentId: treatment._id, kind: treatment.kind, packageId: pkg?._id, doctorId: d.doctorId, therapistId: d.therapistId, assessment: d.assessment, diagnosis: d.diagnosis, recommendation: d.recommendation,
    totalSessions: total, startDate, expiresAt: pkg?.validityDays ? dayjs(startDate).add(pkg.validityDays, 'day').toDate() : undefined, createdBy: by, source: d.source, invoiceId: d.invoiceId,
  }], { session });
  await TreatmentSession.insertMany(Array.from({ length: total }, (_x, i) => ({
    planId: plan._id, patientId: patient._id, treatmentId: treatment._id, kind: treatment.kind, number: i + 1, doctorId: d.doctorId || undefined, therapistId: d.therapistId || undefined,
    ...(d.firstSessionAt && d.gapDays && { scheduledAt: dayjs(d.firstSessionAt).add(i * d.gapDays, 'day').toDate(), status: 'Scheduled' }),
  })), { session });
  if (d.createInvoice) {
    const item = pkg ? { description: `${pkg.name} (${total} sessions)`, packageId: pkg._id, treatmentId: treatment._id, quantity: 1, unitPrice: pkg.price, discount: pkg.discount, taxPercent: pkg.taxPercent }
      : { description: `${treatment.name} (${total} sessions)`, treatmentId: treatment._id, quantity: total, unitPrice: treatment.price, discount: 0, taxPercent: treatment.taxPercent };
    const inv = await createInvoice(tenant, by, { patientId: patient._id, planId: plan._id, items: [item], dueDate: d.dueDate }, session);
    plan.invoiceId = inv._id; await plan.save({ session });
  }
  if (pkg) await TreatmentPackage.updateOne({ _id: pkg._id }, { $inc: { sold: 1 } }).session(session);
  return plan;
}

export const cancelPlan = (id, status) => tx(async (session) => {
  const plan = await TreatmentPlan.findById(id).session(session); if (!plan) throw notFound('Plan not found');
  if (['Completed', 'Cancelled'].includes(plan.status)) throw conflict(`This plan is ${plan.status.toLowerCase()}`);
  if (status === 'Active' && plan.expiresAt && plan.expiresAt <= new Date()) throw conflict('The last date of this plan is over. Extend the plan first.');
  plan.status = status; await plan.save({ session });
  if (status === 'Cancelled') {
    const open = await TreatmentSession.find({ planId: plan._id, status: { $in: OPEN } }).session(session);
    const appts = open.map((s) => s.appointmentId).filter(Boolean);
    await TreatmentSession.updateMany({ _id: { $in: open.map((s) => s._id) } }, { status: 'Cancelled' }).session(session);
    if (appts.length) {
      await Appointment.updateMany({ _id: { $in: appts }, status: { $in: ['Pending', 'Confirmed', 'Rescheduled'] } }, { $set: { status: 'Cancelled', cancelReason: 'Treatment plan cancelled' } }).session(session);
      await BookingSlot.deleteMany({ appointmentId: { $in: appts } }).session(session);
    }
  }
  return plan;
});

/** Give a plan a later last date. A plan that ran out can be used again. */
export const extendPlan = (tenant, id, until) => tx(async (session) => {
  const plan = await TreatmentPlan.findById(id).session(session); if (!plan) throw notFound('Plan not found');
  if (['Completed', 'Cancelled'].includes(plan.status)) throw conflict(`This plan is ${plan.status.toLowerCase()}`);
  const end = dayjs.tz(until, tenant.timezone).endOf('day'); const was = plan.expiresAt;
  if (!end.isValid() || end.isBefore(dayjs())) throw badRequest('Choose a date from today onwards');
  if (was && end.valueOf() <= was.getTime()) throw badRequest('Choose a date after the present last date');
  if (end.diff(dayjs(), 'day') > 3650) throw badRequest('Choose a date within 10 years');
  plan.expiresAt = end.toDate(); if (plan.status === 'Expired') plan.status = 'Active'; await plan.save({ session });
  return { plan, was };
});

export async function moveStock({ itemId, type, quantity, note, sessionId, by }, session) {
  const sign = { Purchase: 1, Returned: 1, Used: -1, Damaged: -1 }[type]; const change = type === 'Correction' ? quantity : sign * Math.abs(quantity);
  const item = await InventoryItem.findOneAndUpdate({ _id: itemId, ...(change < 0 && { quantity: { $gte: -change } }) }, { $inc: { quantity: change } }, { returnDocument: 'after', session });
  if (!item) throw (await InventoryItem.exists({ _id: itemId }).session(session)) ? conflict('Not enough stock') : notFound('Stock item not found');
  await StockMovement.create([{ itemId, type, quantity: change, balance: item.quantity, note, sessionId, by }], { session });
  return item;
}

/** Complete one session once: updates the plan count, uses stock, and can set the next follow-up. */
export const completeSession = (user, filter, d) => tx(async (session) => {
  const s = await TreatmentSession.findOne(filter).session(session); if (!s) throw notFound('Session not found');
  if (!OPEN.includes(s.status)) throw conflict(`This session is already ${s.status.toLowerCase()}`);
  const plan = await TreatmentPlan.findById(s.planId).session(session);
  if (plan.status !== 'Active') throw conflict(`The treatment plan is ${plan.status.toLowerCase()}`);
  const consumables = [];
  for (const c of d.consumables || []) { const item = await moveStock({ itemId: c.itemId, type: 'Used', quantity: c.quantity, sessionId: s._id, by: user.name, note: `${plan.planNo} session ${s.number}` }, session); consumables.push({ itemId: item._id, name: item.name, quantity: c.quantity }); }
  s.set({ status: 'Completed', completedAt: d.completedAt || new Date(), completedBy: user.name, procedureNotes: d.procedureNotes, reaction: d.reaction, parameters: d.parameters, consumables }); await s.save({ session });
  plan.completedSessions += 1; if (plan.completedSessions >= plan.totalSessions) plan.status = 'Completed'; await plan.save({ session });
  if (d.followUpOn) await FollowUp.create([{ patientId: s.patientId, planId: plan._id, doctorId: s.doctorId, dueOn: d.followUpOn, reason: `After session ${s.number}`, createdBy: user.name }], { session });
  return s;
});

/* ---------- Treatments that were booked or billed without a plan ---------- */
async function grow(plan, total, session) {
  const from = plan.totalSessions; if (total <= from) return;
  const last = await TreatmentSession.findOne({ planId: plan._id }).sort('-number').session(session);
  await TreatmentSession.insertMany(Array.from({ length: total - from }, (_x, i) => ({ planId: plan._id, patientId: plan.patientId, treatmentId: plan.treatmentId, kind: plan.kind, number: (last?.number || 0) + i + 1, doctorId: plan.doctorId, therapistId: plan.therapistId })), { session });
  plan.totalSessions = total; if (plan.status === 'Completed') plan.status = 'Active';
}

/** The session a booked visit belongs to: a free one in a running plan, or a new one. */
export async function sessionForVisit(tenant, by, a, session) {
  const same = { patientId: a.patientId, treatmentId: a.treatmentId, status: 'Active' };
  const running = await TreatmentPlan.find(same).sort('createdAt').session(session);
  const free = await TreatmentSession.findOne({ planId: { $in: running.map((p) => p._id) }, status: 'Not Scheduled' }).sort('createdAt number').session(session); if (free) return free;
  // Visits that are not billed yet stay together in one plan.
  let plan = running.find((p) => p.source === 'booking' && !p.invoiceId);
  if (plan) { await grow(plan, plan.totalSessions + 1, session); await plan.save({ session }); }
  else plan = await startPlan(tenant, by, { patientId: a.patientId, treatmentId: a.treatmentId, doctorId: a.doctorId, totalSessions: 1, startDate: a.start, source: 'booking' }, session);
  return TreatmentSession.findOne({ planId: plan._id, status: 'Not Scheduled' }).sort('-number').session(session);
}

/** Give every treatment on a bill its sessions. A plan that is already there is used, so nothing counts twice. */
export async function planFromInvoice(tenant, by, inv, session) {
  if (inv.planId || inv.tracked || inv.status === 'Cancelled') return [];
  const out = [];
  for (const item of inv.items) {
    const pkg = item.packageId && await TreatmentPackage.findById(item.packageId).session(session);
    const treatment = await Treatment.findById(pkg ? pkg.treatmentId : item.treatmentId || null).session(session); if (!hasSessions(treatment)) continue;
    const need = Math.min(100, item.quantity * (pkg ? pkg.totalSessions : 1)); const used = out.map((p) => p._id);
    const plans = await TreatmentPlan.find({ _id: { $nin: used }, patientId: inv.patientId, treatmentId: treatment._id, $or: [{ status: { $in: ['Active', 'On Hold'] } }, { status: 'Completed', updatedAt: { $gte: dayjs().subtract(30, 'day').toDate() } }] }).sort('-createdAt').session(session);
    const unbilled = plans.filter((p) => !p.invoiceId);
    let plan = unbilled.find((p) => p.source !== 'staff') || unbilled.find((p) => (pkg ? String(p.packageId) === String(pkg._id) : !p.packageId) && p.totalSessions >= need);
    if (plan) {
      await grow(plan, need, session); plan.invoiceId = inv._id;
      if (pkg && !plan.packageId) { plan.packageId = pkg._id; if (pkg.validityDays) plan.expiresAt = dayjs(plan.startDate).add(pkg.validityDays, 'day').toDate(); await TreatmentPackage.updateOne({ _id: pkg._id }, { $inc: { sold: 1 } }).session(session); }
      await plan.save({ session });
    } else {
      // Paying visit by visit for a plan that is still running.
      if (!pkg && plans.some((p) => p.status === 'Active' && p.totalSessions - p.completedSessions >= need)) continue;
      plan = await startPlan(tenant, by, { patientId: inv.patientId, packageId: pkg?._id, treatmentId: treatment._id, totalSessions: need, startDate: inv.date, source: 'bill', invoiceId: inv._id }, session);
    }
    out.push(plan);
  }
  inv.tracked = true; if (out.length) inv.planId = out[0]._id; await inv.save({ session });
  return out;
}

async function planFromVisit(tenant, by, a, session) {
  if (a.sessionId || a.tracked || ['Cancelled', 'No Show'].includes(a.status) || !hasSessions(await Treatment.findById(a.treatmentId).session(session))) return;
  const s = await sessionForVisit(tenant, by, a, session); a.set({ sessionId: s._id, tracked: true }); await a.save({ session });
  s.set({ appointmentId: a._id, scheduledAt: a.start, status: 'Scheduled', doctorId: a.doctorId });
  if (a.status === 'Completed') {
    s.set({ status: 'Completed', completedAt: a.completedAt || a.end, completedBy: by });
    const plan = await TreatmentPlan.findById(s.planId).session(session); plan.completedSessions += 1; if (plan.completedSessions >= plan.totalSessions) plan.status = 'Completed'; await plan.save({ session });
  }
  await s.save({ session });
}

const WHO = { path: 'patientId', select: 'firstName lastName patientNo phone' };
/** Bills and visits with a treatment that no plan counts yet. */
export async function missingPlans(kind) {
  const T = (await Treatment.find(kind ? { kind } : {}).select('name').lean()).filter(hasSessions); const ids = T.map((t) => t._id); const name = (id) => T.find((t) => String(t._id) === String(id))?.name;
  const [bills, visits] = await Promise.all([
    Invoice.find({ 'items.treatmentId': { $in: ids }, planId: null, tracked: { $ne: true }, status: { $nin: ['Cancelled', 'Refunded'] } }).sort('-date').limit(200).select('invoiceNo patientId date items').populate(WHO).lean(),
    Appointment.find({ treatmentId: { $in: ids }, sessionId: null, tracked: { $ne: true }, status: { $nin: ['Cancelled', 'No Show'] } }).sort('-start').limit(200).select('appointmentNo patientId start treatmentId status').populate(WHO).lean(),
  ]);
  return [...bills.map((i) => ({ type: 'bill', id: i._id, no: i.invoiceNo, date: i.date, patient: i.patientId, treatment: [...new Set(i.items.map((x) => name(x.treatmentId)).filter(Boolean))].join(', ') })),
    ...visits.map((a) => ({ type: 'visit', id: a._id, no: a.appointmentNo, date: a.start, patient: a.patientId, treatment: name(a.treatmentId), status: a.status }))];
}
/** Add them to plans, or mark them as not needed. Bills go first, so a visit finds the sessions that were paid. */
export async function addMissing(tenant, by, items, skip) {
  let done = 0;
  for (const type of ['bill', 'visit']) for (const x of items.filter((i) => i.type === type)) {
    await tx(async (session) => {
      const doc = await (type === 'bill' ? Invoice : Appointment).findById(x.id).session(session); if (!doc) throw notFound('Record not found');
      if (skip) { doc.tracked = true; await doc.save({ session }); } else if (type === 'bill') await planFromInvoice(tenant, by, doc, session); else await planFromVisit(tenant, by, doc, session);
    });
    done += 1;
  }
  return done;
}

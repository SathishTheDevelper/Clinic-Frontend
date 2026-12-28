import { badRequest, conflict, notFound } from '../lib/errors.js';
import { dayjs } from '../lib/dates.js';
import { tx } from '../lib/tx.js';
import { Appointment, BookingSlot, FollowUp, InventoryItem, Patient, StockMovement, Treatment, TreatmentPackage, TreatmentPlan, TreatmentSession } from '../models/clinic.js';
import { nextNumber } from '../models/platform.js';
import { createInvoice } from './billing.js';

/** Start a plan: one plan, all its session records, and (if asked) the invoice, saved together. */
export async function createPlan(tenant, by, d) {
  return tx(async (session) => {
    const patient = await Patient.findOne({ _id: d.patientId, status: { $ne: 'Archived' } }).session(session); if (!patient) throw notFound('Patient not found');
    let pkg = null;
    if (d.packageId) { pkg = await TreatmentPackage.findOne({ _id: d.packageId, active: true }).session(session); if (!pkg) throw notFound('Package not found or not active'); }
    const treatment = await Treatment.findById(pkg ? pkg.treatmentId : d.treatmentId).session(session); if (!treatment) throw notFound('Treatment not found');
    const total = pkg ? pkg.totalSessions : d.totalSessions; if (!total) throw badRequest('Enter the number of sessions');
    const planNo = await nextNumber(`${tenant._id}:plan`, 'PLN', session); const startDate = d.startDate || new Date();
    const [plan] = await TreatmentPlan.create([{
      planNo, patientId: patient._id, treatmentId: treatment._id, kind: treatment.kind, packageId: pkg?._id, doctorId: d.doctorId, therapistId: d.therapistId, assessment: d.assessment, diagnosis: d.diagnosis, recommendation: d.recommendation,
      totalSessions: total, startDate, expiresAt: pkg?.validityDays ? dayjs(startDate).add(pkg.validityDays, 'day').toDate() : undefined, createdBy: by,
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
  });
}

export const cancelPlan = (id, status) => tx(async (session) => {
  const plan = await TreatmentPlan.findById(id).session(session); if (!plan) throw notFound('Plan not found');
  if (['Completed', 'Cancelled'].includes(plan.status)) throw conflict(`This plan is ${plan.status.toLowerCase()}`);
  plan.status = status; await plan.save({ session });
  if (status === 'Cancelled') {
    const open = await TreatmentSession.find({ planId: plan._id, status: { $in: ['Not Scheduled', 'Scheduled'] } }).session(session);
    const appts = open.map((s) => s.appointmentId).filter(Boolean);
    await TreatmentSession.updateMany({ _id: { $in: open.map((s) => s._id) } }, { status: 'Cancelled' }).session(session);
    if (appts.length) {
      await Appointment.updateMany({ _id: { $in: appts }, status: { $in: ['Pending', 'Confirmed', 'Rescheduled'] } }, { $set: { status: 'Cancelled', cancelReason: 'Treatment plan cancelled' } }).session(session);
      await BookingSlot.deleteMany({ appointmentId: { $in: appts } }).session(session);
    }
  }
  return plan;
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
  if (!['Not Scheduled', 'Scheduled'].includes(s.status)) throw conflict(`This session is already ${s.status.toLowerCase()}`);
  const plan = await TreatmentPlan.findById(s.planId).session(session);
  if (plan.status !== 'Active') throw conflict(`The treatment plan is ${plan.status.toLowerCase()}`);
  const consumables = [];
  for (const c of d.consumables || []) { const item = await moveStock({ itemId: c.itemId, type: 'Used', quantity: c.quantity, sessionId: s._id, by: user.name, note: `${plan.planNo} session ${s.number}` }, session); consumables.push({ itemId: item._id, name: item.name, quantity: c.quantity }); }
  s.set({ status: 'Completed', completedAt: d.completedAt || new Date(), completedBy: user.name, procedureNotes: d.procedureNotes, reaction: d.reaction, parameters: d.parameters, consumables }); await s.save({ session });
  plan.completedSessions += 1; if (plan.completedSessions >= plan.totalSessions) plan.status = 'Completed'; await plan.save({ session });
  if (d.followUpOn) await FollowUp.create([{ patientId: s.patientId, planId: plan._id, doctorId: s.doctorId, dueOn: d.followUpOn, reason: `After session ${s.number}`, createdBy: user.name }], { session });
  return s;
});

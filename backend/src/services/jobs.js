import { runAsTenant } from '../context.js';
import { dayjs } from '../lib/dates.js';
import { loadSubscription } from '../middleware/index.js';
import { Appointment, Doctor, FollowUp, Invoice, NotificationTemplate, Patient, TreatmentPlan, TreatmentSession } from '../models/clinic.js';
import { Tenant } from '../models/platform.js';
import { payLink } from './billing.js';
import { dispatchQueue, notify, rupees, when } from './notify.js';
import { runSubscriptionCycle } from './subscriptions.js';

/** Queue reminders for one clinic. dedupeKey makes each reminder go out once, however often this runs. */
export async function queueReminders(tenant) {
  const now = new Date(); const tz = tenant.timezone;
  const hours = Object.fromEntries((await NotificationTemplate.find().lean()).map((t) => [t.trigger, t.hoursBefore || 24]));
  const until = (k) => dayjs(now).add(hours[k] || 24, 'hour').toDate();
  for (const a of await Appointment.find({ status: { $in: ['Confirmed', 'Rescheduled'] }, start: { $gt: now, $lte: until('appointment_reminder') } }).lean()) {
    const [patient, doctor] = await Promise.all([Patient.findById(a.patientId).lean(), Doctor.findById(a.doctorId).lean()]);
    await notify(tenant, 'appointment_reminder', { patient, vars: { doctor: doctor.name, ...when(a.start, tz) }, dedupeKey: `appt:${a._id}:${a.start.getTime()}` });
  }
  // Sessions that already have an appointment get the appointment reminder instead of two messages.
  for (const s of await TreatmentSession.find({ status: 'Scheduled', appointmentId: null, scheduledAt: { $gt: now, $lte: until('session_reminder') } }).lean()) await notify(tenant, 'session_reminder', { patient: await Patient.findById(s.patientId).lean(), vars: when(s.scheduledAt, tz), dedupeKey: `sess:${s._id}:${s.scheduledAt.getTime()}` });
  for (const f of await FollowUp.find({ status: 'Pending', dueOn: { $gt: dayjs(now).subtract(1, 'day').toDate(), $lte: until('followup_reminder') } }).lean()) await notify(tenant, 'followup_reminder', { patient: await Patient.findById(f.patientId).lean(), vars: when(f.dueOn, tz), dedupeKey: `fup:${f._id}:${f.dueOn.getTime()}` });
  const week = Math.floor(now / (7 * 86400000));
  for (const i of await Invoice.find({ status: { $in: ['Unpaid', 'Partially Paid'] }, dueDate: { $ne: null, $lte: now } }).lean()) {
    const link = tenant.razorpay?.enabled ? `Pay online: ${await payLink(tenant._id, i._id)}` : '';
    await notify(tenant, 'invoice_outstanding', { patient: await Patient.findById(i.patientId).lean(), vars: { amount: rupees(i.total - i.paid), invoice: i.invoiceNo, link }, dedupeKey: `due:${i._id}:${week}` });
  }
  await TreatmentPlan.updateMany({ status: 'Active', expiresAt: { $lte: now } }, { status: 'Expired' });
}

export async function runJobs() {
  const subscriptions = await runSubscriptionCycle();
  for await (const tenant of Tenant.find({ status: 'Active' }).lean()) {
    try { if ((await loadSubscription(tenant)).usable) await runAsTenant(tenant._id, () => queueReminders(tenant)); } catch (e) { console.error(JSON.stringify({ severity: 'ERROR', message: `reminders ${tenant.slug}: ${e.message}` })); }
  }
  return { subscriptions, messages: await dispatchQueue() };
}
export function startWorker(ms = 60000) {
  let busy = false;
  const tick = async () => { if (busy) return; busy = true; try { await runJobs(); } catch (e) { console.error(JSON.stringify({ severity: 'ERROR', message: `jobs: ${e.message}` })); } busy = false; };
  const t = setInterval(tick, ms); t.unref(); tick(); return t;
}

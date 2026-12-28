import { runAsSystem, runAsTenant } from '../context.js';
import { sendEmail, sendWhatsApp } from '../lib/channels.js';
import { dayjs } from '../lib/dates.js';
import { Notification, NotificationTemplate, PatientConsent } from '../models/clinic.js';
import { Tenant } from '../models/platform.js';
import { loadSubscription } from '../middleware/index.js';

export const TRIGGERS = [
  { trigger: 'appointment_new', name: 'New appointment', inApp: true, subject: 'We received your appointment request', body: 'Hello {{patient}}, we received your appointment with {{doctor}} at {{clinic}} on {{date}} at {{time}}. We will confirm it soon.' },
  { trigger: 'appointment_confirmed', name: 'Appointment confirmed', whatsapp: true, subject: 'Your appointment is confirmed', body: 'Hello {{patient}}, your appointment with {{doctor}} at {{clinic}} is confirmed for {{date}} at {{time}}.' },
  { trigger: 'appointment_reminder', name: 'Appointment reminder', whatsapp: true, hoursBefore: 24, subject: 'Appointment reminder', body: 'Hello {{patient}}, this is a reminder of your appointment with {{doctor}} at {{clinic}} on {{date}} at {{time}}.' },
  { trigger: 'appointment_rescheduled', name: 'Appointment moved', whatsapp: true, subject: 'Your appointment has a new time', body: 'Hello {{patient}}, your appointment with {{doctor}} at {{clinic}} is now on {{date}} at {{time}}.' },
  { trigger: 'appointment_cancelled', name: 'Appointment cancelled', whatsapp: true, inApp: true, subject: 'Your appointment is cancelled', body: 'Hello {{patient}}, your appointment at {{clinic}} on {{date}} at {{time}} is cancelled. Please contact us for a new time.' },
  { trigger: 'session_reminder', name: 'Treatment session reminder', whatsapp: true, hoursBefore: 24, subject: 'Your next visit', body: 'Hello {{patient}}, your next visit at {{clinic}} is on {{date}} at {{time}}.' },
  { trigger: 'followup_reminder', name: 'Follow-up reminder', whatsapp: true, hoursBefore: 24, subject: 'Time for your follow-up', body: 'Hello {{patient}}, your follow-up visit at {{clinic}} is due on {{date}}. Please contact us to book a time.' },
  { trigger: 'payment_received', name: 'Payment received', subject: 'Payment received', body: 'Hello {{patient}}, {{clinic}} received your payment of {{amount}}. Receipt number: {{receipt}}.' },
  { trigger: 'invoice_outstanding', name: 'Payment pending', subject: 'Payment pending', body: 'Hello {{patient}}, {{amount}} is pending for invoice {{invoice}} at {{clinic}}. {{link}}' },
  { trigger: 'subscription_renewal', name: 'ClinicOS plan renewal', owner: true, inApp: true, subject: 'Your ClinicOS plan', body: 'Hello {{owner}}, the ClinicOS plan for {{clinic}} is due on {{date}}. Amount: {{amount}}.' },
  { trigger: 'subscription_payment_failed', name: 'ClinicOS payment failed', owner: true, inApp: true, subject: 'ClinicOS payment failed', body: 'Hello {{owner}}, the ClinicOS payment of {{amount}} for {{clinic}} did not go through. Please try again to keep your account active.' },
];
export const defaultTemplates = () => TRIGGERS.map(({ owner, ...t }) => ({ email: true, whatsapp: false, inApp: false, ...t }));

const fill = (s, vars) => String(s || '').replace(/\{\{(\w+)\}\}/g, (_m, k) => vars[k] ?? '').trim();
/** WhatsApp template variables {{1}}, {{2}}… follow the order the words appear in our message. */
const ordered = (s, vars) => [...String(s || '').matchAll(/\{\{(\w+)\}\}/g)].map((m) => String(vars[m[1]] ?? ''));
export const rupees = (p) => `Rs. ${(p / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const when = (d, tz) => ({ date: dayjs(d).tz(tz).format('DD MMM YYYY'), time: dayjs(d).tz(tz).format('hh:mm A') });

/** Put a message in the queue. A failed notification must never break the booking or payment that caused it. */
export async function notify(tenant, trigger, { patient, vars = {}, dedupeKey, link } = {}) {
  try {
    const meta = TRIGGERS.find((t) => t.trigger === trigger);
    const tpl = (await NotificationTemplate.findOne({ trigger }).lean()) || { email: true, ...meta };
    const all = { clinic: tenant.name, patient: patient?.firstName, owner: tenant.owner?.name, ...vars };
    const body = fill(tpl.body, all); const subject = fill(tpl.subject, all);
    const { features } = await loadSubscription(tenant);
    let allowed = true;
    if (patient) {
      const c = await PatientConsent.findOne({ patientId: patient._id, type: 'WhatsApp and Email Messages' }).sort('-givenAt').lean();
      allowed = !c || (c.given && !c.withdrawnAt);
    }
    const to = meta?.owner ? tenant.owner || {} : patient || {};
    const rows = [];
    const row = (channel, extra) => rows.push({ channel, trigger, patientId: patient?._id, subject, body, link, ...(dedupeKey && { dedupeKey: `${channel}:${dedupeKey}` }), ...extra });
    const outside = (channel, dest, missing) => row(channel, { to: dest, params: ordered(tpl.body, all), template: tpl.whatsappTemplate, ...(!allowed ? { status: 'Skipped', error: 'Patient does not want messages' } : !dest && { status: 'Skipped', error: missing }) });
    if (tpl.email) outside('email', to.email, 'No email address saved');
    if (tpl.whatsapp && !meta?.owner && features.includes('whatsapp')) outside('whatsapp', to.phone, 'No phone number saved');
    if (tpl.inApp) row('in_app', { status: 'Unread', body: patient ? `${patient.firstName} ${patient.lastName || ''}`.trim() + (vars.date ? ` - ${vars.date} ${vars.time || ''}` : '') : body });
    for (const r of rows) await Notification.create(r).catch((e) => { if (e.code !== 11000) throw e; });
  } catch (e) { console.error(JSON.stringify({ severity: 'ERROR', message: `notify ${trigger}: ${e.message}` })); }
}

/** Send queued messages. Each one is claimed first, so two workers cannot send it twice. */
export async function dispatchQueue(max = 100) {
  let done = 0;
  await runAsSystem(() => Notification.updateMany({ status: 'Sending', updatedAt: { $lt: new Date(Date.now() - 600000) } }, { status: 'Failed', error: 'Sending was interrupted. It was not sent again, to avoid a double message.' }));
  while (done < max) {
    const n = await runAsSystem(() => Notification.findOneAndUpdate({ status: 'Queued', sendAfter: { $lte: new Date() } }, { status: 'Sending', $inc: { attempts: 1 } }, { sort: 'sendAfter', returnDocument: 'after' }).lean());
    if (!n) break;
    done += 1;
    const tenant = await Tenant.findById(n.tenantId).select('+whatsapp.tokenEnc').lean();
    let set;
    try {
      const r = !tenant ? { skipped: 'Clinic not found' } : n.channel === 'email'
        ? (tenant.emailEnabled ? await sendEmail({ to: n.to, subject: n.subject, text: n.body, fromName: tenant.name }) : { skipped: 'Email is switched off in clinic settings' })
        : await sendWhatsApp(tenant, { to: n.to, template: n.template, params: n.params });
      set = r.sent ? { status: 'Sent', sentAt: new Date(), error: '' } : { status: 'Skipped', error: r.skipped };
    } catch (e) {
      set = n.attempts >= 3 ? { status: 'Failed', error: e.message.slice(0, 300) } : { status: 'Queued', error: e.message.slice(0, 300), sendAfter: new Date(Date.now() + n.attempts * 5 * 60000) };
    }
    await runAsTenant(n.tenantId, () => Notification.updateOne({ _id: n._id }, set));
  }
  return done;
}

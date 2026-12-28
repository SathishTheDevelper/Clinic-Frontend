import express, { Router } from 'express';
import { runAsTenant } from '../context.js';
import { audit } from '../lib/audit.js';
import { range } from '../lib/dates.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { body, created, escapeRegex, ok, paginate, str } from '../lib/http.js';
import { invoicePdf, platformInvoicePdf, receiptPdf } from '../lib/pdf.js';
import { platformGateway } from '../lib/razorpay.js';
import { id, need, opt, optDate, optId, paise, percent, z } from '../lib/schema.js';
import { tx } from '../lib/tx.js';
import { can, feature } from '../middleware/index.js';
import { Invoice, PAYMENT_METHODS, Patient, Payment, PaymentOrder, Refund } from '../models/clinic.js';
import { PlatformInvoice, PlatformPayment, Subscription, SubscriptionPlan, SupportTicket, Tenant, WebhookEvent, nextNumber } from '../models/platform.js';
import { applyAdvance, cancelInvoice, clinicGateway, confirmOnline, createInvoice, payLink, recordPayment, refund, settleOnline, startOnline, undoRefund } from '../services/billing.js';
import { planFromInvoice } from '../services/plans.js';
import { cancelSub, choosePlan, confirmPlatform, couponFor, platformPaymentFailed, priceOf, settings, settlePlatformGateway, startPlatformPayment } from '../services/subscriptions.js';
import { idParam } from './patients.js';

const router = () => { const r = Router(); r.param('id', idParam); return r; };
const oid = (v) => (id.safeParse(v).success ? v : undefined);
const PATIENT = { path: 'patientId', select: 'firstName lastName patientNo phone' };
const patientIds = async (q) => { const r = new RegExp(escapeRegex(q), 'i'); return (await Patient.find({ $or: [{ firstName: r }, { lastName: r }, { phone: r }, { patientNo: r }] }).select('_id').limit(500).lean()).map((p) => p._id); };
const when = (req, f, k) => { if (str(req.query.from) || str(req.query.to)) { const { from, to } = range(req.query, req.tenant.timezone); f[k] = { $gte: from, $lte: to }; } };

export const invoices = router(); invoices.use(feature('billing'));
invoices.get('/', can('billing.read'), async (req, res) => { const f = {}; when(req, f, 'date'); if (str(req.query.status)) f.status = { $in: str(req.query.status).split(',') }; if (oid(req.query.patientId)) f.patientId = req.query.patientId; const q = str(req.query.q); if (q) f.$or = [{ invoiceNo: new RegExp(escapeRegex(q), 'i') }, { patientId: { $in: await patientIds(q) } }]; const r = await paginate(Invoice, f, req, { sort: '-date', sortable: ['date', 'total'], populate: [PATIENT] }); ok(res, r.items, r.meta); });
invoices.post('/', can('billing.write'), body(z.object({ countSessions: z.boolean().optional(), patientId: id, planId: optId, appointmentId: optId, date: optDate, dueDate: optDate, notes: opt(1000), items: z.array(z.object({ description: need(200), treatmentId: optId, packageId: optId, quantity: z.number().int().min(1).max(1000), unitPrice: paise, discount: paise.optional(), taxPercent: percent.optional() })).min(1, 'Add at least one item').max(50) })), async (req, res) => { const i = await tx(async (session) => { const inv = await createInvoice(req.tenant, req.user.name, req.body, session); if (req.features.includes('treatments')) { if (req.body.countSessions === false) { inv.tracked = true; await inv.save({ session }); } else await planFromInvoice(req.tenant, req.user.name, inv, session); } return inv; }); await audit(req, 'invoice.create', { entity: 'Invoice', id: i._id, patientId: i.patientId, summary: `Invoice ${i.invoiceNo} created` }); created(res, i); });
invoices.get('/:id', can('billing.read'), async (req, res) => { const i = await Invoice.findById(req.params.id).populate(PATIENT).lean(); if (!i) throw notFound(); const [payments, refunds, advance] = await Promise.all([Payment.find({ 'allocations.invoiceId': i._id }).sort('paidAt').lean(), Refund.find({ invoiceId: i._id }).lean(), Payment.find({ patientId: i.patientId._id, unallocated: { $gt: 0 } }).select('unallocated').lean()]); ok(res, { ...i, payments, refunds, advance: advance.reduce((n, p) => n + p.unallocated, 0) }); });
invoices.get('/:id/pdf', can('billing.read'), async (req, res) => { const invoice = await Invoice.findById(req.params.id).lean(); if (!invoice) throw notFound(); invoicePdf(res, { tenant: req.tenant, invoice, patient: await Patient.findById(invoice.patientId).lean() }); });
invoices.post('/:id/cancel', can('billing.write'), body(z.object({ reason: need(300) })), async (req, res) => { const i = await cancelInvoice(req.params.id, req.body.reason); await audit(req, 'invoice.cancel', { entity: 'Invoice', id: i._id, patientId: i.patientId, summary: `Invoice ${i.invoiceNo} cancelled` }); ok(res, i); });
invoices.post('/:id/apply-advance', can('billing.write'), async (req, res) => { const i = await applyAdvance(req.params.id); await audit(req, 'invoice.advance', { entity: 'Invoice', id: i._id, patientId: i.patientId, summary: `Advance used on ${i.invoiceNo}` }); ok(res, i); });
invoices.post('/:id/online', can('billing.write'), body(z.object({ amount: paise.optional() })), async (req, res) => ok(res, await startOnline(req.tenant, req.params.id, req.body.amount)));
invoices.get('/:id/pay-link', can('billing.read'), async (req, res) => { await clinicGateway(req.tenant._id); if (!(await Invoice.exists({ _id: req.params.id }))) throw notFound(); ok(res, { url: await payLink(req.tenant._id, req.params.id) }); });

export const checkout = z.object({ orderId: need(60), paymentId: need(60), signature: need(200) });
export const payments = router(); payments.use(feature('billing'));
payments.get('/', can('billing.read'), async (req, res) => { const f = {}; when(req, f, 'paidAt'); if (str(req.query.method)) f.method = str(req.query.method); if (oid(req.query.patientId)) f.patientId = req.query.patientId; const q = str(req.query.q); if (q) f.$or = [{ receiptNo: new RegExp(escapeRegex(q), 'i') }, { patientId: { $in: await patientIds(q) } }]; const r = await paginate(Payment, f, req, { sort: '-paidAt', populate: [PATIENT, { path: 'allocations.invoiceId', select: 'invoiceNo' }] }); ok(res, r.items, r.meta); });
payments.post('/', can('billing.write'), body(z.object({ patientId: id, invoiceId: optId, amount: paise.min(1, 'Enter an amount'), method: z.enum(PAYMENT_METHODS.filter((m) => m !== 'Online')), reference: opt(100), note: opt(300), paidAt: optDate, idempotencyKey: z.string().min(8).max(80).optional() })), async (req, res) => { if (req.body.paidAt > new Date()) throw badRequest('Payment date is in the future'); const p = await recordPayment(req.tenant, req.user.name, req.body); await audit(req, 'payment.create', { entity: 'Payment', id: p._id, patientId: p.patientId, summary: `Payment ${p.receiptNo} received` }); created(res, p); });
payments.post('/online/confirm', can('billing.write'), body(checkout), async (req, res) => { const p = await confirmOnline(req.tenant, req.body); await audit(req, 'payment.online', { entity: 'Payment', id: p._id, patientId: p.patientId, summary: `Online payment ${p.receiptNo} received` }); ok(res, p); });
payments.get('/:id/receipt', can('billing.read'), async (req, res) => { const payment = await Payment.findById(req.params.id).lean(); if (!payment) throw notFound(); const [patient, inv] = await Promise.all([Patient.findById(payment.patientId).lean(), Invoice.find({ _id: { $in: payment.allocations.map((a) => a.invoiceId) } }).select('invoiceNo').lean()]); receiptPdf(res, { tenant: req.tenant, payment, patient, invoices: Object.fromEntries(inv.map((i) => [String(i._id), i.invoiceNo])) }); });

export const refunds = router(); refunds.use(feature('billing'));
refunds.get('/', can('billing.read'), async (req, res) => { const f = {}; when(req, f, 'refundedAt'); if (str(req.query.status)) f.status = str(req.query.status); if (str(req.query.q)) f.$or = [{ refundNo: new RegExp(escapeRegex(str(req.query.q)), 'i') }, { patientId: { $in: await patientIds(str(req.query.q)) } }]; const r = await paginate(Refund, f, req, { sort: '-refundedAt', populate: [PATIENT, { path: 'invoiceId', select: 'invoiceNo' }, { path: 'paymentId', select: 'receiptNo method' }] }); ok(res, r.items, r.meta); });
refunds.post('/', can('refunds.write'), body(z.object({ paymentId: id, invoiceId: optId, amount: paise.min(1, 'Enter an amount'), method: z.enum(PAYMENT_METHODS).optional(), reason: need(300) })), async (req, res) => { const r = await refund(req.tenant, req.user.name, req.body); await audit(req, 'refund.create', { entity: 'Refund', id: r._id, patientId: r.patientId, summary: `Refund ${r.refundNo}: ${r.status}` }); created(res, r); });

/* ---------- The clinic's own ClinicOS plan ---------- */
export const subscriptions = router();
const manage = can('subscription.manage');
subscriptions.get('/', manage, async (req, res) => { const [s, subscription, plans, invoices] = await Promise.all([settings(), Subscription.findOne({ tenantId: req.tenant._id }).populate('planId nextPlanId').lean(), SubscriptionPlan.find({ active: true }).sort('order').lean(), PlatformInvoice.find({ tenantId: req.tenant._id }).sort('-createdAt').limit(50).populate('planId', 'name').lean()]); ok(res, { subscription, plans, invoices, gstPercent: s.gstPercent, support: { email: s.supportEmail, phone: s.supportPhone }, features: req.features }); });
const choice = z.object({ planId: id, cycle: z.enum(['monthly', 'annual']), couponCode: opt(20) });
subscriptions.post('/coupon', manage, body(choice), async (req, res) => { const p = await SubscriptionPlan.findOne({ _id: req.body.planId, active: true }).lean(); if (!p) throw notFound(); const amount = priceOf(p, req.body.cycle); const { discount } = await couponFor(req.body.couponCode, p.code, req.body.cycle, amount); ok(res, { amount, discount }); });
subscriptions.post('/choose', manage, body(choice), async (req, res) => { const r = await choosePlan(req.tenant._id, req.body); await audit(req, 'subscription.choose', { summary: r.scheduled ? 'Lower plan chosen for the next period' : `Plan chosen, invoice ${r.invoice.number}` }); ok(res, r); });
subscriptions.post('/cancel', manage, body(z.object({ reason: need(500) })), async (req, res) => { await audit(req, 'subscription.cancel', { summary: 'Plan cancellation asked' }); ok(res, await cancelSub(req.tenant._id, req.body.reason)); });
subscriptions.post('/undo-cancel', manage, async (req, res) => ok(res, await cancelSub(req.tenant._id, '', true)));
subscriptions.post('/invoices/:id/pay', manage, async (req, res) => ok(res, await startPlatformPayment(req.tenant._id, req.params.id)));
subscriptions.post('/confirm', manage, body(checkout), async (req, res) => ok(res, await confirmPlatform(req.tenant._id, req.body)));
subscriptions.get('/invoices/:id/pdf', manage, async (req, res) => { const invoice = await PlatformInvoice.findOne({ _id: req.params.id, tenantId: req.tenant._id }).populate('planId').lean(); if (!invoice) throw notFound(); platformInvoicePdf(res, { settings: await settings(), invoice, tenant: req.tenant, plan: invoice.planId }); });

export const tickets = router();
tickets.get('/', async (req, res) => { const r = await paginate(SupportTicket, { tenantId: req.tenant._id }, req, { sort: '-updatedAt', select: '-assignedTo' }); ok(res, r.items, r.meta); });
tickets.post('/', body(z.object({ subject: need(150), message: need(4000), priority: z.enum(['Low', 'Normal', 'High', 'Urgent']) })), async (req, res) => created(res, await SupportTicket.create({ tenantId: req.tenant._id, number: await nextNumber('platform:ticket', 'TKT'), subject: req.body.subject, priority: req.body.priority, createdBy: req.user.name, messages: [{ from: 'clinic', name: req.user.name, text: req.body.message }] })));
tickets.post('/:id/reply', body(z.object({ message: need(4000) })), async (req, res) => { const t = await SupportTicket.findOne({ _id: req.params.id, tenantId: req.tenant._id }); if (!t) throw notFound(); if (t.status === 'Closed') throw conflict('This ticket is closed. Please open a new one.'); t.messages.push({ from: 'clinic', name: req.user.name, text: req.body.message }); t.status = 'Open'; await t.save(); ok(res, t); });

/* ---------- Razorpay webhooks: raw body, signature first, each event once ---------- */
export const webhooks = Router();
webhooks.use(express.raw({ type: '*/*', limit: '1mb' }));
async function once(eventId, source, fn) {
  if (eventId && await WebhookEvent.exists({ _id: eventId })) return;
  await fn(); // if this throws, Razorpay will send the event again
  if (eventId) await WebhookEvent.updateOne({ _id: eventId }, { source }, { upsert: true });
}
const read = (req, gateway) => { if (!Buffer.isBuffer(req.body) || !gateway.webhookSignatureOk(req.body, req.headers['x-razorpay-signature'])) throw badRequest('Bad signature'); return JSON.parse(req.body.toString('utf8')); };
const quiet = async (fn) => { try { await fn(); } catch (e) { if (e.status !== 404) throw e; } }; // an order that is not ours: accept and ignore
webhooks.post('/razorpay/platform', async (req, res) => {
  const event = read(req, platformGateway()); const p = event.payload?.payment?.entity;
  await once(req.headers['x-razorpay-event-id'] && `platform:${req.headers['x-razorpay-event-id']}`, 'platform', async () => { if (!p?.order_id) return; if (event.event === 'payment.captured') await quiet(() => settlePlatformGateway(p.order_id, p)); if (event.event === 'payment.failed') await platformPaymentFailed(p.order_id, p); });
  res.json({ success: true });
});
webhooks.post('/razorpay/clinic/:id', async (req, res) => {
  if (!oid(req.params.id)) throw notFound(); const tenant = await Tenant.findById(req.params.id).lean(); if (!tenant) throw notFound();
  const event = read(req, await clinicGateway(tenant._id)); const p = event.payload?.payment?.entity; const rf = event.payload?.refund?.entity;
  await once(req.headers['x-razorpay-event-id'] && `${tenant._id}:${req.headers['x-razorpay-event-id']}`, 'clinic', () => runAsTenant(tenant._id, async () => {
    if (event.event === 'payment.captured' && p?.order_id) await quiet(() => settleOnline(tenant, p.order_id, p));
    if (event.event === 'payment.failed' && p?.order_id) await PaymentOrder.updateOne({ gatewayOrderId: p.order_id, status: 'Created' }, { status: 'Failed', error: p.error_description });
    if (rf) { const f = { status: 'Processing', $or: [{ gatewayRefundId: rf.id }, ...(rf.receipt ? [{ refundNo: rf.receipt }] : [])] }; if (event.event === 'refund.processed') await Refund.updateOne(f, { $set: { status: 'Completed', gatewayRefundId: rf.id }, $unset: { error: 1 } }); if (event.event === 'refund.failed') { const r = await Refund.findOne(f); if (r) await undoRefund(r._id, 'Razorpay could not complete this refund'); } }
  }));
  res.json({ success: true });
});
export { PlatformPayment };

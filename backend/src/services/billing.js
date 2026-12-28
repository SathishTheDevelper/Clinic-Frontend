import { config, originFor, isFreeHost } from '../config.js';
import { decrypt, hmac, safeEqual } from '../lib/crypto.js';
import { AppError, badRequest, conflict, notFound } from '../lib/errors.js';
import { razorpay } from '../lib/razorpay.js';
import { tx } from '../lib/tx.js';
import { Invoice, Patient, Payment, PaymentOrder, Refund, TreatmentPlan, TreatmentSession } from '../models/clinic.js';
import { Domain, Tenant, nextNumber } from '../models/platform.js';
import { notify, rupees } from './notify.js';

/** All sums are done here on the server, in whole paise. */
export function totals(items) {
  const lines = items.map((i) => {
    const gross = Math.round(i.quantity * i.unitPrice); const discount = i.discount || 0;
    if (discount > gross) throw badRequest('Discount is more than the price');
    const tax = Math.round(((gross - discount) * (i.taxPercent || 0)) / 100);
    return { ...i, discount, tax, total: gross - discount + tax, gross };
  });
  const sum = (k) => lines.reduce((s, l) => s + l[k], 0);
  return { items: lines.map(({ gross, ...l }) => l), subtotal: sum('gross'), discount: sum('discount'), tax: sum('tax'), total: sum('total') };
}
const statusOf = (i) => (i.status === 'Cancelled' ? 'Cancelled' : i.paid > 0 && i.refunded >= i.paid ? 'Refunded' : i.paid >= i.total ? 'Paid' : i.paid > 0 ? 'Partially Paid' : 'Unpaid');

export async function createInvoice(tenant, by, d, session) {
  if (!(await Patient.exists({ _id: d.patientId }).session(session))) throw notFound('Patient not found');
  const t = totals(d.items);
  if (!t.total) throw badRequest('The invoice total must be more than zero');
  const invoiceNo = await nextNumber(`${tenant._id}:invoice`, tenant.invoice?.prefix || 'INV', session);
  const [inv] = await Invoice.create([{ patientId: d.patientId, planId: d.planId, appointmentId: d.appointmentId, date: d.date || new Date(), dueDate: d.dueDate, notes: d.notes, createdBy: by, invoiceNo, ...t }], { session });
  return inv;
}

async function putOn(invoice, amount, session) {
  invoice.paid += amount; invoice.status = statusOf(invoice); await invoice.save({ session });
}

/** Record money received. With an invoice it pays that invoice; without one it is kept as the patient's advance. */
export async function recordPayment(tenant, by, d) {
  if (d.idempotencyKey) { const old = await Payment.findOne({ idempotencyKey: d.idempotencyKey }); if (old) return old; }
  let payment;
  try {
    payment = await tx(async (session) => {
      const patient = await Patient.findById(d.patientId).session(session); if (!patient) throw notFound('Patient not found');
      const allocations = []; let left = d.amount;
      if (d.invoiceId) {
        const inv = await Invoice.findOne({ _id: d.invoiceId, patientId: d.patientId }).session(session);
        if (!inv) throw notFound('Invoice not found');
        const open = ['Unpaid', 'Partially Paid'].includes(inv.status) ? inv.total - inv.paid : 0;
        if (!open && !d.keepExtra) throw conflict(`This invoice is ${inv.status.toLowerCase()}`);
        if (d.amount > open && !d.keepExtra) throw badRequest(`Amount is more than the balance (${rupees(open)})`);
        const use = Math.min(open, d.amount); if (use) { await putOn(inv, use, session); allocations.push({ invoiceId: inv._id, amount: use }); left -= use; }
      }
      const receiptNo = await nextNumber(`${tenant._id}:receipt`, 'RCT', session);
      const [p] = await Payment.create([{ patientId: d.patientId, amount: d.amount, method: d.method, reference: d.reference, note: d.note, paidAt: d.paidAt || new Date(), gatewayOrderId: d.gatewayOrderId, gatewayPaymentId: d.gatewayPaymentId, idempotencyKey: d.idempotencyKey, receivedBy: by, receiptNo, allocations, unallocated: left }], { session });
      return p;
    });
  } catch (e) {
    if (e.code === 11000 && (d.gatewayPaymentId || d.idempotencyKey)) {
      const old = await Payment.findOne(d.gatewayPaymentId ? { gatewayPaymentId: d.gatewayPaymentId } : { idempotencyKey: d.idempotencyKey }); if (old) return old;
    }
    throw e;
  }
  const patient = await Patient.findById(d.patientId).lean();
  await notify(tenant, 'payment_received', { patient, vars: { amount: rupees(payment.amount), receipt: payment.receiptNo }, dedupeKey: `payment:${payment._id}` });
  return payment;
}

/** Use the patient's advance money on an invoice. */
export const applyAdvance = (invoiceId) => tx(async (session) => {
  const inv = await Invoice.findById(invoiceId).session(session); if (!inv) throw notFound('Invoice not found');
  if (!['Unpaid', 'Partially Paid'].includes(inv.status)) throw conflict(`This invoice is ${inv.status.toLowerCase()}`);
  let used = 0;
  for (const p of await Payment.find({ patientId: inv.patientId, unallocated: { $gt: 0 } }).sort('paidAt').session(session)) {
    const use = Math.min(p.unallocated, inv.total - inv.paid); if (!use) break;
    p.unallocated -= use; p.allocations.push({ invoiceId: inv._id, amount: use }); await p.save({ session });
    await putOn(inv, use, session); used += use;
  }
  if (!used) throw badRequest('This patient has no advance money');
  return inv;
});

export async function clinicGateway(tenantId) {
  const t = await Tenant.findById(tenantId).select('+razorpay.keySecretEnc +razorpay.webhookSecretEnc').lean();
  if (!t?.razorpay?.enabled || !t.razorpay.keyId || !t.razorpay.keySecretEnc) throw new AppError(503, 'Online payment is not set up for this clinic yet', 'GATEWAY_NOT_CONFIGURED');
  return razorpay({ keyId: t.razorpay.keyId, keySecret: decrypt(t.razorpay.keySecretEnc), webhookSecret: decrypt(t.razorpay.webhookSecretEnc) });
}

async function moveRefund(payment, invoiceId, amount, sign, session) {
  // Unused advance is returned first, then money on the invoice(s).
  payment.refunded += sign * amount;
  let left = amount;
  if (sign > 0 && !invoiceId) { const use = Math.min(payment.unallocated, left); payment.unallocated -= use; left -= use; }
  const parts = [];
  for (const a of payment.allocations) {
    if (!left) break; if (invoiceId && String(a.invoiceId) !== String(invoiceId)) continue;
    const inv = await Invoice.findById(a.invoiceId).session(session);
    const mine = Math.min(left, a.amount, inv.paid - inv.refunded); if (mine <= 0) continue;
    inv.refunded += mine; inv.status = statusOf(inv); await inv.save({ session }); parts.push({ inv: inv._id, mine }); left -= mine;
  }
  if (left) throw badRequest('Refund is more than the money left on this payment');
  await payment.save({ session }); return parts;
}

export async function refund(tenant, by, d) {
  const { r, online } = await tx(async (session) => {
    const p = await Payment.findById(d.paymentId).session(session); if (!p) throw notFound('Payment not found');
    if (p.refunded + d.amount > p.amount) throw badRequest(`Only ${rupees(p.amount - p.refunded)} can be refunded`);
    const isOnline = Boolean(p.gatewayPaymentId) && (!d.method || d.method === 'Online');
    await moveRefund(p, d.invoiceId, d.amount, 1, session);
    const refundNo = await nextNumber(`${tenant._id}:refund`, 'RFD', session);
    const [row] = await Refund.create([{ refundNo, paymentId: p._id, invoiceId: d.invoiceId || p.allocations[0]?.invoiceId, patientId: p.patientId, amount: d.amount, method: isOnline ? 'Online' : d.method || p.method, reason: d.reason, refundedBy: by, status: isOnline ? 'Processing' : 'Completed' }], { session });
    return { r: row, online: isOnline && p.gatewayPaymentId };
  });
  if (!online) return r;
  try {
    const g = await (await clinicGateway(tenant._id)).refund(online, d.amount, r.refundNo);
    r.set({ gatewayRefundId: g.id, status: g.status === 'processed' ? 'Completed' : 'Processing' }); await r.save();
  } catch (e) {
    // Only undo when Razorpay clearly said no. If the answer was lost, the money may have moved.
    if (e.code === 'GATEWAY_REJECTED' || e.code === 'GATEWAY_NOT_CONFIGURED') { await undoRefund(r._id, e.message); throw e; }
    r.error = 'Razorpay did not answer. Check the Razorpay dashboard.'; await r.save();
  }
  return r;
}
export const undoRefund = (refundId, error) => tx(async (session) => {
  const r = await Refund.findOne({ _id: refundId, status: 'Processing' }).session(session); if (!r) return;
  const p = await Payment.findById(r.paymentId).session(session); p.refunded -= r.amount; let left = r.amount;
  for (const a of p.allocations) { const inv = await Invoice.findById(a.invoiceId).session(session); const b = Math.min(left, inv.refunded, a.amount); if (b > 0) { inv.refunded -= b; inv.status = statusOf(inv); await inv.save({ session }); left -= b; } }
  p.unallocated += left; await p.save({ session }); r.set({ status: 'Failed', error }); await r.save({ session });
});

export async function cancelInvoice(id, reason) {
  return tx(async (session) => {
    const inv = await Invoice.findById(id).session(session); if (!inv) throw notFound('Invoice not found');
    if (inv.status === 'Cancelled') throw conflict('Already cancelled');
    if (inv.paid - inv.refunded > 0) throw conflict('Refund the payment first, then cancel the invoice');
    inv.set({ status: 'Cancelled', cancelReason: reason }); await inv.save({ session });
    for (const plan of await TreatmentPlan.find({ invoiceId: inv._id }).session(session)) {
      plan.invoiceId = undefined;
      // A plan made by this bill goes with it, unless a session is already done or has a date.
      if (plan.source === 'bill' && ['Active', 'On Hold'].includes(plan.status) && !(await TreatmentSession.exists({ planId: plan._id, status: { $in: ['Scheduled', 'Completed'] } }).session(session))) { plan.status = 'Cancelled'; await TreatmentSession.updateMany({ planId: plan._id, status: 'Not Scheduled' }, { status: 'Cancelled' }).session(session); }
      await plan.save({ session });
    }
    return inv;
  });
}

/* ---------- Online payment ---------- */
export async function startOnline(tenant, invoiceId, amount) {
  const inv = await Invoice.findById(invoiceId).lean(); if (!inv) throw notFound('Invoice not found');
  const balance = ['Unpaid', 'Partially Paid'].includes(inv.status) ? inv.total - inv.paid : 0;
  const pay = amount || balance;
  if (!balance) throw conflict('Nothing is due on this invoice'); if (pay > balance) throw badRequest('Amount is more than the balance'); if (pay < 100) throw badRequest('Minimum online payment is Rs. 1');
  const g = await clinicGateway(tenant._id);
  const o = await g.createOrder(pay, inv.invoiceNo, { invoice: inv.invoiceNo, tenant: String(tenant._id) });
  await PaymentOrder.create({ invoiceId: inv._id, patientId: inv.patientId, amount: pay, gatewayOrderId: o.id });
  return { orderId: o.id, amount: pay, keyId: g.keyId, invoiceNo: inv.invoiceNo };
}
/** Final step for both the browser callback and the webhook. Runs once per Razorpay payment, however often it is called. */
export async function settleOnline(tenant, orderId, gp) {
  const order = await PaymentOrder.findOne({ gatewayOrderId: orderId }); if (!order) throw notFound('Payment order not found');
  if (gp.order_id !== orderId || gp.amount !== order.amount || gp.currency !== 'INR') throw badRequest('Payment details do not match');
  if (gp.status !== 'captured') throw conflict('The payment is not completed yet');
  const p = await recordPayment(tenant, 'Online payment', { patientId: order.patientId, invoiceId: order.invoiceId, amount: order.amount, method: 'Online', reference: gp.id, gatewayOrderId: orderId, gatewayPaymentId: gp.id, keepExtra: true });
  if (order.status !== 'Paid') { order.set({ status: 'Paid', error: undefined }); await order.save(); }
  return p;
}
export async function confirmOnline(tenant, d) {
  const g = await clinicGateway(tenant._id);
  if (!g.checkoutSignatureOk(d.orderId, d.paymentId, d.signature)) throw badRequest('Payment could not be verified');
  return settleOnline(tenant, d.orderId, await g.getPayment(d.paymentId)); // ask Razorpay itself; the browser is not proof
}

export const payToken = (invoiceId) => `${invoiceId}.${hmac(`pay:${invoiceId}`, config.fileSecret).slice(0, 32)}`;
export function readPayToken(token) { const [i, s] = String(token).split('.'); if (!/^[0-9a-f]{24}$/.test(i) || !safeEqual(payToken(i).split('.')[1], s)) throw notFound('Payment link is not valid'); return i; }
export async function payLink(tenantId, invoiceId) { const d = await Domain.findOne({ tenantId, verified: true, active: true }).sort('type').lean(); if (!d) return ''; const pathHost = isFreeHost(config.rootDomain); const t = pathHost ? await Tenant.findById(tenantId).lean() : null; return pathHost && t ? `${originFor(config.rootDomain)}/${t.slug}/pay/${payToken(invoiceId)}` : `${originFor(d.host)}/pay/${payToken(invoiceId)}`; }

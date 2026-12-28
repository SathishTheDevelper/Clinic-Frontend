import { runAsTenant } from '../context.js';
import { dayjs } from '../lib/dates.js';
import { AppError, badRequest, conflict, notFound } from '../lib/errors.js';
import { platformGateway } from '../lib/razorpay.js';
import { tx } from '../lib/tx.js';
import { Coupon, PlatformInvoice, PlatformPayment, PlatformSettings, Subscription, SubscriptionPlan, Tenant, nextNumber } from '../models/platform.js';
import { notify, rupees } from './notify.js';

const add = (d, cycle) => dayjs(d).add(1, cycle === 'annual' ? 'year' : 'month').toDate();
export const settings = async () => (await PlatformSettings.findById('main').lean()) || (await PlatformSettings.create({ _id: 'main' })).toObject();
export const priceOf = (plan, cycle) => (cycle === 'annual' ? plan.annualPrice : plan.monthlyPrice);
const log = (sub, event, note) => sub.history.push({ event, note });

export async function couponFor(code, planCode, cycle, amount, session = null) {
  if (!code) return { discount: 0 };
  const c = await Coupon.findOne({ code: code.toUpperCase(), active: true }).session(session);
  if (!c || (c.validTill && c.validTill < new Date()) || (c.maxUses && c.used >= c.maxUses) || (c.plans.length && !c.plans.includes(planCode)) || (c.cycle !== 'any' && c.cycle !== cycle)) throw badRequest('This coupon is not valid for this plan');
  return { coupon: c, discount: Math.min(amount, Math.round((amount * c.percentOff) / 100) + c.amountOff) };
}

async function makeInvoice({ sub, plan, cycle, type, amount, credit = 0, couponCode, dueAt }, session) {
  const { gstPercent } = await settings();
  const { coupon, discount } = await couponFor(couponCode, plan.code, cycle, amount, session);
  if (coupon) {
    const r = await Coupon.updateOne({ _id: coupon._id, ...(coupon.maxUses && { used: { $lt: coupon.maxUses } }) }, { $inc: { used: 1 } }).session(session);
    if (!r.modifiedCount) throw badRequest('This coupon is used up');
  }
  const use = Math.min(credit, amount - discount); const base = amount - discount - use; const tax = Math.round((base * gstPercent) / 100);
  const number = await nextNumber('platform:invoice', 'COS', session);
  const [inv] = await PlatformInvoice.create([{ tenantId: sub.tenantId, number, type, planId: plan._id, cycle, amount, discount, credit: use, taxPercent: gstPercent, tax, total: base + tax, couponCode: coupon?.code, dueAt: dueAt || new Date() }], { session });
  return inv;
}

/** Give the clinic what an invoice pays for. Only called once the money is confirmed (or the total is zero). */
async function activate(inv, session) {
  const [sub, plan] = [await Subscription.findOne({ tenantId: inv.tenantId }).session(session), await SubscriptionPlan.findById(inv.planId).session(session)];
  const now = new Date(); let start = now;
  if (inv.type === 'Renewal' && ['Active', 'Past Due'].includes(sub.status) && sub.periodEnd) start = sub.periodEnd;
  else if (inv.type === 'New' && sub.status === 'Trial' && sub.trialEndsAt > now) start = sub.trialEndsAt; // unused trial days are kept
  const end = add(start, inv.cycle);
  sub.set({ planId: plan._id, cycle: inv.cycle, price: inv.amount, status: 'Active', periodStart: inv.type === 'New' ? now : start, periodEnd: end, graceEndsAt: undefined, trialEndsAt: undefined, cancelAtPeriodEnd: false, cancelledAt: undefined, nextPlanId: undefined, nextCycle: undefined });
  log(sub, inv.type === 'Renewal' ? 'Renewed' : inv.type === 'Upgrade' ? 'Upgraded' : 'Subscribed', `${plan.name}, ${inv.cycle}, ${inv.number}`);
  await sub.save({ session });
  inv.set({ status: 'Paid', paidAt: now, periodStart: sub.periodStart, periodEnd: end, lastError: undefined }); await inv.save({ session });
}

/** Clinic picks a plan. Higher price: pay now. Lower price: starts at the next renewal. */
export const choosePlan = (tenantId, { planId, cycle, couponCode }, { allowCustom = false } = {}) => tx(async (session) => {
  const plan = await SubscriptionPlan.findOne({ _id: planId, active: true }).session(session); if (!plan) throw notFound('Plan not found');
  if (plan.isCustom && !allowCustom) throw badRequest('Please contact ClinicOS for this plan');
  const sub = await Subscription.findOne({ tenantId }).populate('planId').session(session); if (!sub) throw notFound('Subscription not found');
  const price = priceOf(plan, cycle); const live = ['Active', 'Past Due'].includes(sub.status);
  if (live && String(sub.planId._id) === String(plan._id) && sub.cycle === cycle) throw conflict('You are already on this plan');
  const perDay = (p, c) => p / (c === 'annual' ? 365 : 30);
  await PlatformInvoice.updateMany({ tenantId, status: { $in: ['Pending', 'Failed'] } }, { status: 'Void' }).session(session);
  if (sub.status === 'Active' && perDay(price, cycle) < perDay(sub.price, sub.cycle)) {
    if (couponCode) throw badRequest('Coupons can be used when you pay, not when moving to a lower plan');
    sub.set({ nextPlanId: plan._id, nextCycle: cycle, cancelAtPeriodEnd: false }); log(sub, 'Downgrade planned', plan.name); await sub.save({ session });
    return { scheduled: true, startsAt: sub.periodEnd };
  }
  let credit = 0; let type = 'New';
  if (sub.status === 'Active') { type = 'Upgrade'; const all = sub.periodEnd - sub.periodStart; credit = Math.floor(sub.price * Math.max(0, Math.min(1, (sub.periodEnd - Date.now()) / all))); }
  const inv = await makeInvoice({ sub, plan, cycle, type, amount: price, credit, couponCode }, session);
  if (inv.total === 0) await activate(inv, session);
  return { invoice: inv };
});

export const cancelSub = (tenantId, reason, undo = false) => tx(async (session) => {
  const sub = await Subscription.findOne({ tenantId }).session(session); if (!sub) throw notFound('Subscription not found');
  if (undo) { if (!sub.cancelAtPeriodEnd) throw conflict('Nothing to undo'); sub.cancelAtPeriodEnd = false; log(sub, 'Cancellation withdrawn'); } else {
    if (['Expired', 'Cancelled'].includes(sub.status)) throw conflict('This plan has already ended');
    log(sub, 'Cancellation asked', reason); sub.cancelReason = reason;
    if (sub.status === 'Active') sub.cancelAtPeriodEnd = true; else sub.set({ status: 'Cancelled', cancelledAt: new Date() });
    await PlatformInvoice.updateMany({ tenantId, status: { $in: ['Pending', 'Failed'] } }, { status: 'Void' }).session(session);
  }
  await sub.save({ session }); return sub;
});

export async function startPlatformPayment(tenantId, invoiceId) {
  const inv = await PlatformInvoice.findOne({ _id: invoiceId, tenantId }); if (!inv) throw notFound('Invoice not found');
  if (!['Pending', 'Failed'].includes(inv.status)) throw conflict(`This invoice is ${inv.status.toLowerCase()}`);
  const g = platformGateway();
  if (!inv.gatewayOrderId) { inv.gatewayOrderId = (await g.createOrder(inv.total, inv.number, { invoice: inv.number })).id; await inv.save(); }
  return { orderId: inv.gatewayOrderId, amount: inv.total, keyId: g.keyId, invoiceNo: inv.number };
}

/** Save a confirmed payment and switch the plan on. Safe to call many times for the same payment. */
export async function settlePlatform(invoiceId, { gatewayPaymentId, method, reference, recordedBy }) {
  try {
    return await tx(async (session) => {
      const inv = await PlatformInvoice.findById(invoiceId).session(session); if (!inv) throw notFound('Invoice not found');
      if (gatewayPaymentId && await PlatformPayment.exists({ gatewayPaymentId, status: 'Success' }).session(session)) return inv;
      const open = ['Pending', 'Failed'].includes(inv.status);
      if (!open && !gatewayPaymentId) throw conflict(`This invoice is ${inv.status.toLowerCase()}`);
      await PlatformPayment.create([{ tenantId: inv.tenantId, invoiceId: inv._id, amount: inv.total, method, status: 'Success', gatewayPaymentId, reference, recordedBy, ...(!open && { error: `Paid again: invoice was already ${inv.status.toLowerCase()}. Refund needed.` }) }], { session });
      if (open) await activate(inv, session);
      return inv;
    });
  } catch (e) { if (e.code === 11000) return PlatformInvoice.findById(invoiceId); throw e; }
}
export async function settlePlatformGateway(orderId, gp) {
  const inv = await PlatformInvoice.findOne({ gatewayOrderId: orderId }); if (!inv) throw notFound('Invoice not found');
  if (gp.order_id !== orderId || gp.amount !== inv.total || gp.currency !== 'INR') throw badRequest('Payment details do not match');
  if (gp.status !== 'captured') throw conflict('The payment is not completed yet');
  return settlePlatform(inv._id, { gatewayPaymentId: gp.id, method: 'Razorpay', reference: gp.id, recordedBy: 'Razorpay' });
}
export async function confirmPlatform(tenantId, d) {
  const g = platformGateway();
  if (!g.checkoutSignatureOk(d.orderId, d.paymentId, d.signature)) throw badRequest('Payment could not be verified');
  if (!(await PlatformInvoice.exists({ gatewayOrderId: d.orderId, tenantId }))) throw notFound('Invoice not found');
  return settlePlatformGateway(d.orderId, await g.getPayment(d.paymentId));
}
export async function platformPaymentFailed(orderId, gp) {
  const inv = await PlatformInvoice.findOneAndUpdate({ gatewayOrderId: orderId, status: { $in: ['Pending', 'Failed'] } }, { status: 'Failed', lastError: gp.error_description || 'Payment failed' }, { returnDocument: 'after' });
  if (!inv) return;
  await PlatformPayment.create({ tenantId: inv.tenantId, invoiceId: inv._id, amount: inv.total, method: 'Razorpay', status: 'Failed', gatewayPaymentId: gp.id, error: inv.lastError }).catch((e) => { if (e.code !== 11000) throw e; });
  const tenant = await Tenant.findById(inv.tenantId).lean();
  await runAsTenant(tenant._id, () => notify(tenant, 'subscription_payment_failed', { vars: { amount: rupees(inv.total) }, dedupeKey: `subfail:${gp.id}`, link: '/admin/subscription' }));
}

/** Daily life of every subscription: renewal invoices, grace period, expiry, cancellation. */
export async function runSubscriptionCycle(now = new Date()) {
  const s = await settings(); const result = { invoices: 0, pastDue: 0, ended: 0 };
  const soon = dayjs(now).add(s.renewalNoticeDays, 'day').toDate();
  const remind = async (tenantId, vars, key) => { const t = await Tenant.findById(tenantId).lean(); if (t) await runAsTenant(t._id, () => notify(t, 'subscription_renewal', { vars, dedupeKey: key, link: '/admin/subscription' })); };
  const day = (d) => dayjs(d).tz('Asia/Kolkata').format('DD MMM YYYY');

  for (const sub of await Subscription.find({ status: 'Trial', trialEndsAt: { $gt: now, $lte: soon } }).populate('planId').lean()) await remind(sub.tenantId, { date: day(sub.trialEndsAt), amount: rupees(sub.planId.monthlyPrice) }, `trial:${sub._id}:${day(sub.trialEndsAt)}`);
  const t = await Subscription.updateMany({ status: 'Trial', trialEndsAt: { $lte: now } }, { $set: { status: 'Expired' }, $push: { history: { event: 'Trial ended' } } }); result.ended += t.modifiedCount;

  for (const { _id } of await Subscription.find({ status: 'Active', cancelAtPeriodEnd: false, periodEnd: { $lte: soon } }).select('_id').lean()) {
    const inv = await tx(async (session) => {
      const sub = await Subscription.findOne({ _id, status: 'Active', cancelAtPeriodEnd: false }).session(session); if (!sub) return null;
      if (await PlatformInvoice.exists({ tenantId: sub.tenantId, type: 'Renewal', status: { $in: ['Pending', 'Failed'] } }).session(session)) return null;
      const plan = await SubscriptionPlan.findById(sub.nextPlanId || sub.planId).session(session); const cycle = sub.nextCycle || sub.cycle;
      const made = await makeInvoice({ sub, plan, cycle, type: 'Renewal', amount: sub.nextPlanId ? priceOf(plan, cycle) : sub.price, dueAt: sub.periodEnd }, session);
      log(sub, 'Renewal invoice', made.number); await sub.save({ session });
      if (made.total === 0 && !plan.isCustom) await activate(made, session);
      return made;
    });
    if (inv) { result.invoices += 1; if (inv.status === 'Pending') await remind(inv.tenantId, { date: day(inv.dueAt), amount: rupees(inv.total) }, `renew:${inv._id}`); }
  }
  const c = await Subscription.updateMany({ status: 'Active', cancelAtPeriodEnd: true, periodEnd: { $lte: now } }, { $set: { status: 'Cancelled', cancelledAt: now }, $push: { history: { event: 'Cancelled at period end' } } }); result.ended += c.modifiedCount;
  for (const sub of await Subscription.find({ status: 'Active', cancelAtPeriodEnd: false, periodEnd: { $lte: now } }).lean()) {
    const r = await Subscription.updateOne({ _id: sub._id, status: 'Active', periodEnd: sub.periodEnd }, { $set: { status: 'Past Due', graceEndsAt: dayjs(sub.periodEnd).add(s.graceDays, 'day').toDate() }, $push: { history: { event: 'Payment overdue, grace period started' } } }); result.pastDue += r.modifiedCount;
  }
  const e = await Subscription.updateMany({ status: 'Past Due', graceEndsAt: { $lte: now } }, { $set: { status: 'Expired' }, $push: { history: { event: 'Grace period ended' } } }); result.ended += e.modifiedCount;
  return result;
}
export { AppError };

import dns from 'node:dns/promises';
import { Router } from 'express';
import { config } from '../config.js';
import { runAsSystem, runAsTenant } from '../context.js';
import { platformAudit } from '../lib/audit.js';
import { randomToken, temporaryPassword } from '../lib/crypto.js';
import { dayjs, TZ } from '../lib/dates.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { FEATURES, entitlements } from '../lib/features.js';
import { body, created, csv, escapeRegex, ok, paginate, str } from '../lib/http.js';
import { platformInvoicePdf } from '../lib/pdf.js';
import { date, email, id, need, opt, optDate, optEmail, optPhone, paise, percent, phone, text, z } from '../lib/schema.js';
import { THEMES, themeKeys } from '../lib/themes.js';
import { revokeUser } from '../lib/tokens.js';
import { tx } from '../lib/tx.js';
import { pcan, platformAuth } from '../middleware/index.js';
import { Appointment, ClinicUser, Doctor, Notification, Patient, Role, WebsiteSettings } from '../models/clinic.js';
import { Coupon, Domain, FeatureModule, PlatformAuditLog, PlatformInvoice, PlatformPayment, PlatformSettings, PlatformUser, Subscription, SubscriptionPlan, SupportTicket, Tenant } from '../models/platform.js';
import { cancelSub, choosePlan, settings, settlePlatform } from '../services/subscriptions.js';
import { createClinic, hashPassword } from '../services/provision.js';

export const superadmin = Router();
superadmin.use(platformAuth);
const key = z.enum(FEATURES.map((f) => f.key));
const oid = (v) => { if (!id.safeParse(v).success) throw notFound(); return v; };
superadmin.param('id', (_req, _res, next, v) => { oid(v); next(); });
const monthly = (s) => (s.cycle === 'annual' ? s.price / 12 : s.price);
const PAYING = ['Active', 'Past Due'];

async function money() {
  const subs = await Subscription.find().populate('planId', 'name code').lean();
  const live = subs.filter((s) => PAYING.includes(s.status)); const mrr = Math.round(live.reduce((n, s) => n + monthly(s), 0));
  return { subs, live, mrr, arr: mrr * 12 };
}
const months = (n) => Array.from({ length: n }, (_x, i) => dayjs().tz(TZ).startOf('month').subtract(n - 1 - i, 'month'));

superadmin.get('/dashboard', pcan('clinics.read'), async (_req, res) => {
  const [{ subs, mrr, arr }, total, suspended, pending, tickets, recent, paid] = await Promise.all([
    money(), Tenant.countDocuments(), Tenant.countDocuments({ status: 'Suspended' }), PlatformInvoice.aggregate([{ $match: { status: { $in: ['Pending', 'Failed'] } } }, { $group: { _id: null, n: { $sum: 1 }, total: { $sum: '$total' } } }]),
    SupportTicket.countDocuments({ status: { $in: ['Open', 'In Progress'] } }), Tenant.find().sort('-createdAt').limit(6).select('name slug clinicType status createdAt').lean(),
    PlatformPayment.aggregate([{ $match: { status: 'Success', paidAt: { $gte: months(6)[0].toDate() } } }, { $group: { _id: { $dateToString: { date: '$paidAt', format: '%Y-%m', timezone: TZ } }, total: { $sum: '$amount' } } }]),
  ]);
  const n = (s) => subs.filter((x) => x.status === s).length;
  ok(res, { cards: { totalClinics: total, activeClinics: subs.filter((s) => PAYING.includes(s.status)).length, trialClinics: n('Trial'), suspendedClinics: suspended, mrr, arr, pendingPayments: pending[0]?.n || 0, pendingAmount: pending[0]?.total || 0, expiredSubscriptions: n('Expired'), openTickets: tickets },
    revenue: months(6).map((m) => ({ month: m.format('MMM YY'), total: paid.find((p) => p._id === m.format('YYYY-MM'))?.total || 0 })),
    recent: recent.map((t) => ({ ...t, subscription: subs.find((s) => String(s.tenantId) === String(t._id))?.status })),
    expiring: subs.filter((s) => ['Trial', 'Active'].includes(s.status) && dayjs(s.trialEndsAt || s.periodEnd).diff(dayjs(), 'day') <= 7).length });
});

/* Clinics */
superadmin.get('/clinics', pcan('clinics.read'), async (req, res) => {
  const f = {}; const q = str(req.query.q); const sub = str(req.query.subscription);
  if (q) { const r = new RegExp(escapeRegex(q), 'i'); f.$or = [{ name: r }, { slug: r }, { 'owner.name': r }, { 'owner.email': r }, { phone: r }]; }
  if (str(req.query.status)) f.status = str(req.query.status); if (str(req.query.type)) f.clinicType = str(req.query.type);
  if (sub) f._id = { $in: await Subscription.find({ status: sub }).distinct('tenantId') };
  const r = await paginate(Tenant, f, req, { sortable: ['name', 'createdAt'] });
  const subs = await Subscription.find({ tenantId: { $in: r.items.map((t) => t._id) } }).populate('planId', 'name').lean();
  ok(res, r.items.map((t) => { const s = subs.find((x) => String(x.tenantId) === String(t._id)); return { ...t, plan: s?.planId?.name, subscription: s?.status, endsAt: s?.trialEndsAt || s?.periodEnd }; }), r.meta);
});
const address = z.object({ line1: opt(), line2: opt(), city: opt(80), state: opt(80), pincode: opt(10) }).optional();
const clinicShape = { name: need(120), clinicType: z.enum(['Hair', 'Dermatology', 'Skin', 'Aesthetic', 'Cosmetology', 'Hair and Skin']), phone, email, address, gstin: opt(20) };
const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, 'Use 3 to 40 small letters, numbers or hyphens');
superadmin.get('/clinics/check-slug/:slug', pcan('clinics.write'), async (req, res) => { const s = slug.safeParse(req.params.slug); ok(res, { valid: s.success, free: s.success && !(await Tenant.exists({ slug: s.data })) }); });
superadmin.post('/clinics', pcan('clinics.write'), body(z.object({ ...clinicShape, slug, owner: z.object({ name: need(100), phone, email }), planId: id, cycle: z.enum(['monthly', 'annual']).optional(), trialDays: z.number().int().min(0).max(90).optional(), customPrice: paise.optional(), siteTheme: z.enum(themeKeys).optional() })), async (req, res) => {
  const r = await createClinic(req.body);
  await platformAudit(req, 'clinic.create', { tenantId: r.tenant._id, entity: 'Tenant', id: r.tenant._id, detail: { name: r.tenant.name, slug: r.tenant.slug } });
  created(res, { clinic: r.tenant, host: r.host, login: { email: req.body.owner.email, temporaryPassword: r.password } });
});
superadmin.get('/clinics/:id', pcan('clinics.read'), async (req, res) => {
  const t = await Tenant.findById(req.params.id).lean(); if (!t) throw notFound('Clinic not found');
  const [sub, domains, invoices, inside] = await Promise.all([Subscription.findOne({ tenantId: t._id }).populate('planId nextPlanId').lean(), Domain.find({ tenantId: t._id }).lean(), PlatformInvoice.find({ tenantId: t._id }).sort('-createdAt').limit(20).lean(),
    // Counts and login emails. The platform owner never sees patient details or passwords.
    runAsTenant(t._id, async () => {
      const [patients, appointments, doctors, staff, last, users] = await Promise.all([
        Patient.countDocuments(), Appointment.countDocuments(), Doctor.countDocuments({ active: true }), ClinicUser.countDocuments({ active: true }),
        ClinicUser.findOne({ lastLoginAt: { $ne: null } }).sort('-lastLoginAt').lean(),
        ClinicUser.find().populate('roleId', 'name key').sort('createdAt').select('name email roleId active lastLoginAt mustChangePassword').lean(),
      ]);
      return {
        usage: { patients, appointments, doctors, staff, lastLogin: last?.lastLoginAt },
        logins: users.map((u) => ({ _id: u._id, name: u.name, email: u.email, role: u.roleId?.name, roleKey: u.roleId?.key, active: u.active, lastLoginAt: u.lastLoginAt, mustChangePassword: u.mustChangePassword })),
      };
    })]);
  ok(res, { clinic: t, subscription: sub, features: entitlements(t, sub?.planId), domains, invoices, usage: inside.usage, logins: inside.logins });
});
superadmin.patch('/clinics/:id', pcan('clinics.write'), body(z.object({ ...clinicShape, owner: z.object({ name: need(100), phone, email }) }).partial()), async (req, res) => {
  const t = await Tenant.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after', runValidators: true }).lean(); if (!t) throw notFound('Clinic not found');
  await platformAudit(req, 'clinic.update', { tenantId: t._id, detail: Object.keys(req.body) }); ok(res, t);
});
superadmin.post('/clinics/:id/status', pcan('clinics.write'), body(z.object({ status: z.enum(['Active', 'Suspended']), reason: opt(300) })), async (req, res) => {
  const t = await Tenant.findByIdAndUpdate(req.params.id, { status: req.body.status, suspendedReason: req.body.status === 'Suspended' ? req.body.reason : '' }, { returnDocument: 'after' }).lean(); if (!t) throw notFound('Clinic not found');
  await platformAudit(req, `clinic.${req.body.status === 'Active' ? 'activate' : 'suspend'}`, { tenantId: t._id, detail: { reason: req.body.reason } }); ok(res, t);
});
superadmin.put('/clinics/:id/features', pcan('features'), body(z.object({ added: z.array(key), removed: z.array(key) })), async (req, res) => {
  const t = await Tenant.findByIdAndUpdate(req.params.id, { featuresAdded: req.body.added, featuresRemoved: req.body.removed }, { returnDocument: 'after' }).lean(); if (!t) throw notFound('Clinic not found');
  await platformAudit(req, 'clinic.features', { tenantId: t._id, detail: req.body }); ok(res, t);
});
/* Website designs: the platform decides which are offered and which one each clinic has. */
superadmin.get('/themes', pcan('clinics.read'), async (_req, res) => {
  const [s, clinics] = await Promise.all([settings(), Tenant.find().sort('name').select('name slug status siteTheme').lean()]);
  ok(res, THEMES.map((t) => ({ ...t, offered: !(s.themesOff || []).includes(t.key), clinics: clinics.filter((c) => (c.siteTheme || 'classic') === t.key).map(({ _id, name, slug: address, status }) => ({ _id, name, slug: address, status })) })));
});
superadmin.patch('/themes/:key', pcan('settings'), body(z.object({ offered: z.boolean() })), async (req, res) => {
  const k = String(req.params.key); if (!themeKeys.includes(k)) throw notFound('Theme not found'); if (k === 'classic' && !req.body.offered) throw conflict('Classic is the standard theme and stays on');
  await settings(); await PlatformSettings.updateOne({ _id: 'main' }, req.body.offered ? { $pull: { themesOff: k } } : { $addToSet: { themesOff: k } }); await platformAudit(req, 'theme.toggle', { detail: { theme: k, offered: req.body.offered } }); ok(res, { done: true });
});
superadmin.put('/clinics/:id/theme', pcan('clinics.write'), body(z.object({ theme: z.enum(themeKeys), useColours: z.boolean().optional(), designPicker: z.boolean().optional() })), async (req, res) => {
  const { theme, useColours, designPicker } = req.body; const cur = await Tenant.findById(req.params.id).lean(); if (!cur) throw notFound('Clinic not found');
  if (cur.siteTheme !== theme && ((await settings()).themesOff || []).includes(theme)) throw conflict('This theme is switched off');
  await Tenant.updateOne({ _id: cur._id }, { siteTheme: theme, ...(designPicker !== undefined && { designPicker }) }); const t = THEMES.find((x) => x.key === theme);
  if (useColours) await runAsTenant(cur._id, () => WebsiteSettings.updateOne({}, { $set: { primaryColor: t.primary, secondaryColor: t.secondary } }));
  await platformAudit(req, 'clinic.theme', { tenantId: cur._id, detail: { from: cur.siteTheme || 'classic', to: theme, designPicker } }); ok(res, { theme });
});
superadmin.post('/clinics/:id/reset-owner', pcan('clinics.write'), async (req, res) => {
  const t = await Tenant.findById(req.params.id).lean(); if (!t) throw notFound('Clinic not found');
  const password = temporaryPassword(); const passwordHash = await hashPassword(password);
  const owner = await runAsTenant(t._id, async () => { const role = await Role.findOne({ key: 'owner' }); return ClinicUser.findOneAndUpdate({ roleId: role._id }, { $set: { passwordHash, mustChangePassword: true, active: true, failedLogins: 0 }, $unset: { lockedUntil: 1 } }, { sort: 'createdAt' }).lean(); });
  if (!owner) throw notFound('Owner account not found');
  await revokeUser(owner._id); await platformAudit(req, 'clinic.reset_owner_password', { tenantId: t._id }); ok(res, { email: owner.email, temporaryPassword: password });
});

/* Plans, coupons, features */
superadmin.get('/plans', pcan('plans.read'), async (_req, res) => ok(res, await SubscriptionPlan.find().sort('order').lean()));
const planShape = { name: need(60), description: opt(300), monthlyPrice: paise, annualPrice: paise, trialDays: z.number().int().min(0).max(90), features: z.array(key), isCustom: z.boolean().optional(), highlight: z.boolean().optional(), active: z.boolean().optional(), order: z.number().int().optional() };
superadmin.post('/plans', pcan('plans.write'), body(z.object({ ...planShape, code: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,30}$/) })), async (req, res) => { const p = await SubscriptionPlan.create(req.body); await platformAudit(req, 'plan.create', { entity: 'SubscriptionPlan', id: p._id, detail: { name: p.name } }); created(res, p); });
superadmin.patch('/plans/:id', pcan('plans.write'), body(z.object(planShape).partial()), async (req, res) => { const p = await SubscriptionPlan.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }).lean(); if (!p) throw notFound(); await platformAudit(req, 'plan.update', { entity: 'SubscriptionPlan', id: p._id, detail: req.body }); ok(res, p); });
superadmin.get('/coupons', pcan('subscriptions'), async (_req, res) => ok(res, await Coupon.find().sort('-createdAt').lean()));
const couponShape = { percentOff: percent, amountOff: paise, plans: z.array(text(30)), cycle: z.enum(['any', 'monthly', 'annual']), maxUses: z.number().int().min(1).nullable().optional(), validTill: optDate, active: z.boolean().optional() };
superadmin.post('/coupons', pcan('subscriptions'), body(z.object({ ...couponShape, code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, 'Use 3 to 20 letters or numbers') }).refine((c) => c.percentOff || c.amountOff, 'Enter a percent or an amount')), async (req, res) => { const c = await Coupon.create(req.body); await platformAudit(req, 'coupon.create', { detail: { code: c.code } }); created(res, c); });
superadmin.patch('/coupons/:id', pcan('subscriptions'), body(z.object(couponShape).partial()), async (req, res) => { const c = await Coupon.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }).lean(); if (!c) throw notFound(); await platformAudit(req, 'coupon.update', { detail: { code: c.code } }); ok(res, c); });
superadmin.get('/features', pcan('features'), async (_req, res) => ok(res, { modules: await FeatureModule.find().lean(), plans: await SubscriptionPlan.find().sort('order').select('name code features').lean() }));
superadmin.patch('/features/:key', pcan('features'), body(z.object({ enabled: z.boolean() })), async (req, res) => { const m = await FeatureModule.findOneAndUpdate({ key: String(req.params.key) }, req.body, { returnDocument: 'after' }).lean(); if (!m) throw notFound(); await platformAudit(req, 'feature.toggle', { detail: { key: m.key, enabled: m.enabled } }); ok(res, m); });

/* Subscriptions and money */
const tenantIds = async (q) => Tenant.find({ name: new RegExp(escapeRegex(q), 'i') }).distinct('_id');
superadmin.get('/subscriptions', pcan('subscriptions'), async (req, res) => {
  const f = {}; if (str(req.query.status)) f.status = str(req.query.status); if (str(req.query.planId)) f.planId = oid(str(req.query.planId)); if (str(req.query.q)) f.tenantId = { $in: await tenantIds(str(req.query.q)) };
  const r = await paginate(Subscription, f, req, { populate: [{ path: 'tenantId', select: 'name slug' }, { path: 'planId', select: 'name' }, { path: 'nextPlanId', select: 'name' }] }); ok(res, r.items, r.meta);
});
superadmin.post('/subscriptions/:id/action', pcan('subscriptions'), body(z.discriminatedUnion('action', [
  z.object({ action: z.literal('extend_trial'), days: z.number().int().min(1).max(90) }), z.object({ action: z.literal('extend_grace'), days: z.number().int().min(1).max(60) }),
  z.object({ action: z.literal('change_plan'), planId: id, cycle: z.enum(['monthly', 'annual']) }), z.object({ action: z.literal('set_price'), price: paise }), z.object({ action: z.literal('cancel'), reason: need(300) }), z.object({ action: z.literal('undo_cancel') }),
])), async (req, res) => {
  const sub = await Subscription.findById(req.params.id); if (!sub) throw notFound(); const b = req.body; let out = sub;
  if (b.action === 'extend_trial') {
    if (sub.periodEnd) throw conflict('This clinic has already paid, so it is not on a trial'); if (!['Trial', 'Expired'].includes(sub.status)) throw conflict('Only a trial can be extended');
    const from = sub.trialEndsAt > new Date() ? sub.trialEndsAt : new Date(); sub.set({ status: 'Trial', trialEndsAt: dayjs(from).add(b.days, 'day').toDate() }); sub.history.push({ event: 'Trial extended', note: `${b.days} days` }); await sub.save();
  } else if (b.action === 'extend_grace') {
    if (!['Past Due', 'Expired'].includes(sub.status) || !sub.periodEnd) throw conflict('This clinic is not overdue');
    sub.set({ status: 'Past Due', graceEndsAt: dayjs(Math.max(Date.now(), sub.graceEndsAt?.getTime() || 0)).add(b.days, 'day').toDate() }); sub.history.push({ event: 'Grace period extended', note: `${b.days} days` }); await sub.save();
  } else if (b.action === 'set_price') { sub.price = b.price; sub.history.push({ event: 'Price changed', note: `${b.price / 100}` }); await sub.save(); }
  else if (b.action === 'change_plan') out = await choosePlan(sub.tenantId, b, { allowCustom: true });
  else out = await cancelSub(sub.tenantId, b.reason, b.action === 'undo_cancel');
  await platformAudit(req, `subscription.${b.action}`, { tenantId: sub.tenantId, detail: b }); ok(res, out);
});
const invoiceFilter = async (req) => { const f = {}; if (str(req.query.status)) f.status = str(req.query.status); if (str(req.query.q)) { const q = str(req.query.q); f.$or = [{ number: new RegExp(escapeRegex(q), 'i') }, { tenantId: { $in: await tenantIds(q) } }]; } return f; };
superadmin.get('/invoices', pcan('billing'), async (req, res) => { const r = await paginate(PlatformInvoice, await invoiceFilter(req), req, { populate: [{ path: 'tenantId', select: 'name slug' }, { path: 'planId', select: 'name' }] }); ok(res, r.items, r.meta); });
superadmin.post('/invoices', pcan('billing'), body(z.object({ tenantId: id, amount: paise.min(100), cycle: z.enum(['monthly', 'annual']) })), async (req, res) => {
  // Custom (Enterprise) price for a clinic: it becomes active when this invoice is paid.
  const inv = await tx(async (session) => {
    const sub = await Subscription.findOne({ tenantId: req.body.tenantId }).session(session); if (!sub) throw notFound('Clinic not found');
    if (sub.status === 'Active') throw conflict('This clinic already has an active plan'); const { gstPercent } = await settings();
    await PlatformInvoice.updateMany({ tenantId: sub.tenantId, status: { $in: ['Pending', 'Failed'] } }, { status: 'Void' }).session(session);
    const { nextNumber } = await import('../models/platform.js'); const tax = Math.round((req.body.amount * gstPercent) / 100);
    return (await PlatformInvoice.create([{ tenantId: sub.tenantId, number: await nextNumber('platform:invoice', 'COS', session), type: 'New', planId: sub.planId, cycle: req.body.cycle, amount: req.body.amount, taxPercent: gstPercent, tax, total: req.body.amount + tax, dueAt: new Date() }], { session }))[0];
  });
  await platformAudit(req, 'invoice.create', { tenantId: inv.tenantId, detail: { number: inv.number, total: inv.total } }); created(res, inv);
});
superadmin.post('/invoices/:id/mark-paid', pcan('billing'), body(z.object({ method: z.enum(['Bank Transfer', 'UPI', 'Cash', 'Cheque']), reference: need(100) })), async (req, res) => { const inv = await settlePlatform(req.params.id, { ...req.body, recordedBy: req.user.name }); await platformAudit(req, 'invoice.mark_paid', { tenantId: inv.tenantId, detail: { number: inv.number, ...req.body } }); ok(res, inv); });
superadmin.post('/invoices/:id/void', pcan('billing'), async (req, res) => { const inv = await PlatformInvoice.findOneAndUpdate({ _id: req.params.id, status: { $in: ['Pending', 'Failed'] } }, { status: 'Void' }, { returnDocument: 'after' }); if (!inv) throw conflict('Only an unpaid invoice can be cancelled'); await platformAudit(req, 'invoice.void', { tenantId: inv.tenantId, detail: { number: inv.number } }); ok(res, inv); });
superadmin.get('/invoices/:id/pdf', pcan('billing'), async (req, res) => { const invoice = await PlatformInvoice.findById(req.params.id).populate('tenantId planId').lean(); if (!invoice) throw notFound(); platformInvoicePdf(res, { settings: await settings(), invoice, tenant: invoice.tenantId, plan: invoice.planId }); });
superadmin.get('/payments', pcan('billing'), async (req, res) => {
  const f = {}; if (str(req.query.status)) f.status = str(req.query.status); if (str(req.query.method)) f.method = str(req.query.method); if (str(req.query.q)) f.tenantId = { $in: await tenantIds(str(req.query.q)) };
  const populate = [{ path: 'tenantId', select: 'name slug' }, { path: 'invoiceId', select: 'number' }];
  if (req.query.format === 'csv') { const rows = await PlatformPayment.find(f).sort('-paidAt').limit(10000).populate(populate).lean(); return csv(res, 'platform-payments.csv', [{ key: 'date', title: 'Date' }, { key: 'clinic', title: 'Clinic' }, { key: 'invoice', title: 'Invoice' }, { key: 'amount', title: 'Amount' }, { key: 'method', title: 'Method' }, { key: 'status', title: 'Status' }, { key: 'reference', title: 'Reference' }], rows.map((p) => ({ date: dayjs(p.paidAt).tz(TZ).format('YYYY-MM-DD HH:mm'), clinic: p.tenantId?.name, invoice: p.invoiceId?.number, amount: p.amount / 100, method: p.method, status: p.status, reference: p.reference }))); }
  const r = await paginate(PlatformPayment, f, req, { sort: '-paidAt', populate }); ok(res, r.items, r.meta);
});
superadmin.get('/analytics', pcan('billing'), async (_req, res) => {
  const { subs, live, mrr, arr } = await money(); const ms = months(12); const from = ms[0].toDate();
  const [paid, failed, clinics] = await Promise.all([PlatformPayment.aggregate([{ $match: { paidAt: { $gte: from } } }, { $group: { _id: { m: { $dateToString: { date: '$paidAt', format: '%Y-%m', timezone: TZ } }, s: '$status' }, total: { $sum: '$amount' }, n: { $sum: 1 } } }]), PlatformPayment.find({ status: 'Failed' }).sort('-paidAt').limit(10).populate('tenantId', 'name').lean(), Tenant.find().select('name slug').lean()]);
  const ended = (m) => subs.filter((s) => s.history.some((h) => ['Cancelled at period end', 'Grace period ended'].includes(h.event) && dayjs(h.at).tz(TZ).isSame(m, 'month'))).length;
  const usage = await runAsSystem(async () => { const g = (M, match = {}) => M.aggregate([{ $match: match }, { $group: { _id: '$tenantId', n: { $sum: 1 } } }]); const since = dayjs().subtract(30, 'day').toDate(); const [p, a, u] = [await g(Patient), await g(Appointment, { createdAt: { $gte: since } }), await g(ClinicUser, { active: true })]; const n = (l, t) => l.find((x) => String(x._id) === String(t))?.n || 0; return clinics.map((c) => ({ _id: c._id, name: c.name, patients: n(p, c._id), appointments30: n(a, c._id), users: n(u, c._id) })).sort((x, y) => y.appointments30 - x.appointments30).slice(0, 20); });
  const plans = {}; for (const s of live) { const k = s.planId?.name || 'Other'; plans[k] ||= { plan: k, clinics: 0, mrr: 0 }; plans[k].clinics += 1; plans[k].mrr += Math.round(monthly(s)); }
  const churned = ended(ms.at(-1));
  ok(res, { mrr, arr, totalClinics: clinics.length, activeSubscriptions: live.length, churned, churnRate: live.length + churned ? Math.round((churned / (live.length + churned)) * 1000) / 10 : 0, plans: Object.values(plans), failed, usage,
    months: ms.map((m) => { const v = (s, k) => paid.find((p) => p._id.m === m.format('YYYY-MM') && p._id.s === s)?.[k] || 0; return { month: m.format('MMM YY'), revenue: v('Success', 'total'), failed: v('Failed', 'n'), churned: ended(m) }; }) });
});

/* Domains */
superadmin.get('/domains', pcan('domains'), async (req, res) => { const f = {}; if (str(req.query.q)) f.host = new RegExp(escapeRegex(str(req.query.q)), 'i'); if (str(req.query.type)) f.type = str(req.query.type); const r = await paginate(Domain, f, req, { populate: [{ path: 'tenantId', select: 'name slug' }] }); ok(res, r.items, r.meta); });
export const customHost = z.string().trim().toLowerCase().max(200).regex(/^(?=.{4,200}$)([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/, 'Enter a domain like www.myclinic.com').refine((h) => h !== config.rootDomain && !h.endsWith(`.${config.rootDomain}`), 'This address belongs to ClinicOS');
export const addDomain = (tenantId, host) => Domain.create({ host, tenantId, type: 'custom', verified: false, verifyToken: `clinicos-verify=${randomToken(18)}` });
/** Ownership is proved with a DNS record that only the domain's owner can add. */
export async function verifyDomain(d) {
  const records = await dns.resolveTxt(`_clinicos.${d.host}`).catch(() => []);
  if (!records.some((r) => r.join('') === d.verifyToken)) throw badRequest(`TXT record not found yet for _clinicos.${d.host}. DNS changes can take a few hours.`);
  d.set({ verified: true, verifiedAt: new Date() }); await d.save(); return d;
}
superadmin.post('/domains', pcan('domains'), body(z.object({ tenantId: id, host: customHost })), async (req, res) => { if (!(await Tenant.exists({ _id: req.body.tenantId }))) throw notFound('Clinic not found'); const d = await addDomain(req.body.tenantId, req.body.host); await platformAudit(req, 'domain.add', { tenantId: d.tenantId, detail: { host: d.host } }); created(res, d); });
superadmin.post('/domains/:id/verify', pcan('domains'), async (req, res) => { const d = await Domain.findById(req.params.id); if (!d) throw notFound(); await verifyDomain(d); await platformAudit(req, 'domain.verify', { tenantId: d.tenantId, detail: { host: d.host } }); ok(res, d); });
superadmin.patch('/domains/:id', pcan('domains'), body(z.object({ active: z.boolean() })), async (req, res) => { const d = await Domain.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' }); if (!d) throw notFound(); await platformAudit(req, 'domain.toggle', { tenantId: d.tenantId, detail: { host: d.host, active: d.active } }); ok(res, d); });
superadmin.delete('/domains/:id', pcan('domains'), async (req, res) => { const d = await Domain.findOneAndDelete({ _id: req.params.id, type: 'custom' }); if (!d) throw conflict('Only a custom domain can be removed'); await platformAudit(req, 'domain.remove', { tenantId: d.tenantId, detail: { host: d.host } }); ok(res, { done: true }); });

/* Platform team */
superadmin.get('/users', pcan('users'), async (_req, res) => ok(res, await PlatformUser.find().sort('name').lean()));
superadmin.post('/users', pcan('users'), body(z.object({ name: need(100), email, role: z.enum(['super_admin', 'support', 'billing']) })), async (req, res) => { const password = temporaryPassword(); const u = await PlatformUser.create({ ...req.body, passwordHash: await hashPassword(password), mustChangePassword: true }); await platformAudit(req, 'user.create', { entity: 'PlatformUser', id: u._id, detail: { email: u.email, role: u.role } }); created(res, { email: u.email, temporaryPassword: password }); });
superadmin.patch('/users/:id', pcan('users'), body(z.object({ name: need(100), role: z.enum(['super_admin', 'support', 'billing']), active: z.boolean() }).partial()), async (req, res) => {
  const u = await PlatformUser.findById(req.params.id); if (!u) throw notFound(); const loses = u.role === 'super_admin' && (req.body.active === false || (req.body.role && req.body.role !== 'super_admin'));
  if (loses && (await PlatformUser.countDocuments({ role: 'super_admin', active: true })) < 2) throw conflict('Keep at least one active Super Admin');
  u.set(req.body); await u.save(); if (req.body.active === false) await revokeUser(u._id); await platformAudit(req, 'user.update', { entity: 'PlatformUser', id: u._id, detail: req.body }); ok(res, u);
});

/* Support, messages, logs, settings */
superadmin.get('/tickets', pcan('tickets'), async (req, res) => { const f = {}; if (str(req.query.status)) f.status = str(req.query.status); if (str(req.query.priority)) f.priority = str(req.query.priority); if (str(req.query.q)) f.subject = new RegExp(escapeRegex(str(req.query.q)), 'i'); const r = await paginate(SupportTicket, f, req, { sort: '-updatedAt', populate: [{ path: 'tenantId', select: 'name slug' }, { path: 'assignedTo', select: 'name' }] }); ok(res, r.items, r.meta); });
superadmin.patch('/tickets/:id', pcan('tickets'), body(z.object({ status: z.enum(['Open', 'In Progress', 'Waiting for Clinic', 'Resolved', 'Closed']), priority: z.enum(['Low', 'Normal', 'High', 'Urgent']), reply: need(4000), assignedTo: id }).partial()), async (req, res) => {
  const t = await SupportTicket.findById(req.params.id); if (!t) throw notFound(); const { reply, ...rest } = req.body; if (rest.assignedTo && !(await PlatformUser.exists({ _id: rest.assignedTo, active: true }))) throw notFound('User not found');
  t.set(rest); if (reply) { t.messages.push({ from: 'platform', name: req.user.name, text: reply }); if (!rest.status && t.status === 'Open') t.status = 'Waiting for Clinic'; } await t.save(); await platformAudit(req, 'ticket.update', { tenantId: t.tenantId, entity: 'SupportTicket', id: t._id, detail: rest }); ok(res, t);
});
superadmin.get('/notifications', pcan('notifications'), async (req, res) => runAsSystem(async () => { const f = { trigger: { $in: ['announcement', 'subscription_renewal', 'subscription_payment_failed'] } }; if (str(req.query.status)) f.status = str(req.query.status); const r = await paginate(Notification, f, req, { populate: [{ path: 'tenantId', select: 'name' }], select: 'tenantId channel trigger subject body status error createdAt sentAt' }); ok(res, r.items, r.meta); }));
superadmin.post('/notifications', pcan('notifications'), body(z.object({ subject: need(150), message: need(2000), byEmail: z.boolean(), audience: z.enum(['all', 'Trial', 'Active', 'Past Due', 'Expired']) })), async (req, res) => {
  const f = { status: 'Active' }; if (req.body.audience !== 'all') f._id = { $in: await Subscription.find({ status: req.body.audience }).distinct('tenantId') }; const list = await Tenant.find(f).lean();
  for (const t of list) await runAsTenant(t._id, () => Notification.create([{ channel: 'in_app', trigger: 'announcement', subject: req.body.subject, body: req.body.message, status: 'Unread' }, ...(req.body.byEmail ? [{ channel: 'email', trigger: 'announcement', subject: req.body.subject, body: req.body.message, to: t.owner?.email, ...(!t.owner?.email && { status: 'Skipped', error: 'No email address saved' }) }] : [])], { ordered: true }));
  await platformAudit(req, 'announcement.send', { detail: { subject: req.body.subject, clinics: list.length } }); created(res, { clinics: list.length });
});
superadmin.get('/audit', pcan('audit'), async (req, res) => { const f = {}; if (str(req.query.action)) f.action = new RegExp(`^${escapeRegex(str(req.query.action))}`); if (str(req.query.tenantId)) f.tenantId = oid(str(req.query.tenantId)); const r = await paginate(PlatformAuditLog, f, req, { populate: [{ path: 'tenantId', select: 'name' }] }); ok(res, r.items, r.meta); });
superadmin.get('/settings', pcan('settings'), async (_req, res) => ok(res, { ...(await settings()), status: { email: Boolean(config.smtp.host), razorpay: Boolean(config.razorpay.keyId && config.razorpay.keySecret), razorpayWebhook: Boolean(config.razorpay.webhookSecret), storage: config.storage.driver, rootDomain: config.rootDomain } }));
superadmin.put('/settings', pcan('settings'), body(z.object({ companyName: need(100), supportEmail: optEmail, supportPhone: optPhone, gstin: opt(20), address: opt(300), gstPercent: percent, graceDays: z.number().int().min(0).max(60), renewalNoticeDays: z.number().int().min(1).max(30), announcement: opt(300) })), async (req, res) => { const s = await PlatformSettings.findByIdAndUpdate('main', { $set: req.body }, { returnDocument: 'after', upsert: true }).lean(); await platformAudit(req, 'settings.update', { detail: req.body }); ok(res, s); });
export { date };

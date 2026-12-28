import { THEMES } from '../lib/themes.js';
import { Router } from 'express';
import { enterTenant, runAsTenant } from '../context.js';
import { audit } from '../lib/audit.js';
import { dayjs } from '../lib/dates.js';
import { AppError, badRequest, conflict, notFound } from '../lib/errors.js';
import { body, created, ok, paginate, str } from '../lib/http.js';
import { colour, id, link, need, opt, optEmail, optId, optPhone, phone, email, text, url, z } from '../lib/schema.js';
import { deleteFile, detectType, readFile, saveFile } from '../lib/storage.js';
import { cached } from '../lib/memo.js';
import { can, feature, loadSubscription, publicFormLimit, requireTenant, upload } from '../middleware/index.js';
import { Doctor, Enquiry, Invoice, Patient, PatientConsent, Review, Treatment, TreatmentPackage, WebsiteAsset, WebsitePage, WebsiteSettings } from '../models/clinic.js';
import { nextNumber } from '../models/platform.js';
import { book, freeSlots } from '../services/booking.js';
import { confirmOnline, readPayToken, startOnline } from '../services/billing.js';
import { slugify } from '../services/provision.js';
import { checkout } from './billing.js';
import { idParam } from './patients.js';

const asset = (i) => (i ? `/api/v1/public/assets/${i}` : null);
/* ---------- Website builder (clinic staff) ---------- */
export const websites = Router(); websites.param('id', idParam);
const edit = [can('website.write'), feature('website')];
const heading = text(200).optional(); const long = text(8000).optional();
/** Pages are built from these blocks. Only plain text is stored, never HTML, so a page cannot carry scripts. */
const section = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hero'), title: need(200), text: long, buttonText: heading, buttonLink: link.optional(), imageAssetId: optId }), z.object({ type: z.literal('text'), title: heading, body: long }),
  z.object({ type: z.literal('image_text'), title: heading, body: long, imageAssetId: optId, side: z.enum(['left', 'right']).optional() }), z.object({ type: z.literal('features'), title: heading, items: z.array(z.object({ title: need(120), text: text(600).optional() })).max(12) }),
  z.object({ type: z.literal('faq'), title: heading, items: z.array(z.object({ title: need(250), text: text(3000).optional() })).max(30) }), z.object({ type: z.literal('cta'), title: need(200), text: long, buttonText: heading, buttonLink: link.optional() }),
  z.object({ type: z.literal('treatments'), title: heading, kind: z.enum(['hair', 'skin']) }), ...['doctors', 'packages', 'testimonials', 'gallery'].map((t) => z.object({ type: z.literal(t), title: heading })),
]);
websites.get('/settings', can('website.write'), async (_req, res) => ok(res, await WebsiteSettings.findOne().lean()));
websites.put('/settings', ...edit, body(z.object({ published: z.boolean(), tagline: opt(200), logoAssetId: optId, bannerAssetId: optId, primaryColor: colour, secondaryColor: colour, phone: optPhone, whatsapp: optPhone, email: optEmail, address: opt(400), mapUrl: url, hours: opt(300), social: z.object({ facebook: url, instagram: url, youtube: url, linkedin: url }), seoTitle: opt(70), seoDescription: opt(170) }).partial()), async (req, res) => { const s = await WebsiteSettings.findOne(); s.set(req.body); await s.save(); await audit(req, 'website.settings', { entity: 'WebsiteSettings', summary: 'Website design changed' }); ok(res, s); });
websites.get('/pages', can('website.write'), async (req, res) => ok(res, await WebsitePage.find({ type: req.query.type === 'blog' ? 'blog' : 'page' }).sort(req.query.type === 'blog' ? '-createdAt' : 'order').select('-sections -draft').lean()));
websites.get('/pages/:id', can('website.write'), async (req, res) => { const p = await WebsitePage.findById(req.params.id).lean(); if (!p) throw notFound(); ok(res, p); });
const pageShape = { title: need(120), excerpt: opt(400), coverAssetId: optId, draft: z.array(section).max(40), seoTitle: opt(70), seoDescription: opt(170), inMenu: z.boolean() };
websites.post('/pages', ...edit, body(z.object({ title: need(120), type: z.enum(['page', 'blog']) })), async (req, res) => { const slug = slugify(req.body.title) || 'page'; if (req.body.type === 'page' && ['admin', 'api', 'pay', 'treatments', 'book'].includes(slug)) throw conflict('Choose another title'); const p = await WebsitePage.create({ ...req.body, slug, sections: [], draft: [{ type: 'text', title: '', body: '' }], hasDraft: true, order: 50, updatedBy: req.user.name }); created(res, p); });
websites.patch('/pages/:id', ...edit, body(z.object(pageShape).partial()), async (req, res) => { const p = await WebsitePage.findById(req.params.id); if (!p) throw notFound(); p.set(req.body); if (req.body.draft) p.hasDraft = true; p.updatedBy = req.user.name; await p.save(); ok(res, p); });
websites.post('/pages/:id/publish', ...edit, body(z.object({ published: z.boolean() })), async (req, res) => { const p = await WebsitePage.findById(req.params.id); if (!p) throw notFound(); if (!req.body.published && p.system) throw conflict('Built-in pages stay on. You can hide it from the menu.'); if (req.body.published && p.hasDraft) { p.sections = p.draft; p.draft = []; p.hasDraft = false; } p.published = req.body.published; if (p.published) p.publishedAt = new Date(); await p.save(); await audit(req, 'website.publish', { entity: 'WebsitePage', id: p._id, summary: `Page ${p.title} ${p.published ? 'published' : 'hidden'}` }); ok(res, p); });
websites.post('/pages/:id/discard', ...edit, async (req, res) => { const p = await WebsitePage.findByIdAndUpdate(req.params.id, { draft: [], hasDraft: false }, { returnDocument: 'after' }); if (!p) throw notFound(); ok(res, p); });
websites.delete('/pages/:id', ...edit, async (req, res) => { const p = await WebsitePage.findOneAndDelete({ _id: req.params.id, system: { $ne: true } }); if (!p) throw conflict('Built-in pages cannot be deleted'); await audit(req, 'website.delete', { entity: 'WebsitePage', id: p._id, summary: `Page ${p.title} deleted` }); ok(res, { done: true }); });
websites.get('/assets', can('website.write', 'doctors.write', 'treatments.write'), async (req, res) => { const f = {}; if (str(req.query.usage)) f.usage = str(req.query.usage); if (req.query.gallery === 'true') f.showInGallery = true; const r = await paginate(WebsiteAsset, f, req, { max: 200 }); ok(res, r.items.map((a) => ({ ...a, url: asset(a._id) })), r.meta); });
websites.post('/assets', can('website.write', 'doctors.write', 'treatments.write'), upload, body(z.object({ title: opt(150), usage: z.enum(['Logo', 'Banner', 'Gallery', 'Content', 'Doctor', 'Treatment']) })), async (req, res) => { const type = detectType(req.file.buffer); const storageKey = await saveFile(req.tenant._id, 'website', req.file.buffer, type); const a = await WebsiteAsset.create({ ...req.body, storageKey, mime: type.mime, size: req.file.size, showInGallery: req.body.usage === 'Gallery' }); const { storageKey: _k, ...o } = a.toObject(); created(res, { ...o, url: asset(a._id) }); });
websites.patch('/assets/:id', ...edit, body(z.object({ title: opt(150), showInGallery: z.boolean() }).partial()), async (req, res) => { const a = await WebsiteAsset.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }); if (!a) throw notFound(); ok(res, a); });
websites.delete('/assets/:id', ...edit, async (req, res) => { const a = await WebsiteAsset.findById(req.params.id).select('+storageKey'); if (!a) throw notFound(); await a.deleteOne(); await deleteFile(a.storageKey); ok(res, { done: true }); });
websites.get('/reviews', can('website.write'), async (req, res) => { const r = await paginate(Review, {}, req); ok(res, r.items, r.meta); });
const reviewShape = { name: need(80), rating: z.number().int().min(1).max(5), text: need(1500), treatment: opt(100), approved: z.boolean() };
websites.post('/reviews', ...edit, body(z.object(reviewShape)), async (req, res) => created(res, await Review.create(req.body)));
websites.patch('/reviews/:id', ...edit, body(z.object(reviewShape).partial()), async (req, res) => { const r = await Review.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }); if (!r) throw notFound(); ok(res, r); });
websites.delete('/reviews/:id', ...edit, async (req, res) => { if (!(await Review.findByIdAndDelete(req.params.id))) throw notFound(); ok(res, { done: true }); });
websites.get('/enquiries', can('enquiries.read'), async (req, res) => { const f = {}; if (str(req.query.status)) f.status = str(req.query.status); const r = await paginate(Enquiry, f, req); ok(res, r.items, r.meta); });
websites.patch('/enquiries/:id', can('enquiries.read'), body(z.object({ status: z.enum(['New', 'Contacted', 'Converted', 'Closed']), note: opt(1000) }).partial()), async (req, res) => { const e = await Enquiry.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' }); if (!e) throw notFound(); ok(res, e); });

/* ---------- Public site: clinic information only. No patient record is ever returned here. ---------- */
export const publicSite = Router(); publicSite.use(requireTenant); publicSite.param('id', idParam);
const live = async (req, _res, next) => { const s = await cached(`site:${req.tenant._id}`, 15000, () => runAsTenant(req.tenant._id, () => WebsiteSettings.findOne().select('published').lean())); if (s && !s.published) throw new AppError(404, 'This website is not published yet', 'SITE_OFF'); next(); };
publicSite.get('/site', async (req, res) => {
  const [s, menu, sub] = await Promise.all([WebsiteSettings.findOne().lean(), WebsitePage.find({ type: 'page', published: true }).sort('order').select('slug title inMenu').lean(), loadSubscription(req.tenant)]); const t = req.tenant;
  ok(res, { name: t.name, theme: t.siteTheme || 'classic', ...(t.designPicker && { designs: THEMES.map(({ key, name, primary, secondary }) => ({ key, name, primary, secondary })) }), clinicType: t.clinicType, timezone: t.timezone, published: s?.published !== false, tagline: s?.tagline, logo: asset(s?.logoAssetId), banner: asset(s?.bannerAssetId), primaryColor: s?.primaryColor, secondaryColor: s?.secondaryColor, phone: s?.phone, whatsapp: s?.whatsapp, email: s?.email, address: s?.address, mapUrl: s?.mapUrl, hours: s?.hours, social: s?.social || {}, seoTitle: s?.seoTitle, seoDescription: s?.seoDescription, menu, booking: { open: t.booking.onlineEnabled && sub.usable && sub.features.includes('appointments'), maxDaysAhead: t.booking.maxDaysAhead } });
});
publicSite.get('/assets/:id', async (req, res) => { const a = await WebsiteAsset.findById(req.params.id).select('+storageKey').lean(); if (!a) throw notFound(); res.setHeader('Content-Type', a.mime); res.setHeader('Cache-Control', 'public, max-age=86400'); res.setHeader('Content-Security-Policy', "default-src 'none'"); res.send(await readFile(a.storageKey)); });
const pub = (p) => ({ slug: p.slug, title: p.title, excerpt: p.excerpt, cover: asset(p.coverAssetId), publishedAt: p.publishedAt, sections: p.sections?.map((s) => ({ ...s, image: asset(s.imageAssetId) })), seoTitle: p.seoTitle, seoDescription: p.seoDescription });
const treatment = (t) => ({ _id: t._id, slug: t.slug, name: t.name, kind: t.kind, category: t.categoryId?.name, description: t.description, areas: t.areas || [], durationMinutes: t.durationMinutes, price: t.price || null, image: asset(t.imageAssetId) });
const doctor = (d) => ({ _id: d._id, name: d.name, specialization: d.specialization, qualification: d.qualification, experienceYears: d.experienceYears, bio: d.bio, photo: asset(d.photoAssetId), consultationFee: d.consultationFee || null });
publicSite.get('/pages/:slug', live, async (req, res) => { const p = await WebsitePage.findOne({ type: 'page', slug: String(req.params.slug), published: true }).lean(); if (!p) throw notFound('Page not found'); ok(res, pub(p)); });
publicSite.get('/blog', live, async (req, res) => { const r = await paginate(WebsitePage, { type: 'blog', published: true }, req, { sort: '-publishedAt', select: '-sections -draft' }); ok(res, r.items.map(pub), r.meta); });
publicSite.get('/blog/:slug', live, async (req, res) => { const p = await WebsitePage.findOne({ type: 'blog', slug: String(req.params.slug), published: true }).lean(); if (!p) throw notFound('Article not found'); ok(res, pub(p)); });
publicSite.get('/treatments', live, async (_req, res) => ok(res, (await Treatment.find({ active: true, showOnWebsite: true }).sort('name').populate('categoryId', 'name').lean()).map(treatment)));
publicSite.get('/treatments/:slug', live, async (req, res) => { const t = await Treatment.findOne({ slug: String(req.params.slug), active: true, showOnWebsite: true }).populate('categoryId', 'name').lean(); if (!t) throw notFound('Treatment not found'); ok(res, { ...treatment(t), content: t.content, aftercare: t.aftercare, sessions: t.defaultSessions, packages: (await TreatmentPackage.find({ treatmentId: t._id, active: true, showOnWebsite: true }).lean()).map((p) => ({ name: p.name, totalSessions: p.totalSessions, price: p.price, discount: p.discount, description: p.description })) }); });
publicSite.get('/doctors', live, async (_req, res) => ok(res, (await Doctor.find({ active: true, showOnWebsite: true }).sort('name').lean()).map(doctor)));
publicSite.get('/packages', live, async (_req, res) => ok(res, (await TreatmentPackage.find({ active: true, showOnWebsite: true }).populate('treatmentId', 'name slug kind').lean()).map((p) => ({ _id: p._id, name: p.name, description: p.description, totalSessions: p.totalSessions, price: p.price, discount: p.discount, validityDays: p.validityDays, treatment: p.treatmentId?.name, slug: p.treatmentId?.slug }))));
publicSite.get('/reviews', live, async (_req, res) => ok(res, await Review.find({ approved: true }).sort('-createdAt').limit(50).select('name rating text treatment').lean()));
publicSite.get('/gallery', live, async (_req, res) => ok(res, (await WebsiteAsset.find({ showInGallery: true }).sort('-createdAt').limit(100).lean()).map((a) => ({ _id: a._id, title: a.title, url: asset(a._id) }))));

const canBook = async (req) => { const s = await loadSubscription(req.tenant); if (!req.tenant.booking.onlineEnabled || !s.usable || !s.features.includes('appointments')) throw new AppError(403, 'Online booking is closed. Please call the clinic.', 'BOOKING_CLOSED'); };
const minutesFor = async (tid) => { if (!tid) return 30; const t = await Treatment.findOne({ _id: tid, active: true, showOnWebsite: true }).lean(); if (!t) throw notFound('Treatment not found'); return t.durationMinutes; };
publicSite.get('/slots', live, async (req, res) => {
  await canBook(req); const q = z.object({ doctorId: id, treatmentId: optId, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(req.query); if (!q.success) throw badRequest('Choose a doctor and date');
  if (!(await Doctor.exists({ _id: q.data.doctorId, active: true, showOnWebsite: true }))) throw notFound('Doctor not found'); if (dayjs(q.data.date).diff(dayjs(), 'day') > req.tenant.booking.maxDaysAhead) throw badRequest('This date is too far ahead');
  ok(res, await freeSlots(req.tenant, q.data.doctorId, q.data.date, await minutesFor(q.data.treatmentId), { minHours: req.tenant.booking.minHoursBefore }));
});
publicSite.post('/book', publicFormLimit, (req, _res, next) => enterTenant(req.tenant._id, next), live, body(z.object({ firstName: need(80), lastName: opt(80), phone, email: optEmail, doctorId: id, treatmentId: optId, start: z.coerce.date(), note: opt(500), consent: z.literal(true, 'Please accept the privacy policy') })), async (req, res) => {
  await canBook(req); const b = req.body; const minutes = await minutesFor(b.treatmentId);
  if (!(await Doctor.exists({ _id: b.doctorId, active: true, showOnWebsite: true }))) throw notFound('Doctor not found');
  if (dayjs(b.start).diff(dayjs(), 'minute') < req.tenant.booking.minHoursBefore * 60 || dayjs(b.start).diff(dayjs(), 'day') > req.tenant.booking.maxDaysAhead) throw badRequest('Please choose another time');
  const digits = b.phone.replace(/\D/g, '').slice(-10); const same = await Patient.find({ phone: new RegExp(`${digits.split('').join('\\D*')}$`), status: { $ne: 'Archived' } }).lean();
  let patient = same.find((p) => p.firstName.toLowerCase() === b.firstName.toLowerCase()); let isNew = false;
  if (!patient) { isNew = true; patient = await Patient.create({ firstName: b.firstName, lastName: b.lastName || '', phone: b.phone, email: b.email, source: 'Website', createdBy: 'Website', patientNo: await nextNumber(`${req.tenant._id}:patient`, 'PAT') }); }
  let a; try { a = await book(req.tenant, 'Website', { patientId: patient._id, doctorId: b.doctorId, treatmentId: b.treatmentId, start: b.start, minutes, note: b.note, source: 'Online', type: 'Consultation', status: req.tenant.booking.autoConfirm ? 'Confirmed' : 'Pending' }); } catch (e) { if (isNew) await Patient.deleteOne({ _id: patient._id }); throw e; }
  await PatientConsent.create({ patientId: patient._id, type: 'Data Processing', given: true, method: 'Online', recordedBy: 'Website' });
  await audit(req, 'appointment.online', { entity: 'Appointment', id: a._id, patientId: patient._id, summary: `Appointment ${a.appointmentNo} booked online` });
  created(res, { appointmentNo: a.appointmentNo, start: a.start, status: a.status });
});
publicSite.post('/enquiries', publicFormLimit, (req, _res, next) => enterTenant(req.tenant._id, next), live, body(z.object({ name: need(100), phone, email: z.union([z.literal(''), email]).optional(), message: need(2000), consent: z.literal(true, 'Please accept the privacy policy') })), async (req, res) => { const { consent: _c, ...d } = req.body; await Enquiry.create(d); created(res, { done: true }); });

/* Pay an invoice from a private link. Shows the amount only, never the treatment. */
const payRow = async (token) => { const i = await Invoice.findById(readPayToken(token)).lean(); if (!i) throw notFound('Payment link is not valid'); return i; };
publicSite.get('/pay/:token', async (req, res) => { const i = await payRow(req.params.token); ok(res, { clinic: req.tenant.name, invoiceNo: i.invoiceNo, total: i.total, paid: i.paid, balance: ['Unpaid', 'Partially Paid'].includes(i.status) ? i.total - i.paid : 0, status: i.status, online: Boolean(req.tenant.razorpay?.enabled) }); });
publicSite.post('/pay/:token/order', publicFormLimit, (req, _res, next) => enterTenant(req.tenant._id, next), async (req, res) => ok(res, await startOnline(req.tenant, (await payRow(req.params.token))._id)));
publicSite.post('/pay/:token/confirm', body(checkout), async (req, res) => { await payRow(req.params.token); const p = await confirmOnline(req.tenant, req.body); ok(res, { receiptNo: p.receiptNo, amount: p.amount }); });

import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { runAsTenant } from '../context.js';
import { dayjs } from '../lib/dates.js';
import { DEFAULT_PLANS, FEATURES } from '../lib/features.js';
import { THEMES } from '../lib/themes.js';
import { conflict, notFound } from '../lib/errors.js';
import { DEFAULT_ROLES } from '../lib/permissions.js';
import { temporaryPassword } from '../lib/crypto.js';
import { tx } from '../lib/tx.js';
import { ClinicUser, NotificationTemplate, Role, Treatment, TreatmentCategory, TreatmentPackage, WebsitePage, WebsiteSettings } from '../models/clinic.js';
import { Domain, FeatureModule, Subscription, SubscriptionPlan, Tenant } from '../models/platform.js';
import { priceOf, settings } from './subscriptions.js';
import { defaultTemplates } from './notify.js';

export const RESERVED = ['www', 'admin', 'api', 'app', 'mail', 'smtp', 'ftp', 'ns1', 'ns2', 'static', 'cdn', 'assets', 'support', 'help', 'status', 'blog', 'billing', 'dev', 'staging', 'test', 'clinicos', 'root', 'autodiscover'];
export const hashPassword = (p) => bcrypt.hash(p, config.env === 'test' ? 4 : 12); // cheap only in automated tests

/** Plans, feature list and settings a new installation needs. Never overwrites what the owner changed. */
export async function ensurePlatform() {
  for (const p of DEFAULT_PLANS) await SubscriptionPlan.updateOne({ code: p.code }, { $setOnInsert: p }, { upsert: true });
  for (const { key, name, description } of FEATURES) await FeatureModule.updateOne({ key }, { $set: { name, description }, $setOnInsert: { enabled: true } }, { upsert: true });
  await settings();
}

const T = (kind, category, name, durationMinutes, defaultSessions, description) => ({ kind, category, name, durationMinutes, defaultSessions, description });
const TREATMENTS = [
  T('hair', 'Hair Consultation', 'Hair Consultation', 30, 1, 'A doctor checks your hair and scalp and explains the options that suit you.'),
  T('hair', 'Hair Restoration', 'GFC Treatment', 45, 6, 'Growth factor concentrate prepared from your own blood and applied to the scalp by our clinical team.'),
  T('hair', 'Hair Restoration', 'PRP Treatment', 60, 4, 'Platelet-rich plasma prepared from your own blood and applied to the scalp by our clinical team.'),
  T('hair', 'Hair Restoration', 'Microneedling', 45, 4, 'A procedure using fine needles on the scalp, planned by your doctor.'),
  T('hair', 'Hair Restoration', 'Hair Restoration Programme', 45, 6, 'A combined plan made by your doctor after a full hair and scalp check.'),
  T('hair', 'Hair Transplant', 'Hair Transplant', 360, 1, 'Moving healthy hair follicles to thinning areas. Your doctor will confirm if it suits you.'),
  T('skin', 'Dermatology', 'Dermatology Consultation', 30, 1, 'A doctor checks your skin concern and plans the next steps with you.'),
  T('skin', 'Dermatology', 'Acne Treatment', 30, 4, 'A care plan for active acne, based on your skin type and its cause.'),
  T('skin', 'Dermatology', 'Pigmentation Treatment', 45, 4, 'A care plan for uneven skin tone and dark patches.'),
  T('skin', 'Dermatology', 'Scar Treatment', 45, 4, 'Procedures planned for acne scars and other marks.'),
  T('skin', 'Aesthetic', 'Chemical Peel', 45, 4, 'A peel chosen by your doctor for your skin type.'),
  T('skin', 'Aesthetic', 'Laser Treatment', 45, 3, 'Laser procedures carried out by trained staff after a patch check.'),
  T('skin', 'Aesthetic', 'Facial Treatment', 60, 5, 'Clinical facials for cleansing and hydration.'),
  T('skin', 'Aesthetic', 'Skin Rejuvenation', 60, 4, 'Procedures that aim for fresher, smoother-looking skin.'),
  T('skin', 'Aesthetic', 'Anti-Aging Treatment', 60, 3, 'Care for fine lines and skin firmness, planned with your doctor.'),
];
const PACKAGES = [['GFC Hair Treatment', 'GFC Treatment', 6], ['PRP Treatment', 'PRP Treatment', 4], ['Facial Package', 'Facial Treatment', 5], ['Laser Package', 'Laser Treatment', 3]];
export const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function defaultPages(name) {
  const page = (slug, title, order, sections = [], excerpt = '', inMenu = true) => ({ type: 'page', slug, title, order, sections, draft: [], excerpt, inMenu, system: true, published: true, publishedAt: new Date(), seoTitle: '', seoDescription: '' });
  return [
    page('home', 'Home', 0, [
      { type: 'hero', title: 'Hair and skin care, planned around you', text: `Meet the doctors at ${name}, understand your options, and start with a clear plan.`, buttonText: 'Book an appointment', buttonLink: '/book' },
      { type: 'treatments', title: 'Hair treatments', kind: 'hair' }, { type: 'treatments', title: 'Skin treatments', kind: 'skin' },
      { type: 'features', title: 'How we work', items: [{ title: 'Checked by a doctor', text: 'Every plan starts with a consultation and an examination.' }, { title: 'A plan you can follow', text: 'You see the number of sessions, the timing and the price before you begin.' }, { title: 'Follow-up included', text: 'We record your progress at each visit and adjust the plan when needed.' }] },
      { type: 'doctors', title: 'Our doctors' }, { type: 'testimonials', title: 'What patients say' },
      { type: 'cta', title: 'Talk to a doctor about your hair or skin', text: 'Choose a day and time that suits you.', buttonText: 'Book an appointment', buttonLink: '/book' },
    ]),
    page('about', 'About us', 1, [{ type: 'text', title: `About ${name}`, body: `${name} offers hair and skin treatments under the care of qualified doctors.\n\nAdd your clinic’s story, facilities and values here from the website builder.` }, { type: 'doctors', title: 'Our doctors' }]),
    page('doctors', 'Doctors', 2, [], 'Meet the doctors who will plan your care.'), page('hair-treatments', 'Hair treatments', 3, [], 'Treatments for hair and scalp.'), page('skin-treatments', 'Skin treatments', 4, [], 'Treatments for face and skin.'),
    page('packages', 'Packages', 5, [], 'Session packages with clear prices.'), page('gallery', 'Gallery', 6, [], 'Our clinic and our work.'), page('testimonials', 'Testimonials', 7, [], 'Words from our patients.', false), page('blog', 'Blog', 8, [], 'Hair and skin care, explained simply.'),
    page('contact', 'Contact', 9, [], 'Call, visit or send us a message.'), page('book', 'Book an appointment', 10, [], 'Choose a doctor, day and time.', false),
    page('privacy-policy', 'Privacy policy', 11, [{ type: 'text', title: 'Privacy policy', body: `${name} collects the details you give us (such as your name, phone number and appointment) to provide care, run our clinic and meet legal duties.\n\nYour medical records are private. Only authorised staff can open them. We do not sell your data.\n\nYou can ask us to see, correct or erase your personal data, or withdraw a consent you gave, by contacting the clinic. Some records must be kept for the period the law requires.\n\nPlease have this policy reviewed by your legal adviser before you publish it.` }], '', false),
    page('terms', 'Terms and conditions', 12, [{ type: 'text', title: 'Terms and conditions', body: 'Information on this website is general and does not replace a consultation with a doctor. Results differ from person to person.\n\nAppointments are confirmed by the clinic. Please tell us early if you need to cancel or change the time.\n\nPackage validity, payment and refund rules are explained before you pay.\n\nPlease have these terms reviewed by your legal adviser before you publish them.' }], '', false),
  ];
}

/** Create a clinic with everything it needs to start. All or nothing. */
export async function createClinic(d) {
  const host = `${d.slug}.${config.rootDomain}`;
  if (RESERVED.includes(d.slug)) throw conflict('This web address is reserved. Choose another.');
  if (await Tenant.exists({ slug: d.slug }) || await Domain.exists({ host })) throw conflict('This web address is already taken');
  const plan = await SubscriptionPlan.findById(d.planId); if (!plan) throw notFound('Plan not found');
  const theme = THEMES.find((t) => t.key === d.siteTheme) || THEMES[0];
  const password = temporaryPassword(); const passwordHash = await hashPassword(password);
  const trialDays = d.trialDays ?? plan.trialDays; const cycle = d.cycle || 'monthly';
  const tenant = await tx(async (session) => {
    const [t] = await Tenant.create([{ name: d.name, slug: d.slug, clinicType: d.clinicType, owner: d.owner, phone: d.phone, email: d.email, address: d.address, gstin: d.gstin, siteTheme: theme.key }], { session });
    await Domain.create([{ host, tenantId: t._id, type: 'subdomain', verified: true, verifiedAt: new Date() }], { session });
    await Subscription.create([{ tenantId: t._id, planId: plan._id, cycle, price: d.customPrice ?? priceOf(plan, cycle), ...(trialDays > 0 ? { status: 'Trial', trialEndsAt: dayjs().add(trialDays, 'day').toDate() } : { status: 'Expired' }), history: [{ event: trialDays > 0 ? 'Trial started' : 'Created, waiting for payment', note: plan.name }] }], { session });
    await runAsTenant(t._id, async () => {
      const roles = await Role.create(DEFAULT_ROLES.map((r) => ({ ...r, system: true })), { session, ordered: true });
      await ClinicUser.create([{ name: d.owner.name, email: d.owner.email, phone: d.owner.phone, passwordHash, roleId: roles[0]._id, mustChangePassword: true, designation: 'Owner' }], { session });
      await NotificationTemplate.create(defaultTemplates(), { session, ordered: true });
      await WebsiteSettings.create([{ phone: d.phone, email: d.email, address: [d.address?.line1, d.address?.line2, d.address?.city, d.address?.pincode].filter(Boolean).join(', '), tagline: 'Hair and skin care by doctors', primaryColor: theme.primary, secondaryColor: theme.secondary }], { session });
      await WebsitePage.create(defaultPages(d.name), { session, ordered: true });
      const cats = {}; for (const { kind, category } of TREATMENTS) cats[category] ||= (await TreatmentCategory.create([{ kind, name: category }], { session }))[0]._id;
      const made = await Treatment.create(TREATMENTS.map(({ category, ...x }) => ({ ...x, slug: slugify(x.name), categoryId: cats[category] })), { session, ordered: true });
      // Packages start switched off: the clinic sets its own price first.
      await TreatmentPackage.create(PACKAGES.map(([name, tr, totalSessions]) => ({ name, treatmentId: made.find((m) => m.name === tr)._id, totalSessions, price: 0, active: false })), { session, ordered: true });
    });
    return t;
  });
  return { tenant, host, password };
}

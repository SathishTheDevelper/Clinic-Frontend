/** Plan features. `enforced` ones are checked by the API, not only hidden in the menu. */
export const FEATURES = [
  { key: 'patients', name: 'Patient Management', description: 'Patient records, documents and timeline' },
  { key: 'appointments', name: 'Appointment Management', description: 'Calendar, online booking and check-in' },
  { key: 'billing', name: 'Billing and Payments', description: 'Invoices, payments, refunds and receipts' },
  { key: 'basic_reports', name: 'Basic Reports', description: 'Patient, appointment, revenue and collection reports' },
  { key: 'treatments', name: 'Hair and Skin Treatment', description: 'Assessments, treatment plans and sessions' },
  { key: 'packages', name: 'Treatment Packages', description: 'Multi-session packages with tracking' },
  { key: 'whatsapp', name: 'WhatsApp Notifications', description: 'Reminders by WhatsApp Business API' },
  { key: 'inventory', name: 'Inventory and Expenses', description: 'Stock, stock movements and expenses' },
  { key: 'website', name: 'Website Builder', description: 'Edit the clinic website, pages and blog' },
  { key: 'advanced_reports', name: 'Advanced Reports', description: 'Doctor, treatment, package, stock and expense reports' },
  { key: 'multiple_doctors', name: 'Multiple Doctors', description: 'More than one active doctor' },
  { key: 'custom_domain', name: 'Custom Domain', description: 'Use your own domain name' },
  { key: 'custom_modules', name: 'Custom Modules', description: 'Modules built for the clinic, by agreement' },
  { key: 'multi_branch', name: 'Multi-branch Management', description: 'Several branches, by agreement' },
  { key: 'integrations', name: 'Advanced Integrations', description: 'Other systems, by agreement' },
];
const starter = ['patients', 'appointments', 'billing', 'basic_reports'];
const growth = [...starter, 'treatments', 'packages', 'whatsapp', 'inventory'];
const professional = [...growth, 'website', 'advanced_reports', 'multiple_doctors', 'custom_domain'];
export const DEFAULT_PLANS = [
  { code: 'starter', name: 'Starter', monthlyPrice: 149900, features: starter, order: 1, description: 'For a single-doctor clinic getting organised' },
  { code: 'growth', name: 'Growth', monthlyPrice: 249900, features: growth, order: 2, description: 'Treatments, packages and WhatsApp' },
  { code: 'professional', name: 'Professional', monthlyPrice: 399900, features: professional, order: 3, description: 'Website builder and many doctors', highlight: true },
  { code: 'enterprise', name: 'Enterprise', monthlyPrice: 0, features: FEATURES.map((f) => f.key), order: 4, isCustom: true, description: 'Custom modules, branches and integrations' },
].map((p) => ({ annualPrice: p.monthlyPrice * 10, trialDays: 14, ...p }));

/** What a clinic can use now: plan features, plus or minus what the platform owner switched for it. */
export function entitlements(tenant, plan) {
  const set = new Set(plan?.features || []);
  for (const f of tenant.featuresAdded || []) set.add(f);
  for (const f of tenant.featuresRemoved || []) set.delete(f);
  return [...set];
}

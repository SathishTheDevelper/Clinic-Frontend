export const PERMISSIONS = {
  Patients: { 'patients.read': 'View patients', 'patients.write': 'Add and edit patients', 'patients.delete': 'Archive patients', 'patients.export': 'Export patients' },
  Clinical: { 'clinical.read': 'View medical records, diagnosis and photos', 'clinical.write': 'Write diagnosis, notes and prescriptions' },
  Appointments: { 'appointments.read': 'View appointments', 'appointments.write': 'Book and manage appointments' },
  Treatments: {
    'treatments.read': 'View treatments, packages and plans', 'treatments.write': 'Manage treatments and packages', 'plans.write': 'Sell packages and create treatment plans',
    'sessions.read': 'View all treatment sessions', 'sessions.write': 'Schedule and complete all sessions', 'sessions.assigned': 'Work on own assigned sessions only',
  },
  Team: { 'doctors.read': 'View doctors', 'doctors.write': 'Manage doctors and timings', 'staff.read': 'View staff', 'staff.write': 'Manage staff accounts', 'roles.write': 'Manage roles and permissions' },
  Money: { 'billing.read': 'View invoices and payments', 'billing.write': 'Create invoices and take payments', 'refunds.write': 'Give refunds', 'expenses.read': 'View expenses', 'expenses.write': 'Manage expenses' },
  Stock: { 'inventory.read': 'View stock', 'inventory.write': 'Manage stock' },
  Clinic: { 'followups.write': 'Manage follow-ups', 'reports.view': 'View reports', 'website.write': 'Edit clinic website', 'enquiries.read': 'View website enquiries', 'settings.write': 'Clinic and notification settings', 'subscription.manage': 'Manage ClinicOS subscription', 'audit.read': 'View activity log' },
};
export const ALL_PERMISSIONS = Object.values(PERMISSIONS).flatMap((g) => Object.keys(g));

const all = ALL_PERMISSIONS.filter((p) => p !== 'sessions.assigned');
export const DEFAULT_ROLES = [
  { key: 'owner', name: 'Clinic Owner', permissions: all, locked: true },
  { key: 'admin', name: 'Clinic Admin', permissions: all.filter((p) => !['subscription.manage', 'clinical.write'].includes(p)) },
  { key: 'doctor', name: 'Doctor', permissions: ['patients.read', 'patients.write', 'clinical.read', 'clinical.write', 'appointments.read', 'appointments.write', 'treatments.read', 'plans.write', 'sessions.read', 'sessions.write', 'doctors.read', 'followups.write'] },
  { key: 'receptionist', name: 'Receptionist', permissions: ['patients.read', 'patients.write', 'appointments.read', 'appointments.write', 'treatments.read', 'doctors.read', 'followups.write', 'enquiries.read'] },
  { key: 'nurse', name: 'Nurse', permissions: ['patients.read', 'clinical.read', 'appointments.read', 'treatments.read', 'sessions.read', 'sessions.write', 'doctors.read', 'inventory.read', 'followups.write'] },
  { key: 'therapist', name: 'Therapist', permissions: ['sessions.assigned', 'treatments.read'] },
  { key: 'accountant', name: 'Accountant', permissions: ['patients.read', 'billing.read', 'billing.write', 'refunds.write', 'expenses.read', 'expenses.write', 'reports.view', 'treatments.read'] },
];

export const PLATFORM_ROLES = {
  super_admin: ['*'],
  support: ['clinics.read', 'tickets', 'domains', 'notifications'],
  billing: ['clinics.read', 'subscriptions', 'billing', 'plans.read'],
};
export const platformCan = (user, p) => { const l = PLATFORM_ROLES[user.role] || []; return l.includes('*') || l.includes(p); };

import { BarChart3, Boxes, Calculator, CalendarDays, CalendarPlus, ClipboardList, CreditCard, FileHeart, FileText, Globe, History, Images, Inbox, LayoutDashboard, LifeBuoy, ListChecks, MessageSquare, Package, Pill, Receipt, RotateCcw, Scissors, Settings, ShieldCheck, Sparkles, Stethoscope, TimerReset, UserCog, UserPlus, UserRound, Users, Wallet } from 'lucide-react';
import { lazy } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { dayjs, fullName } from '../../lib/format';
import { useCan, useFeature, useMe } from '../../lib/store';
import { Shell } from '../../ui/Shell';
import { Locked, Nothing } from '../../ui/basics';
import { PasswordPage } from '../auth';

const L = (load, name) => { const el = lazy(() => load().then((m) => ({ default: m[name] }))); el.preload = load; return el; };
const care = () => import('./care'); const people = () => import('./people'); const treat = () => import('./treat'); const money = () => import('./money'); const manage = () => import('./manage'); const web = () => import('./website');
const list = (url, params, need) => [url, { ...params, page: 1, limit: 20 }, true, need]; const PLANS = ['sessions.read', 'plans.write']; const day = (d = dayjs()) => d.format('YYYY-MM-DD');
/** The first questions each menu asks. They are sent before the click, so they must match the page. */
const DATA = {
  '': [['/reports/dashboard']], patients: [list('/patients')], 'follow-ups': [list('/follow-ups', { when: 'week', status: 'Pending' })],
  appointments: () => { const mon = dayjs().startOf('day').subtract((dayjs().day() + 6) % 7, 'day'); return [['/doctors', { active: true, limit: 100 }], ['/treatments', { active: true, limit: 100 }], ['/appointments', { from: day(mon), to: day(mon.add(6, 'day')), limit: 1000, sort: 'start' }, true]]; },
  prescriptions: [list('/prescriptions')], hair: [list('/treatment-plans', { kind: 'hair' }, PLANS)], skin: [list('/treatment-plans', { kind: 'skin' }, PLANS)], plans: [list('/treatment-plans')], sessions: [list('/treatment-sessions')], packages: [list('/packages')], calculator: [['/packages', { active: true, limit: 100 }]],
  invoices: [list('/invoices')], payments: [list('/payments')], refunds: [list('/refunds')], expenses: [list('/expenses')], inventory: [list('/inventory')], reports: [['/reports']],
  website: [['/websites/pages', { type: 'page' }]], enquiries: [list('/websites/enquiries')], doctors: [list('/doctors')], staff: [list('/staff')], roles: [['/roles']], notifications: [['/notifications/templates'], list('/notifications/log')],
  settings: [['/tenants/me']], subscription: [['/subscriptions']], activity: [list('/audit')], support: [list('/tickets')],
};
const it = (path, label, icon, el, can, feature) => ({ path, to: `/admin${path && `/${path}`}`, label, icon, el, can, feature, end: !path, preload: el.preload, data: DATA[path] });
const GROUPS = [
  { title: 'Clinic', tone: 'clinic', items: [it('', 'Dashboard', LayoutDashboard, L(() => import('./dashboard'), 'Dashboard')), it('appointments', 'Appointments', CalendarDays, L(() => import('./appointments'), 'Appointments'), ['appointments.read'], 'appointments'), it('patients', 'Patients', Users, L(people, 'Patients'), ['patients.read'], 'patients'), it('follow-ups', 'Follow-ups', TimerReset, L(care, 'FollowUps'), ['followups.write'])] },
  { title: 'Medical', tone: 'medical', items: [it('consultation', 'Consultation', Stethoscope, L(care, 'Consultation'), ['clinical.read']), it('medical-history', 'Medical history', FileHeart, L(care, 'MedicalHistory'), ['clinical.read']), it('prescriptions', 'Prescriptions', Pill, L(care, 'Prescriptions'), ['clinical.read']), it('gallery', 'Before and after', Images, L(care, 'Gallery'), ['clinical.read'])] },
  { title: 'Treatments', tone: 'treat', items: [it('hair', 'Hair treatment', Scissors, L(treat, 'Hair'), ['treatments.read'], 'treatments'), it('skin', 'Skin treatment', Sparkles, L(treat, 'Skin'), ['treatments.read'], 'treatments'), it('plans', 'Treatment plans', ClipboardList, L(treat, 'Plans'), ['sessions.read', 'plans.write'], 'treatments'), it('sessions', 'Sessions', ListChecks, L(treat, 'Sessions'), ['sessions.read', 'sessions.assigned'], 'treatments'), it('packages', 'Packages', Package, L(treat, 'Packages'), ['treatments.read'], 'packages'), it('calculator', 'Treatment calculator', Calculator, L(() => import('./calculator'), 'Calculator'), ['treatments.read'], 'treatments')] },
  { title: 'Money', tone: 'money', items: [it('invoices', 'Invoices', Receipt, L(money, 'Invoices'), ['billing.read'], 'billing'), it('payments', 'Payments', CreditCard, L(money, 'Payments'), ['billing.read'], 'billing'), it('refunds', 'Refunds', RotateCcw, L(money, 'Refunds'), ['billing.read'], 'billing'), it('expenses', 'Expenses', Wallet, L(money, 'Expenses'), ['expenses.read'], 'inventory'), it('inventory', 'Inventory', Boxes, L(money, 'Inventory'), ['inventory.read'], 'inventory'), it('reports', 'Reports', BarChart3, L(() => import('./reports'), 'Reports'), ['reports.view'])] },
  { title: 'Website', tone: 'web', items: [it('website', 'Website builder', Globe, L(web, 'WebsiteBuilder'), ['website.write'], 'website'), it('enquiries', 'Enquiries', Inbox, L(web, 'Enquiries'), ['enquiries.read'])] },
  { title: 'Team and settings', tone: 'team', items: [it('doctors', 'Doctors', UserRound, L(people, 'Doctors'), ['doctors.read']), it('staff', 'Staff', UserCog, L(people, 'Staff'), ['staff.read']), it('roles', 'Roles and permissions', ShieldCheck, L(manage, 'Roles'), ['roles.write']), it('notifications', 'Message settings', MessageSquare, L(manage, 'NotificationSettings'), ['settings.write']), it('settings', 'Clinic settings', Settings, L(manage, 'ClinicSettings'), ['settings.write']), it('subscription', 'ClinicOS plan', FileText, L(manage, 'SubscriptionPage'), ['subscription.manage']), it('activity', 'Activity log', History, L(manage, 'ActivityLog'), ['audit.read']), it('support', 'Support', LifeBuoy, L(manage, 'Support'))] },
];
/** The search box: quick work first, then people. */
const ACTIONS = [{ label: 'Book appointment', to: '/admin/appointments?new=1', icon: CalendarPlus, can: ['appointments.write'], feature: 'appointments' }, { label: 'Add patient', to: '/admin/patients?new=1', icon: UserPlus, can: ['patients.write'], feature: 'patients' }];
const FIND = { url: '/patients', can: ['patients.read'], what: 'patient', hint: 'Patient name, phone or page', row: (p) => ({ label: fullName(p), note: `${p.patientNo} · ${p.phone}`, to: `/admin/patients/${p._id}` }) }; const QUICK = ['', 'appointments', 'patients', 'sessions', 'invoices', 'hair', 'payments'];
const PatientProfile = L(() => import('./profile'), 'PatientProfile'); const PlanPage = L(treat, 'PlanPage'); const InvoicePage = L(money, 'InvoicePage');
function Gate({ can: need, feature, children }) { const can = useCan(); const has = useFeature(); if (need && !can(...need)) return <Nothing title="You do not have access to this page" text="Ask your clinic owner if you need it." />; return has(feature) ? children : <Locked />; }
export default function Clinic() {
  const me = useMe();
  return <Routes><Route element={<Shell groups={GROUPS} title={me.clinic.name} site="/" clinic quick={QUICK} actions={ACTIONS} find={FIND} />}>{GROUPS.flatMap((g) => g.items).map((i) => <Route key={i.to} index={!i.path} path={i.path || undefined} element={<Gate can={i.can} feature={i.feature}><i.el /></Gate>} />)}
    <Route path="patients/:id" element={<Gate can={['patients.read']} feature="patients"><PatientProfile /></Gate>} /><Route path="plans/:id" element={<Gate can={['sessions.read', 'plans.write', 'clinical.read']} feature="treatments"><PlanPage /></Gate>} /><Route path="invoices/:id" element={<Gate can={['billing.read']} feature="billing"><InvoicePage /></Gate>} /><Route path="password" element={<PasswordPage />} />
    <Route path="*" element={<Nothing title="Page not found"><Link to="/admin">Go to dashboard</Link></Nothing>} /></Route></Routes>;
}

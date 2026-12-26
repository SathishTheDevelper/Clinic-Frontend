import { BarChart3, BedDouble, Boxes, CalendarDays, ClipboardList, CreditCard, FileHeart, FileText, Globe, History, Images, Inbox, LayoutDashboard, LifeBuoy, ListChecks, MessageSquare, Package, Pill, Receipt, RotateCcw, Scissors, Settings, ShieldCheck, Sparkles, Stethoscope, TimerReset, UserCog, Users, Wallet } from 'lucide-react';
import { lazy } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { useCan, useFeature, useMe } from '../../lib/store';
import { Shell } from '../../ui/Shell';
import { Locked, Nothing } from '../../ui/basics';
import { PasswordPage } from '../auth';

const L = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const care = () => import('./care'); const people = () => import('./people'); const treat = () => import('./treat'); const money = () => import('./money'); const manage = () => import('./manage'); const web = () => import('./website');
const it = (path, label, icon, el, can, feature) => ({ path, to: `/admin${path && `/${path}`}`, label, icon, el, can, feature, end: !path });
const GROUPS = [
  { title: 'Clinic', items: [it('', 'Dashboard', LayoutDashboard, L(() => import('./dashboard'), 'Dashboard')), it('appointments', 'Appointments', CalendarDays, L(() => import('./appointments'), 'Appointments'), ['appointments.read'], 'appointments'), it('patients', 'Patients', Users, L(people, 'Patients'), ['patients.read'], 'patients'), it('follow-ups', 'Follow-ups', TimerReset, L(care, 'FollowUps'), ['followups.write'])] },
  { title: 'Medical', items: [it('consultation', 'Consultation', Stethoscope, L(care, 'Consultation'), ['clinical.read']), it('medical-history', 'Medical history', FileHeart, L(care, 'MedicalHistory'), ['clinical.read']), it('prescriptions', 'Prescriptions', Pill, L(care, 'Prescriptions'), ['clinical.read']), it('gallery', 'Before and after', Images, L(care, 'Gallery'), ['clinical.read'])] },
  { title: 'Treatments', items: [it('hair', 'Hair treatment', Scissors, L(treat, 'Hair'), ['treatments.read'], 'treatments'), it('skin', 'Skin treatment', Sparkles, L(treat, 'Skin'), ['treatments.read'], 'treatments'), it('plans', 'Treatment plans', ClipboardList, L(treat, 'Plans'), ['sessions.read', 'plans.write'], 'treatments'), it('sessions', 'Sessions', ListChecks, L(treat, 'Sessions'), ['sessions.read', 'sessions.assigned'], 'treatments'), it('packages', 'Packages', Package, L(treat, 'Packages'), ['treatments.read'], 'packages')] },
  { title: 'Money', items: [it('invoices', 'Invoices', Receipt, L(money, 'Invoices'), ['billing.read'], 'billing'), it('payments', 'Payments', CreditCard, L(money, 'Payments'), ['billing.read'], 'billing'), it('refunds', 'Refunds', RotateCcw, L(money, 'Refunds'), ['billing.read'], 'billing'), it('expenses', 'Expenses', Wallet, L(money, 'Expenses'), ['expenses.read'], 'inventory'), it('inventory', 'Inventory', Boxes, L(money, 'Inventory'), ['inventory.read'], 'inventory'), it('reports', 'Reports', BarChart3, L(() => import('./reports'), 'Reports'), ['reports.view'])] },
  { title: 'Website', items: [it('website', 'Website builder', Globe, L(web, 'WebsiteBuilder'), ['website.write'], 'website'), it('enquiries', 'Enquiries', Inbox, L(web, 'Enquiries'), ['enquiries.read'])] },
  { title: 'Team and settings', items: [it('doctors', 'Doctors', BedDouble, L(people, 'Doctors'), ['doctors.read']), it('staff', 'Staff', UserCog, L(people, 'Staff'), ['staff.read']), it('roles', 'Roles and permissions', ShieldCheck, L(manage, 'Roles'), ['roles.write']), it('notifications', 'Message settings', MessageSquare, L(manage, 'NotificationSettings'), ['settings.write']), it('settings', 'Clinic settings', Settings, L(manage, 'ClinicSettings'), ['settings.write']), it('subscription', 'ClinicOS plan', FileText, L(manage, 'SubscriptionPage'), ['subscription.manage']), it('activity', 'Activity log', History, L(manage, 'ActivityLog'), ['audit.read']), it('support', 'Support', LifeBuoy, L(manage, 'Support'))] },
];
const PatientProfile = L(() => import('./profile'), 'PatientProfile'); const PlanPage = L(treat, 'PlanPage'); const InvoicePage = L(money, 'InvoicePage');
function Gate({ can: need, feature, children }) { const can = useCan(); const has = useFeature(); if (need && !can(...need)) return <Nothing title="You do not have access to this page" text="Ask your clinic owner if you need it." />; return has(feature) ? children : <Locked />; }
export default function Clinic() {
  const me = useMe();
  return <Routes><Route element={<Shell groups={GROUPS} title={me.clinic.name} site="/" clinic />}>{GROUPS.flatMap((g) => g.items).map((i) => <Route key={i.to} index={!i.path} path={i.path || undefined} element={<Gate can={i.can} feature={i.feature}><i.el /></Gate>} />)}
    <Route path="patients/:id" element={<Gate can={['patients.read']} feature="patients"><PatientProfile /></Gate>} /><Route path="plans/:id" element={<Gate can={['sessions.read', 'plans.write', 'clinical.read']} feature="treatments"><PlanPage /></Gate>} /><Route path="invoices/:id" element={<Gate can={['billing.read']} feature="billing"><InvoicePage /></Gate>} /><Route path="password" element={<PasswordPage />} />
    <Route path="*" element={<Nothing title="Page not found"><Link to="/admin">Go to dashboard</Link></Nothing>} /></Route></Routes>;
}

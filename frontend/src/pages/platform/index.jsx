import { BarChart3, BellRing, Building2, CreditCard, Globe, History, LayoutDashboard, LifeBuoy, Package, Palette, PlusCircle, Receipt, Repeat, Settings, ToggleRight, UserCog } from 'lucide-react';
import { lazy } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { useCan } from '../../lib/store';
import { Shell } from '../../ui/Shell';
import { Nothing } from '../../ui/basics';
import { PasswordPage } from '../auth';

const L = (load, name) => { const el = lazy(() => load().then((m) => ({ default: m[name] }))); el.preload = load; return el; };
const clinics = () => import('./clinics'); const money = () => import('./money'); const system = () => import('./system');
const list = (url) => [`/superadmin/${url}`, { page: 1, limit: 20 }, true]; const one = (url) => [`/superadmin/${url}`];
/** The first questions each menu asks. They are sent before the click, so they must match the page. */
const DATA = { '': [one('dashboard')], analytics: [one('analytics')], clinics: [list('clinics')], 'clinics/new': [one('plans'), one('themes')], themes: [one('themes')], domains: [list('domains')], plans: [one('plans')], subscriptions: [list('subscriptions'), one('plans')], billing: [list('invoices')], payments: [list('payments')], features: [one('features')], users: [list('users')], tickets: [list('tickets')], notifications: [list('notifications')], audit: [list('audit')], settings: [one('settings')] };
const it = (path, label, icon, el, can) => ({ path, to: `/admin${path && `/${path}`}`, label, icon, el, can: [can], end: !path || path === 'clinics', preload: el.preload, data: DATA[path] });
const GROUPS = [
  { title: 'Overview', tone: 'clinic', items: [it('', 'Dashboard', LayoutDashboard, L(clinics, 'Dashboard'), 'clinics.read'), it('analytics', 'Revenue analytics', BarChart3, L(money, 'Analytics'), 'billing')] },
  { title: 'Clinics', tone: 'web', items: [it('clinics', 'Clinics', Building2, L(clinics, 'Clinics'), 'clinics.read'), it('clinics/new', 'Add new clinic', PlusCircle, L(clinics, 'NewClinic'), 'clinics.write'), it('themes', 'Website themes', Palette, L(() => import('./themes'), 'Themes'), 'clinics.read'), it('domains', 'Domains', Globe, L(clinics, 'Domains'), 'domains')] },
  { title: 'Plans and billing', tone: 'money', items: [it('plans', 'Plans and coupons', Package, L(money, 'Plans'), 'plans.read'), it('subscriptions', 'Subscriptions', Repeat, L(money, 'Subscriptions'), 'subscriptions'), it('billing', 'Invoices', Receipt, L(money, 'Billing'), 'billing'), it('payments', 'Payments', CreditCard, L(money, 'Payments'), 'billing'), it('features', 'Features', ToggleRight, L(system, 'Features'), 'features')] },
  { title: 'Team and system', tone: 'team', items: [it('users', 'ClinicOS team', UserCog, L(system, 'Users'), 'users'), it('tickets', 'Support tickets', LifeBuoy, L(system, 'Tickets'), 'tickets'), it('notifications', 'Notifications', BellRing, L(system, 'Notifications'), 'notifications'), it('audit', 'Audit log', History, L(system, 'Audit'), 'audit'), it('settings', 'Platform settings', Settings, L(system, 'PlatformSettings'), 'settings')] },
];
const FIND = { url: '/superadmin/clinics', can: ['clinics.read'], what: 'clinic', hint: 'Clinic, owner, phone or page', row: (t) => ({ label: t.name, note: [t.owner?.name, t.owner?.phone].filter(Boolean).join(' · '), to: `/admin/clinics/${t._id}` }) }; const QUICK = ['', 'clinics', 'subscriptions', 'billing', 'tickets'];
const ClinicPage = L(clinics, 'ClinicPage');
function Gate({ can: need, children }) { const can = useCan(); return can(...need) ? children : <Nothing title="You do not have access to this page" />; }
export default function Platform() {
  return <Routes><Route element={<Shell groups={GROUPS} title="Super Admin" quick={QUICK} find={FIND} />}>{GROUPS.flatMap((g) => g.items).map((i) => <Route key={i.to} index={!i.path} path={i.path || undefined} element={<Gate can={i.can}><i.el /></Gate>} />)}<Route path="clinics/:id" element={<Gate can={['clinics.read']}><ClinicPage /></Gate>} /><Route path="password" element={<PasswordPage />} /><Route path="*" element={<Nothing title="Page not found"><Link to="/admin">Go to dashboard</Link></Nothing>} /></Route></Routes>;
}

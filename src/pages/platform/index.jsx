import { BarChart3, BellRing, Building2, CreditCard, Globe, History, LayoutDashboard, LifeBuoy, Package, Palette, PlusCircle, Receipt, Repeat, Settings, ToggleRight, UserCog } from 'lucide-react';
import { lazy } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { useCan } from '../../lib/store';
import { Shell } from '../../ui/Shell';
import { Nothing } from '../../ui/basics';
import { PasswordPage } from '../auth';

const L = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const clinics = () => import('./clinics'); const money = () => import('./money'); const system = () => import('./system');
const it = (path, label, icon, el, can) => ({ path, to: `/admin${path && `/${path}`}`, label, icon, el, can: [can], end: !path || path === 'clinics' });
const GROUPS = [
  { title: 'Overview', items: [it('', 'Dashboard', LayoutDashboard, L(clinics, 'Dashboard'), 'clinics.read'), it('analytics', 'Revenue analytics', BarChart3, L(money, 'Analytics'), 'billing')] },
  { title: 'Clinics', items: [it('clinics', 'Clinics', Building2, L(clinics, 'Clinics'), 'clinics.read'), it('clinics/new', 'Add new clinic', PlusCircle, L(clinics, 'NewClinic'), 'clinics.write'), it('themes', 'Website themes', Palette, L(() => import('./themes'), 'Themes'), 'clinics.read'), it('domains', 'Domains', Globe, L(clinics, 'Domains'), 'domains')] },
  { title: 'Plans and billing', items: [it('plans', 'Plans and coupons', Package, L(money, 'Plans'), 'plans.read'), it('subscriptions', 'Subscriptions', Repeat, L(money, 'Subscriptions'), 'subscriptions'), it('billing', 'Invoices', Receipt, L(money, 'Billing'), 'billing'), it('payments', 'Payments', CreditCard, L(money, 'Payments'), 'billing'), it('features', 'Features', ToggleRight, L(system, 'Features'), 'features')] },
  { title: 'Team and system', items: [it('users', 'ClinicOS team', UserCog, L(system, 'Users'), 'users'), it('tickets', 'Support tickets', LifeBuoy, L(system, 'Tickets'), 'tickets'), it('notifications', 'Notifications', BellRing, L(system, 'Notifications'), 'notifications'), it('audit', 'Audit log', History, L(system, 'Audit'), 'audit'), it('settings', 'Platform settings', Settings, L(system, 'PlatformSettings'), 'settings')] },
];
const ClinicPage = L(clinics, 'ClinicPage');
function Gate({ can: need, children }) { const can = useCan(); return can(...need) ? children : <Nothing title="You do not have access to this page" />; }
export default function Platform() {
  return <Routes><Route element={<Shell groups={GROUPS} title="Super Admin" />}>{GROUPS.flatMap((g) => g.items).map((i) => <Route key={i.to} index={!i.path} path={i.path || undefined} element={<Gate can={i.can}><i.el /></Gate>} />)}<Route path="clinics/:id" element={<Gate can={['clinics.read']}><ClinicPage /></Gate>} /><Route path="password" element={<PasswordPage />} /><Route path="*" element={<Nothing title="Page not found"><Link to="/admin">Go to dashboard</Link></Nothing>} /></Route></Routes>;
}

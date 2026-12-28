import { Alert, Button } from 'antd';
import { CalendarCheck, ShieldCheck, Syringe } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { SCOPE, api } from '../lib/api';
import { useAction } from '../lib/hooks';
import { login, logout, restore } from '../lib/store';
import { Form } from '../ui/Form';
import { Card, Logo, PageHeader } from '../ui/basics';

const passwordField = (key, label) => ({ key, label, type: 'password', required: true, pattern: [/^(?=.*[A-Za-z])(?=.*[0-9]).{10,72}$/, 'Use at least 10 characters with a letter and a number'] });
function Frame({ title, sub, children }) {
  const [clinic, setClinic] = useState(null); useEffect(() => { if (SCOPE === 'clinic') api.get('/public/site').then(setClinic).catch((e) => setClinic({ missing: e.message })); }, []);
  return <div className="grid grid-cols-1 min-h-dvh lg:grid-cols-[1.05fr_1fr]"><aside className="relative hidden day-hero overflow-hidden p-12 text-white lg:flex lg:flex-col"><Logo light />
    <svg viewBox="0 0 600 600" className="absolute -right-24 -bottom-52 w-[760px] opacity-90" aria-hidden="true"><g fill="none" strokeLinecap="round"><path d="M440 190a190 190 0 1 0 0 220" stroke="#fff" strokeOpacity=".12" strokeWidth="78" /><path d="M392 236a122 122 0 1 0 0 128" stroke="#fff" strokeOpacity=".2" strokeWidth="26" /></g><circle cx="470" cy="300" r="50" fill="#7ff0e6" /></svg>
    <div className="relative my-auto max-w-md"><h2 className="text-[42px] leading-[1.1] font-bold tracking-tight">{SCOPE === 'platform' ? 'Every clinic, plan and payment in one place.' : 'Your clinic’s day, from check-in to follow-up.'}</h2>{SCOPE === 'clinic' && <ul className="mt-8 space-y-4 text-white/85">{[[CalendarCheck, 'Appointments without double bookings'], [Syringe, 'Every hair and skin session counted'], [ShieldCheck, 'Medical records only for the right people']].map(([I, t]) => <li key={t} className="flex items-center gap-3.5 text-[17px]"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/14"><I size={20} /></span>{t}</li>)}</ul>}</div></aside>
    <main className="grid place-items-center p-6"><div className="login enter w-full max-w-sm"><div className="mb-8 lg:hidden"><Logo /></div>{SCOPE === 'clinic' && clinic?.name && <p className="mb-1 font-semibold text-teal-ink">{clinic.name}</p>}<h1 className="text-[34px] font-bold tracking-tight text-navy">{title}</h1><p className="mt-1 mb-7 text-muted">{sub}</p>{clinic?.missing ? <Alert type="warning" showIcon title={clinic.missing} description="Please check the web address." /> : children}</div></main></div>;
}
export function Login() {
  const d = useDispatch();
  return <Frame title="Log in" sub={SCOPE === 'platform' ? 'ClinicOS owner panel' : 'Use the email your clinic gave you.'}><Form id="login" okText="Log in" fields={[{ key: 'email', label: 'Email', type: 'email', required: true }, { key: 'password', label: 'Password', type: 'password', required: true, autoComplete: 'current-password' }]} onSubmit={async (v) => { const r = await d(login(v)); if (r.error) throw new Error(r.payload || 'Could not log in'); }} /><p className="mt-5 text-sm"><Link className="font-semibold text-teal-ink hover:underline" to="/admin/forgot-password">Forgot your password?</Link></p></Frame>;
}
export function ForgotPassword() {
  const [done, setDone] = useState(null);
  return <Frame title="Forgot password" sub="We will email you a link to set a new one.">{done ? <Alert type={done.note ? 'warning' : 'success'} showIcon title={done.message} description={done.note} /> : <Form id="forgot" okText="Send link" fields={[{ key: 'email', label: 'Email', type: 'email', required: true }]} onSubmit={async (v) => setDone(await api.post('/auth/forgot-password', v))} />}<p className="mt-5 text-sm"><Link className="font-semibold text-teal-ink hover:underline" to="/admin">Back to log in</Link></p></Frame>;
}
export function ResetPassword() {
  const [token] = useState(() => window.location.hash.slice(1)); const [done, setDone] = useState(false); useEffect(() => { window.history.replaceState(null, '', window.location.pathname); }, []);
  return <Frame title="New password" sub="Choose a password only you know.">{done ? <Alert type="success" showIcon title="Password saved" description={<Link to="/admin">Log in now</Link>} /> : <Form id="reset" okText="Save password" fields={[passwordField('password', 'New password')]} onSubmit={async (v) => { await api.post('/auth/reset-password', { ...v, token }); setDone(true); }} />}</Frame>;
}
export function PasswordPage({ first }) {
  const d = useDispatch(); const go = useNavigate(); const { message } = useAction();
  const form = <Form id="pw" okText="Save password" fields={[{ key: 'current', label: first ? 'Temporary password' : 'Current password', type: 'password', required: true, autoComplete: 'current-password' }, passwordField('password', 'New password'), { key: 'again', label: 'New password again', type: 'password', required: true }]} onSubmit={async ({ again, ...v }) => { if (again !== v.password) throw new Error('The two new passwords are different'); await api.post('/auth/change-password', v); await d(restore()); message.success('Password saved'); go('/admin'); }} />;
  return first ? <Frame title="Set your password" sub="This is your first login. Choose your own password to continue.">{form}<Button type="link" className="mt-3 px-0!" onClick={() => d(logout())}>Log out</Button></Frame> : <><PageHeader title="Change password" sub="Your other devices will be logged out." /><Card className="max-w-md">{form}</Card></>;
}

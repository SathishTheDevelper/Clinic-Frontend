import { Alert, Button, Skeleton } from 'antd';
import { AlertTriangle, ArrowUpRight, Ban, Check, CheckCheck, CircleDashed, Clock, FolderOpen, Hourglass, Lock, Pause, RotateCcw, Send, UserCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { initials } from '../lib/format';
import { useCan } from '../lib/store';

import { Ring } from './Ring';
import { usePage } from './page';

export { Logo } from './Logo';
export { PageHeader } from './PageHeader';

export const Card = ({ title, extra, children, className = '', pad = true }) => <section className={`card ${className}`}>{(title || extra) && <header className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3"><h2 className="text-base font-bold text-navy">{title}</h2>{extra}</header>}<div className={pad ? 'p-5' : ''}>{children}</div></section>;
export function Stat({ label, value, note, icon: Icon, to, tone = 'navy' }) {
  const c = { navy: 'bg-navy-soft text-navy', teal: 'bg-teal-soft text-teal-ink', amber: 'bg-[#fff3df] text-[#8a5200]', red: 'bg-[#fdeceb] text-[#a83226]' }[tone];
  const body = <span className="flex items-start justify-between gap-3"><span className="min-w-0"><b className={`num block leading-tight ${String(value).length > 8 ? 'text-xl sm:text-[28px]' : 'text-[28px]'} font-bold tracking-tight text-navy`}>{value}</b><span className="mt-0.5 block text-sm font-semibold">{label}</span>{note && <span className="mt-0.5 block text-[13px] text-muted">{note}</span>}</span>{Icon && <span className={`hidden size-11 shrink-0 place-items-center rounded-full sm:grid ${c}`}><Icon size={20} strokeWidth={1.9} /></span>}{to && !Icon && <ArrowUpRight size={16} className="shrink-0 text-muted" />}</span>;
  return to ? <Link to={to} className="card group relative block p-4 transition hover:-translate-y-px hover:shadow-lift">{body}</Link> : <div className="card p-4">{body}</div>;
}
export const Grid = ({ children, className = '' }) => <div className={`grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 ${className}`}>{children}</div>;
export const Loading = ({ rows = 6 }) => <div className="late card p-6"><Skeleton active paragraph={{ rows }} /></div>;
export const ErrorBox = ({ error, retry }) => (error?.code === 'FEATURE_NOT_IN_PLAN' ? <Locked /> : <Alert type="error" showIcon title="Could not load this" description={error?.message} action={retry && <Button size="small" onClick={retry}>Try again</Button>} />);
/** An empty place: what belongs here, and the button that fills it. */
export function Nothing({ title = 'Nothing here yet', text, icon, children }) {
  const page = usePage(); const Icon = icon || page.icon || FolderOpen;
  return <div className="flex flex-col items-center px-6 py-10 text-center"><Ring parts={[[1, '#cfe9e7']]} size={84} width={9}><Icon size={30} strokeWidth={1.7} className="text-teal-ink" aria-hidden="true" /></Ring><p className="mt-2 text-base font-bold text-navy">{title}</p>{text && <p className="mt-1 max-w-sm text-muted">{text}</p>}{children && <div className="mt-5">{children}</div>}</div>;
}
export function Locked() { const can = useCan(); return <div className="card mx-auto mt-10 max-w-md p-8 text-center"><span className="mx-auto grid size-12 place-items-center rounded-xl bg-navy-soft text-navy"><Lock size={22} /></span><h2 className="mt-4 text-lg font-bold text-navy">This is part of a higher plan</h2><p className="mt-1 text-muted">Upgrade your ClinicOS plan to use it.</p>{can('subscription.manage') ? <Link to="/admin/subscription"><Button type="primary" className="mt-5">See plans</Button></Link> : <p className="mt-4 text-sm text-muted">Please ask your clinic owner.</p>}</div>; }

const OK = 'bg-[#e4f5ec] text-[#12633d]'; const INFO = 'bg-[#e5f1f8] text-[#0b5674]'; const WARN = 'bg-[#fff3df] text-[#7d4a00]'; const BAD = 'bg-[#fdeceb] text-[#a02c21]'; const GREY = 'bg-[#edf1f4] text-[#4a5b66]';
const STATUS = { Active: [OK, Check], Live: [OK, Check], Paid: [OK, Check], Completed: [OK, CheckCheck], Success: [OK, Check], Sent: [OK, Send], Resolved: [OK, Check], Converted: [OK, Check], Verified: [OK, Check], Confirmed: [INFO, Check], Scheduled: [INFO, Clock], 'Checked In': [INFO, UserCheck], Booked: [INFO, Check], 'In Consultation': [INFO, Hourglass], Trial: [INFO, Clock], Contacted: [INFO, Check], 'In Progress': [INFO, Hourglass], Rescheduled: [INFO, RotateCcw], Processing: [WARN, Hourglass], Pending: [WARN, Clock], 'Partially Paid': [WARN, CircleDashed], Unpaid: [WARN, Clock], 'Past Due': [WARN, AlertTriangle], 'On Hold': [WARN, Pause], Queued: [WARN, Clock], Sending: [WARN, Send], New: [WARN, Clock], Open: [WARN, Clock], 'Waiting for Clinic': [WARN, Hourglass], High: [WARN, AlertTriangle], Low: [GREY, CircleDashed], Urgent: [BAD, AlertTriangle], Expired: [BAD, X], Failed: [BAD, X], 'No Show': [BAD, X], Suspended: [BAD, Ban], Cancelled: [GREY, X], Refunded: [GREY, RotateCcw] };
export function Status({ value }) { const [c, Icon] = STATUS[value] || [GREY, CircleDashed]; return <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${c}`}><Icon size={12} strokeWidth={2.4} aria-hidden="true" />{value}</span>; }
/** Each person keeps one soft colour, so a list is easy to scan. */
const FACES = [['#dff3f1', '#0a5f5b'], ['#e3ecfa', '#234e8c'], ['#fdeadb', '#8a4312'], ['#efe6f8', '#5d3a8a'], ['#e6f3dd', '#3b6420'], ['#fce4ea', '#8f2c4c']];
const faceOf = (s) => FACES[[...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % FACES.length];
export function Face({ name = '', src, color, size = 36 }) {
  if (src) return <img src={src} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />; const [bg, fg] = faceOf(name);
  return <span className="grid shrink-0 place-items-center rounded-full font-bold" style={{ width: size, height: size, fontSize: size * 0.36, background: bg, color: fg, ...(color && { boxShadow: `inset 0 0 0 2px ${color}` }) }} aria-hidden="true">{initials(name)}</span>;
}
export const Person = ({ p, sub }) => (p ? <span className="flex items-center gap-2.5"><Face name={`${p.firstName} ${p.lastName || ''}`} size={38} /><span className="min-w-0 leading-snug"><span className="block truncate font-semibold">{p.firstName} {p.lastName}</span><span className="block text-xs text-muted">{sub ?? p.patientNo}</span></span></span> : '—');
export const Progress = ({ done, total }) => <span className="flex min-w-32 items-center gap-2"><span className="h-2 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${Math.min(100, (done / total) * 100)}%` }} /></span><span className="num text-xs font-semibold whitespace-nowrap">{done} of {total}</span></span>;
export const Row = ({ label, children }) => <div className="flex items-start justify-between gap-6 border-b border-line py-2.5 last:border-0"><dt className="shrink-0 text-muted">{label}</dt><dd className="text-right font-medium break-words">{children || '—'}</dd></div>;

import { Button } from 'antd';
import { Boxes, CalendarCheck, CalendarPlus, Check, ChevronDown, CircleDollarSign, ClipboardList, Globe, Stethoscope, TimerReset, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { compact, dayjs, drName, fullName, money, onPhone, time } from '../../lib/format';
import { useAction, useFetch } from '../../lib/hooks';
import { useCan, useFeature, useMe } from '../../lib/store';
import { Card, ErrorBox, Face, Loading, Nothing, Status } from '../../ui/basics';
import { Columns, Figure } from '../../ui/Columns';
import { Needs } from '../../ui/Needs';
import { DayDial } from './DayDial';

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
/** "Good morning, Priya". A login still named "Clinic Owner" is greeted with the clinic's name. */
function greeting(me, now) {
  const words = me.user.name.trim().split(/\s+/); const name = /^(clinic|owner|admin)$/i.test(words[0]) ? me.clinic.name : /^dr\.?$/i.test(words[0]) && words[1] ? `Dr. ${words[1]}` : words[0];
  const h = now.hour(); return `${h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'}, ${name}`;
}
const STEP = { Pending: ['Confirmed', 'Confirm'], Confirmed: ['Checked In', 'Check in'], Rescheduled: ['Checked In', 'Check in'], 'Checked In': ['In Consultation', 'Start'], 'In Consultation': ['Completed', 'Complete'] };

function Hero({ d, visits, now }) {
  const me = useMe(); const can = useCan(); const n = (...s) => visits.filter((a) => s.includes(a.status)).length; const done = n('Completed'); const left = visits.length - done;
  const line = !d.today ? 'Your work for today is below.' : !visits.length ? 'No visits are booked for today.' : left ? `${plural(left, 'visit')} left today, ${done} done.` : `All ${plural(visits.length, 'visit')} are done. Well done.`;
  const flow = [['To come', n('Pending', 'Confirmed', 'Rescheduled'), 'bg-white'], ['Waiting', n('Checked In'), 'bg-[#7ff0e6]'], ['With doctor', n('In Consultation'), 'bg-[#ffd27a]'], ['Done', done, 'bg-white/40']];
  return <section className="day-hero overflow-hidden rounded-[22px] text-white"><div className="grid items-center gap-x-8 gap-y-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_330px] lg:px-10">
    <div className="min-w-0"><p className="text-[15px] font-medium text-[#d5efed]">{now.format('dddd, D MMMM')}</p><h1 className="mt-1.5 text-[28px] leading-[1.12] font-bold tracking-tight sm:text-[38px]">{greeting(me, now)}</h1>
      <p className="mt-3 text-[17px] text-[#e3f5f4]">{line}{d.money?.today > 0 && ` ${compact(d.money.today)} collected so far.`}</p>
      <div className="mt-6 flex flex-wrap gap-2.5">{can('appointments.write') && <Link to="/admin/appointments?new=1" className="hero-btn bg-white text-[#06494b]! hover:bg-[#e2f4f3]"><CalendarPlus size={18} />Book appointment</Link>}{can('patients.write') && <Link to="/admin/patients?new=1" className="hero-btn bg-white/14 text-white! hover:bg-white/24"><UserPlus size={18} />Add patient</Link>}</div>
      {visits.length > 0 && <div className="mt-8 max-w-[560px]"><div className="flex h-2.5 gap-1 overflow-hidden rounded-full" aria-hidden="true">{flow.filter((f) => f[1]).map(([t, v, c]) => <span key={t} className={`${c} transition-[flex-grow] duration-500`} style={{ flexGrow: v }} />)}</div>
        <dl className="mt-3.5 grid grid-cols-4 gap-2">{flow.map(([t, v, c]) => <div key={t} className="flex flex-col-reverse"><dt className="flex items-center gap-1.5 text-xs whitespace-nowrap text-[#d5efed] sm:text-[13px]"><i className={`size-2 shrink-0 rounded-full max-sm:hidden ${c}`} />{t}</dt><dd className="num text-[24px] leading-tight font-bold">{v}</dd></div>)}</dl></div>}</div>
    {d.today && <DayDial visits={visits} now={now} />}</div></section>;
}
/** First steps of a new clinic. The card leaves when all are done. */
function Setup({ s }) {
  const has = useFeature(); const steps = [['doctors', 'Add a doctor', 'Name, fee and timings', Stethoscope, '/admin/doctors'], ['patients', 'Add a patient', 'Name and phone are enough', UserPlus, '/admin/patients?new=1'], ['appointments', 'Book a visit', 'Pick a free time', CalendarCheck, '/admin/appointments?new=1'], ['staff', 'Add your team', 'Reception, therapist and more', Users, '/admin/staff'], has('website') && ['website', 'Open your website', 'Check it, then publish', Globe, '/admin/website']].filter(Boolean);
  const done = steps.filter(([k]) => s[k]).length; if (done === steps.length) return null; const next = steps.find(([k]) => !s[k])[0];
  return <section className="card mt-5 p-5 sm:p-6"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-lg font-bold text-navy">Get your clinic ready</h2><p className="text-sm text-muted">{done} of {steps.length} done</p></div>
    <ol className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">{steps.map(([k, title, text, Icon, to]) => <li key={k}><Link to={to} className={`flex h-full items-center gap-3 rounded-xl p-3.5 transition-colors xl:flex-col xl:items-start ${s[k] ? 'text-muted hover:bg-canvas' : k === next ? 'bg-teal-soft hover:bg-[#d3eeec]' : 'bg-canvas hover:bg-navy-soft'}`}><span className={`grid size-10 shrink-0 place-items-center rounded-full ${s[k] ? 'bg-[#e4f5ec] text-[#12633d]' : k === next ? 'bg-teal-ink text-white' : 'bg-white text-navy'}`}>{s[k] ? <Check size={19} strokeWidth={2.6} aria-label="Done" /> : <Icon size={19} />}</span><span><b className={`block font-semibold ${s[k] ? '' : 'text-ink'}`}>{title}</b><span className="block text-[13px] text-muted">{s[k] ? 'Done' : text}</span></span></Link></li>)}</ol></section>;
}
function Visits({ list: whole, reload }) {
  const [all, setAll] = useState(!onPhone()); const open = whole.filter((a) => !['Completed', 'Cancelled', 'No Show'].includes(a.status)); const list = all || whole.length < 7 ? whole : (open.length ? open : whole).slice(0, 5);
  const can = useCan(); const { run } = useAction(); const [busy, setBusy] = useState(null); const act = async (a, to) => { setBusy(a._id); await run(() => api.post(`/appointments/${a._id}/status`, { status: to }), `${fullName(a.patientId)}: ${to}`); await reload(); setBusy(null); };
  return <Card title="Today’s patients" extra={<Link className="text-sm font-semibold text-teal-ink hover:underline" to="/admin/appointments">Open calendar</Link>} pad={false}>{list.length ? <><ul className="divide-y divide-line md:max-h-[520px] md:overflow-y-auto">{list.map((a) => { const step = can('appointments.write') && STEP[a.status]; const off = ['Completed', 'Cancelled', 'No Show'].includes(a.status); const now = ['Checked In', 'In Consultation'].includes(a.status);
    return <li key={a._id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 ${now ? 'bg-[#f1faf9]' : ''}`}><span className={`num w-[68px] shrink-0 text-sm font-bold ${off ? 'text-muted' : 'text-navy'}`}>{time(a.start)}</span><Face name={fullName(a.patientId)} color={a.doctorId?.color} size={38} /><span className="min-w-0 flex-1 basis-36"><Link to={`/admin/patients/${a.patientId?._id}`} className={`block truncate font-semibold hover:text-teal-ink ${off ? 'text-muted' : ''}`}>{fullName(a.patientId)}</Link><span className="block truncate text-[13px] text-muted">{a.treatmentId?.name || a.type}, {drName(a.doctorId?.name)}</span></span>
      <span className="ml-auto flex items-center gap-2.5"><Status value={a.status} />{step && <Button size="small" className="min-w-[84px]" type={now ? 'primary' : 'default'} loading={busy === a._id} disabled={Boolean(busy) && busy !== a._id} onClick={() => act(a, step[0])}>{step[1]}</Button>}</span></li>; })}</ul>{list.length < whole.length && <button type="button" onClick={() => setAll(true)} className="flex h-12 w-full items-center justify-center gap-1.5 border-t border-line font-semibold text-teal-ink">See the full day<ChevronDown size={17} /></button>}</>
    : <Nothing title="A free day so far" text="When a visit is booked, the patient shows here and you can check them in with one click.">{can('appointments.write') && <Link to="/admin/appointments?new=1"><Button icon={<CalendarPlus size={16} />}>Book appointment</Button></Link>}</Nothing>}</Card>;
}
/** Only what needs a person now. Zero is not shown. */
function ToDo({ d }) {
  const rows = [d.counts?.pendingOnline > 0 && [CalendarCheck, plural(d.counts.pendingOnline, 'booking') + ' to confirm', 'Patients are waiting for an answer', '/admin/appointments?view=list&status=Pending'], d.followups?.due > 0 && [TimerReset, plural(d.followups.due, 'follow-up') + ' to call', 'Due today or earlier', '/admin/follow-ups'], d.money?.due > 0 && [CircleDollarSign, `${money(d.money.due)} to collect`, `From ${plural(d.money.dueCount, 'open invoice')}`, '/admin/invoices?status=Unpaid,Partially%20Paid'], d.stock?.low > 0 && [Boxes, `${plural(d.stock.low, 'item')} running low`, 'Order before it runs out', '/admin/inventory?low=true']].filter(Boolean);
  return <Needs rows={rows} clear="No bookings, calls, payments or stock are waiting." />;
}
export function Dashboard() {
  const can = useCan(); const { data: d, error, reload } = useFetch('/reports/dashboard'); const [now, setNow] = useState(() => dayjs());
  useEffect(() => { const t = setInterval(() => { setNow(dayjs()); if (!document.hidden) reload(); }, 60000); return () => clearInterval(t); }, [reload]); // stays right while it is open all day
  if (!d) return error ? <ErrorBox error={error} retry={reload} /> : <Loading />;
  const visits = (d.today || []).filter((a) => !['Cancelled', 'No Show'].includes(a.status)); const todo = d.counts || d.followups || d.money || d.stock; const total = d.trend?.reduce((n, r) => n + r.appointments, 0);
  return <><Hero d={d} visits={visits} now={now} />{d.setup && <Setup s={d.setup} />}
    <div className={`mt-5 grid grid-cols-1 items-start gap-5 ${d.today ? 'xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]' : ''}`}>{d.today && <Visits list={d.today} reload={reload} />}
      <div className={`grid items-start gap-5 ${todo && d.sessions ? `md:grid-cols-2 ${d.today ? 'xl:grid-cols-1' : ''}` : ''}`}>{todo && <ToDo d={d} />}
        {d.sessions && <Card title="Next treatment sessions" extra={<Link className="text-sm font-semibold text-teal-ink hover:underline" to="/admin/sessions">See all</Link>} pad={false}>{d.sessions.upcoming.length ? <ul className="divide-y divide-line">{d.sessions.upcoming.slice(0, 5).map((s) => <li key={s._id} className="flex items-center gap-3.5 px-5 py-3"><span className="w-11 shrink-0 rounded-lg bg-teal-soft py-1 text-center leading-tight text-teal-ink"><b className="num block text-base font-bold">{dayjs(s.scheduledAt).format('D')}</b><span className="block text-xs">{dayjs(s.scheduledAt).format('MMM')}</span></span><span className="min-w-0 flex-1"><b className="block truncate font-semibold">{fullName(s.patientId)}</b><span className="block truncate text-[13px] text-muted">{s.treatmentId?.name}, session {s.number}</span></span><span className="num text-[13px] font-semibold whitespace-nowrap">{time(s.scheduledAt)}</span></li>)}</ul>
          : <div className="flex items-center gap-4 p-5"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-navy-soft text-navy"><ClipboardList size={20} /></span><p><b className="block font-semibold">No sessions planned</b><span className="text-[13px] text-muted">{can('sessions.read', 'plans.write') ? <>They come from a <Link to="/admin/plans" className="font-semibold text-teal-ink hover:underline">treatment plan</Link>.</> : 'Sessions given to you will show here.'}</span></p></div>}</Card>}</div></div>
    {(d.collection || d.trend) && <div className={`mt-5 grid grid-cols-1 gap-5 ${d.collection && d.trend ? 'xl:grid-cols-2' : ''}`}>
      {d.collection && <section className="card p-5 sm:p-6"><div className="mb-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-3"><h2 className="text-lg font-bold text-navy">Money collected</h2><div className="flex gap-8"><Figure value={compact(d.money.today)} label="Today" to="/admin/payments" /><Figure value={compact(d.money.month)} label="This month" to="/admin/payments" /></div></div><Columns data={d.collection} x="month" y="amount" show={compact} label="Collected in the last 6 months" empty="Nothing collected in the last 6 months. Each payment you save adds to this chart." /></section>}
      {d.trend && <section className="card p-5 sm:p-6"><div className="mb-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-3"><h2 className="text-lg font-bold text-navy">Visits, last 14 days</h2><div className="flex gap-8"><Figure value={total} label="Visits" to="/admin/appointments" />{d.patients && <Figure value={d.patients.total.toLocaleString('en-IN')} label={d.patients.month ? `Patients, ${d.patients.month} new` : 'Patients'} to="/admin/patients" />}{d.sessions?.active !== undefined && <Figure value={d.sessions.active} label="Running plans" to="/admin/plans" />}</div></div><Columns data={d.trend} x="day" y="appointments" label="Visits in the last 14 days" empty="No visits in the last 14 days. Each booking adds to this chart." /></section>}</div>}
    {!d.today && !d.sessions && !d.money && <div className="card mt-5"><Nothing title="Welcome" text="Use the menu to open your work." /></div>}</>;
}

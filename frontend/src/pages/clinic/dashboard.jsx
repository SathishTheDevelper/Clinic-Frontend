import { Button } from 'antd';
import { Boxes, CalendarCheck, CalendarPlus, Check, ChevronDown, ChevronRight, CircleAlert, ClipboardList, Globe, IndianRupee, Stethoscope, TimerReset, TrendingDown, TrendingUp, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { compact, dayjs, drName, fullName, money, onPhone, time } from '../../lib/format';
import { useAction, useFetch } from '../../lib/hooks';
import { useCan, useFeature } from '../../lib/store';
import { Card, ErrorBox, Face, Loading, Nothing, Status } from '../../ui/basics';
import { Columns } from '../../ui/Columns';
import { Needs } from '../../ui/Needs';
import { Ring } from '../../ui/Ring';
import { DaySky, STATES } from './DaySky';

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
const STEP = { Pending: ['Confirmed', 'Confirm'], Confirmed: ['Checked In', 'Check in'], Rescheduled: ['Checked In', 'Check in'], 'Checked In': ['In Consultation', 'Start'], 'In Consultation': ['Completed', 'Complete'] };

/** The numbers of the clinic. Each colour is the colour of that part of the menu. */
const TONES = { money: ['#e2f3ea', '#0c553d', '#1b7f5c'], clinic: ['#dcf1f0', '#06494b', '#0b817e'], medical: ['#e0eef7', '#0b4a6b', '#17709c'], treat: ['#e7e9f7', '#333f7a', '#5361ab'] };
function Tile({ to, tone, icon: Icon, value, label, note, now, before, than }) {
  const [bg, ink, solid] = TONES[tone]; const move = before > 0 && now !== undefined ? Math.round(((now - before) / before) * 100) : null; const Arrow = move < 0 ? TrendingDown : TrendingUp;
  return <Link to={to} className="group flex min-w-0 flex-col rounded-[18px] p-4 transition-shadow hover:shadow-lift sm:p-5" style={{ background: bg, color: ink }}><span className="flex items-start justify-between gap-2"><b className="num text-[28px] leading-none font-bold tracking-tight sm:text-[36px]">{value}</b><span className="grid size-10 shrink-0 place-items-center rounded-full text-white sm:size-11" style={{ background: solid }}><Icon size={20} aria-hidden="true" /></span></span>
    <span className="mt-2 font-semibold">{label}</span><span className="num mt-0.5 text-[13px] leading-snug text-balance">{move === null ? note : <><Arrow size={15} className="mr-1 inline align-[-3px]" aria-hidden="true" />{move === 0 ? 'Same as' : `${Math.abs(move).toLocaleString('en-IN')}% ${move < 0 ? 'less' : 'more'} than`} {than}</>}</span></Link>;
}
function Tiles({ d }) {
  const sum = (l) => l.reduce((n, r) => n + r.appointments, 0);
  const list = [d.money && { to: '/admin/payments', tone: 'money', icon: IndianRupee, value: compact(d.money.month), label: 'Collected this month', note: `${money(d.money.today)} today`, now: d.money.month, before: d.money.lastMonth, than: 'last month by this day' },
    d.trend && { to: '/admin/appointments', tone: 'clinic', icon: CalendarCheck, value: sum(d.trend.slice(-7)), label: 'Visits in the last 7 days', note: 'Counted with today', now: sum(d.trend.slice(-7)), before: sum(d.trend.slice(0, 7)), than: 'the 7 days before' },
    d.patients && { to: '/admin/patients', tone: 'medical', icon: Users, value: d.patients.total.toLocaleString('en-IN'), label: 'Patients', note: d.patients.month ? `${d.patients.month.toLocaleString('en-IN')} new this month` : 'No new patient this month' },
    d.sessions?.active !== undefined && { to: '/admin/plans', tone: 'treat', icon: ClipboardList, value: d.sessions.active.toLocaleString('en-IN'), label: 'Treatment plans running', note: d.sessions.active ? 'See every plan' : 'Start one from a patient' }].filter(Boolean);
  if (!list.length) return null;
  return <div className={`mt-4 grid grid-cols-2 gap-3 sm:gap-4 ${['', 'grid-cols-1!', '', 'lg:grid-cols-3', 'xl:grid-cols-4'][list.length]}`}>{list.map((t) => <Tile key={t.label} {...t} />)}</div>;
}
/** First steps of a new clinic. The card leaves when all are done. */
function Setup({ s }) {
  const has = useFeature(); const steps = [['doctors', 'Add a doctor', Stethoscope, '/admin/doctors'], ['patients', 'Add a patient', UserPlus, '/admin/patients?new=1'], ['appointments', 'Book a visit', CalendarCheck, '/admin/appointments?new=1'], ['staff', 'Add your team', Users, '/admin/staff'], has('website') && ['website', 'Open your website', Globe, '/admin/website']].filter(Boolean);
  const done = steps.filter(([k]) => s[k]).length; if (done === steps.length) return null; const next = steps.find(([k]) => !s[k])[0];
  return <section className="card mt-4 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-[18px] p-4 sm:px-5"><div className="flex items-center gap-3.5"><Ring parts={[[done || 0.01, '#16a6a0'], [steps.length - done, '#dbe4ea']]} size={58} width={13}><b className="num text-sm text-navy">{done}/{steps.length}</b></Ring><div><h2 className="font-bold text-navy">Get your clinic ready</h2><p className="text-[13px] text-muted">{plural(steps.length - done, 'step')} left</p></div></div>
    <ol className="flex min-w-0 flex-1 flex-wrap gap-1 xl:justify-end">{steps.map(([k, title, Icon, to]) => <li key={k}><Link to={to} className={`flex min-h-11 items-center gap-1.5 rounded-full text-sm font-semibold transition-colors ${s[k] ? 'px-2.5 text-muted hover:bg-canvas' : k === next ? 'px-4 bg-teal-ink text-white! hover:bg-[#085e5b]' : 'px-4 bg-navy-soft text-navy hover:bg-[#d7e4ec]'}`}>{s[k] ? <Check size={17} strokeWidth={2.6} className="text-[#1b7f5c]" aria-label="Done" /> : <Icon size={17} aria-hidden="true" />}{title}{k === next && <ChevronRight size={16} aria-hidden="true" />}</Link></li>)}</ol></section>;
}
/** Seven days from today; a day opens in the calendar. */
function Week({ days }) {
  const max = Math.max(...days.map((x) => x.visits), 1);
  return <ol className="grid grid-cols-7 gap-1 border-b border-line p-2.5 sm:gap-1.5 sm:px-4">{days.map(({ date, visits }, i) => { const d = dayjs(date); return <li key={date}><Link to={`/admin/appointments?date=${date}`} aria-label={`${d.format('dddd D MMMM')}, ${plural(visits, 'visit')}`} className={`num flex h-[74px] flex-col items-center justify-center rounded-xl transition-colors ${i ? 'hover:bg-canvas' : 'bg-teal-soft text-teal-ink hover:bg-[#d3eeec]'}`}><span className={`text-xs ${i ? 'text-muted' : ''}`}>{i ? d.format('ddd') : 'Today'}</span><b className="text-lg leading-6 font-bold">{d.format('D')}</b><span className="mt-0.5 flex h-4 items-center gap-1 text-xs font-semibold text-teal-ink">{visits > 0 && <><i className="h-1.5 rounded-full bg-teal max-sm:hidden" style={{ width: 6 + (visits / max) * 18 }} />{visits}</>}</span></Link></li>; })}</ol>;
}
const Day = ({ at, soft = 'bg-teal-soft text-teal-ink' }) => <span className={`w-12 shrink-0 rounded-xl py-1.5 text-center leading-tight ${soft}`}><b className="num block text-base font-bold">{dayjs(at).format('D')}</b><span className="block text-xs">{dayjs(at).format('MMM')}</span></span>;
/** What patients came for in the last 30 days. */
function Popular({ list }) {
  const max = list[0]?.visits || 1;
  return <Card title="Popular treatments" extra={<span className="text-[13px] text-muted">Visits, last 30 days</span>}>{list.length ? <ol className="grid gap-4">{list.map((t, i) => <li key={t.id}><span className="flex items-baseline justify-between gap-3"><b className="truncate font-semibold">{t.name}</b><span className="num font-bold text-navy">{t.visits}</span></span><span className="mt-1.5 block h-2.5 rounded-full bg-[#eceef8]"><span className="grow-line block h-full rounded-full bg-[#5361ab]" style={{ width: `${(t.visits / max) * 100}%`, animationDelay: `${i * 50}ms` }} /></span></li>)}</ol> : <p className="text-muted">Choose a treatment when you book a visit. The ones patients take most show here.</p>}</Card>;
}
/** Where today's patients are: to come, waiting, with the doctor, done. */
function Flow({ list }) {
  const parts = STATES.map((s) => ({ ...s, n: list.filter((a) => s.of.includes(a.status)).length }));
  return <dl className="grid grid-cols-4 border-b border-line bg-[#fafcfc]">{parts.map((s) => <div key={s.name} className="flex flex-col-reverse items-center py-3 sm:flex-row sm:justify-center sm:gap-2"><dt className="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted sm:order-2 sm:text-[13px]"><i className="size-2.5 shrink-0 rounded-full max-sm:hidden" style={{ background: s.ink }} />{s.name}</dt><dd className="num text-xl leading-tight font-bold text-navy sm:order-1">{s.n}</dd></div>)}</dl>;
}
function Visits({ list: whole, week, next = [], reload }) {
  const [all, setAll] = useState(!onPhone()); const open = whole.filter((a) => !['Completed', 'Cancelled', 'No Show'].includes(a.status)); const list = all || whole.length < 7 ? whole : (open.length ? open : whole).slice(0, 5);
  const can = useCan(); const { run } = useAction(); const [busy, setBusy] = useState(null); const act = async (a, to) => { setBusy(a._id); await run(() => api.post(`/appointments/${a._id}/status`, { status: to }), `${fullName(a.patientId)}: ${to}`); await reload(); setBusy(null); };
  return <Card title="Today’s patients" extra={<Link className="text-sm font-semibold text-teal-ink hover:underline" to="/admin/appointments">Open calendar</Link>} pad={false}>{week && <Week days={week} />}{list.length > 0 && <Flow list={whole} />}{list.length ? <><ul className="divide-y divide-line md:max-h-[520px] md:overflow-y-auto">{list.map((a) => { const step = can('appointments.write') && STEP[a.status]; const off = ['Completed', 'Cancelled', 'No Show'].includes(a.status); const now = ['Checked In', 'In Consultation'].includes(a.status);
    return <li key={a._id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 ${now ? 'bg-[#f1faf9]' : ''}`}><span className={`num w-[68px] shrink-0 text-sm font-bold ${off ? 'text-muted' : 'text-navy'}`}>{time(a.start)}</span><Face name={fullName(a.patientId)} color={a.doctorId?.color} size={38} /><span className="min-w-0 flex-1 basis-36"><Link to={`/admin/patients/${a.patientId?._id}`} className={`block truncate font-semibold hover:text-teal-ink ${off ? 'text-muted' : ''}`}>{fullName(a.patientId)}</Link><span className="block truncate text-[13px] text-muted">{a.treatmentId?.name || a.type}, {drName(a.doctorId?.name)}</span></span>
      <span className="ml-auto flex items-center gap-2.5"><Status value={a.status} />{step && <Button size="small" className="min-w-[84px]" type={now ? 'primary' : 'default'} loading={busy === a._id} disabled={Boolean(busy) && busy !== a._id} onClick={() => act(a, step[0])}>{step[1]}</Button>}</span></li>; })}</ul>{list.length < whole.length && <button type="button" onClick={() => setAll(true)} className="flex h-12 w-full items-center justify-center gap-1.5 border-t border-line font-semibold text-teal-ink">See the full day<ChevronDown size={17} /></button>}</>
    : next.length ? <><p className="px-5 pt-4 text-[13px] text-muted">No visits today. These come next.</p><ul className="divide-y divide-line">{next.map((a) => <li key={a._id}><Link to={`/admin/appointments?date=${dayjs(a.start).format('YYYY-MM-DD')}`} className="flex items-center gap-3.5 px-5 py-3 transition-colors hover:bg-canvas"><Day at={a.start} /><Face name={fullName(a.patientId)} color={a.doctorId?.color} size={38} /><span className="min-w-0 flex-1"><b className="block truncate font-semibold">{fullName(a.patientId)}</b><span className="block truncate text-[13px] text-muted">{a.treatmentId?.name || a.type}, {drName(a.doctorId?.name)}</span></span><span className="num text-sm font-bold whitespace-nowrap text-navy">{time(a.start)}</span></Link></li>)}</ul></>
    : <Nothing title="A free day so far" text="When a visit is booked, the patient shows here and you can check them in with one click.">{can('appointments.write') && <Link to="/admin/appointments?new=1"><Button icon={<CalendarPlus size={16} />}>Book appointment</Button></Link>}</Nothing>}</Card>;
}
/** Only what needs a person now. Zero is not shown. */
function ToDo({ d }) {
  const rows = [d.counts?.pendingOnline > 0 && [CalendarCheck, plural(d.counts.pendingOnline, 'booking') + ' to confirm', 'Patients are waiting for an answer', '/admin/appointments?view=list&status=Pending'], d.followups?.due > 0 && [TimerReset, plural(d.followups.due, 'follow-up') + ' to call', 'Due today or earlier', '/admin/follow-ups'], d.money?.due > 0 && [IndianRupee, `${money(d.money.due)} to collect`, `From ${plural(d.money.dueCount, 'open invoice')}`, '/admin/invoices?status=Unpaid,Partially%20Paid'], d.stock?.low > 0 && [Boxes, `${plural(d.stock.low, 'item')} running low`, 'Order before it runs out', '/admin/inventory?low=true']].filter(Boolean);
  return <Needs rows={rows} clear="No bookings, calls, payments or stock are waiting." />;
}
export function Dashboard() {
  const can = useCan(); const { data: d, error, reload } = useFetch('/reports/dashboard'); const [now, setNow] = useState(() => dayjs());
  useEffect(() => { const t = setInterval(() => { setNow(dayjs()); if (!document.hidden) reload(); }, 60000); return () => clearInterval(t); }, [reload]); // stays right while it is open all day
  if (!d) return error ? <ErrorBox error={error} retry={reload} /> : <Loading />;
  const todo = d.counts || d.followups || d.money || d.stock; const link = 'text-sm font-semibold text-teal-ink hover:underline'; const side = todo || d.sessions;
  return <><DaySky d={d} now={now} />{error && <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-[#fff3df] px-4 py-3 text-sm font-semibold text-[#7d4a00]"><CircleAlert size={18} />These numbers may be old. We could not get new ones. Trying again soon.</p>}<Tiles d={d} />{d.setup && <Setup s={d.setup} />}
    <div className={`mt-4 grid grid-cols-1 items-start gap-4 ${d.today && side ? 'xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]' : ''}`}>{d.today && <div className="grid min-w-0 gap-4"><Visits list={d.today} week={d.week} next={d.next} reload={reload} /></div>}
      {side && <div className={`grid items-start gap-4 ${todo && d.sessions ? `md:grid-cols-2 ${d.today ? 'xl:grid-cols-1' : ''}` : ''}`}>{todo && <ToDo d={d} />}
        {d.sessions && <Card title="Next treatment sessions" extra={<Link className={link} to="/admin/sessions">See all</Link>} pad={false}>{d.sessions.upcoming.length ? <ul className="divide-y divide-line">{d.sessions.upcoming.slice(0, 4).map((s) => <li key={s._id} className="flex items-center gap-3.5 px-5 py-3"><Day at={s.scheduledAt} soft="bg-[#e7e9f7] text-[#333f7a]" /><span className="min-w-0 flex-1"><b className="block truncate font-semibold">{fullName(s.patientId)}</b><span className="block truncate text-[13px] text-muted">{s.treatmentId?.name}, session {s.number}</span></span><span className="num text-[13px] font-semibold whitespace-nowrap">{time(s.scheduledAt)}</span></li>)}</ul>
          : <div className="flex items-center gap-4 p-5"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#e7e9f7] text-[#333f7a]"><ClipboardList size={20} /></span><p><b className="block font-semibold">No sessions planned</b><span className="text-[13px] text-muted">{can('sessions.read', 'plans.write') ? <>They come from a <Link to="/admin/plans" className="font-semibold text-teal-ink hover:underline">treatment plan</Link>.</> : 'Sessions given to you will show here.'}</span></p></div>}</Card>}</div>}</div>
    {(d.collection || d.trend) && <div className={`mt-4 grid grid-cols-1 gap-4 ${d.trend ? 'lg:grid-cols-2' : ''}`}>
      {d.collection && <Card title="Money collected" extra={<Link className={link} to="/admin/payments">Payments</Link>}><Columns data={d.collection} x="month" y="amount" tall={d.popular?.length > 3} show={compact} label="Collected in the last 6 months" empty="Nothing collected in the last 6 months. Each payment you save adds to this chart." /></Card>}
      {d.popular && <Popular list={d.popular} />}
      {d.trend && <div className={d.collection ? 'lg:col-span-2' : ''}><Card title="Visits, last 14 days" extra={<Link className={link} to="/admin/reports">Reports</Link>}><Columns data={d.trend} x="day" y="appointments" label="Visits in the last 14 days" empty="No visits in the last 14 days. Each booking adds to this chart." /></Card></div>}</div>}
    {!d.today && !d.sessions && !d.money && <div className="card mt-4"><Nothing title="Welcome" text="Use the menu to open your work." /></div>}</>;
}

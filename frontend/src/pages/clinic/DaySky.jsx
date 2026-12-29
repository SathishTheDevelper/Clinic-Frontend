import { Tooltip } from 'antd';
import { CalendarPlus, Plus, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { compact, dayjs, drName, fullName, onPhone, time } from '../../lib/format';
import { useCan, useMe } from '../../lib/store';
import { Face } from '../../ui/basics';

/** The four places a patient can be in today. `ring` is seen on the sky, `ink` on white. */
export const STATES = [
  { name: 'To come', of: ['Pending', 'Confirmed', 'Rescheduled'], ring: '#fff', ink: '#8fa6b3' }, { name: 'Waiting', of: ['Checked In'], ring: '#7ff0e6', ink: '#16a6a0' },
  { name: 'With doctor', of: ['In Consultation'], ring: '#ffc65c', ink: '#e09a1f' }, { name: 'Done', of: ['Completed'], ring: 'rgb(255 255 255 / .45)', ink: '#1b7f5c' }];
const stateOf = (a) => STATES.find((s) => s.of.includes(a.status)) || STATES[0];
const hourOf = (d) => dayjs(d).hour() + dayjs(d).minute() / 60;
const hourName = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
const skyOf = (h) => (h < 6 || h >= 19 ? 'night' : h < 10 ? 'morning' : h < 16 ? 'day' : 'evening');

/** "Good morning, Priya". A login still named "Clinic Owner" is greeted with the clinic's name. */
function greeting(me, now) {
  const words = me.user.name.trim().split(/\s+/); const name = /^(clinic|owner|admin)$/i.test(words[0]) ? me.clinic.name : /^dr\.?$/i.test(words[0]) && words[1] ? `Dr. ${words[1]}` : words[0];
  const h = now.hour(); return `${h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'}, ${name}`;
}
const nextVisit = (list) => ['In Consultation', 'Checked In'].map((s) => list.find((a) => a.status === s)).find(Boolean) || list.find((a) => STATES[0].of.includes(a.status));
function when(a, now) {
  if (a.status === 'In Consultation') return 'With the doctor now'; if (a.status === 'Checked In') return 'Waiting now';
  const d = dayjs(a.start); if (!d.isSame(now, 'day')) return d.isSame(now.add(1, 'day'), 'day') ? 'Next visit, tomorrow' : `Next visit, ${d.format('ddd D MMM')}`;
  const m = d.diff(now, 'minute'); return m < 0 ? 'Not checked in yet' : m < 1 ? 'Now' : m < 60 ? `Next, in ${m} min` : 'Next visit';
}
/** Visits close to each other stand on top of each other, up to three high. */
function stack(list, x, room) {
  const ends = []; return list.map((a) => { const at = x(hourOf(a.start)); let n = ends.findIndex((e) => at - e >= room); if (n < 0) n = ends.length < 3 ? ends.length : ends.indexOf(Math.min(...ends)); ends[n] = at; return { a, at, n }; });
}

/** The clinic day as a sky: the sun is the time now, each patient stands at their hour, and a free hour can be booked. */
export function DaySky({ d, now }) {
  const me = useMe(); const can = useCan(); const small = onPhone(); const write = can('appointments.write') && Boolean(d.today) && !small;
  const visits = (d.today || []).filter((a) => !['Cancelled', 'No Show'].includes(a.status)); const done = visits.filter((a) => a.status === 'Completed').length; const left = visits.length - done;
  const from = Math.min(8, ...visits.map((a) => Math.floor(hourOf(a.start)))); const to = Math.max(20, ...visits.map((a) => Math.min(24, Math.ceil(hourOf(a.end)) || 24)));
  const x = (h) => ((h - from) / (to - from)) * 100; const h = hourOf(now); const up = h >= from && h <= to; const at = x(h); const high = 4 * (at / 100) * (1 - at / 100);
  const crowd = small && visits.length > 6; // many faces do not fit on a phone, so they become dots; the list below has the names
  const next = nextVisit(visits) || d.next?.[0]; const hours = Array.from({ length: to - from }, (_, i) => from + i); const free = write && h < to - 1;
  const line = !d.today ? 'Your work for today is below.' : !visits.length ? 'No visits are booked for today.' : left ? `${left} ${left === 1 ? 'visit' : 'visits'} left today, ${done} done.` : visits.length === 1 ? 'Today’s visit is done.' : `All ${visits.length} visits are done. Well done.`;
  return <section className={`day-sky sky-${skyOf(now.hour())} overflow-hidden rounded-[22px] text-white`}>
    <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5 px-5 pt-6 sm:px-8 sm:pt-8"><div className="min-w-0 flex-1 basis-80"><p className="text-[15px] font-medium text-white/85">{now.format('dddd, D MMMM')}</p><h1 className="mt-1 text-[28px] leading-[1.12] font-bold tracking-tight sm:text-[36px]">{greeting(me, now)}</h1>
      <p className="mt-2.5 text-[16px] text-white/90">{line}{d.money?.today > 0 && ` ${compact(d.money.today)} collected today.`}{free && ' Click a free hour below to book it.'}</p>
      <div className="mt-5 flex flex-wrap gap-2.5">{can('appointments.write') && <Link to="/admin/appointments?new=1" className="hero-btn bg-white text-[#06494b]! hover:bg-[#e2f4f3]"><CalendarPlus size={18} />Book appointment</Link>}{can('patients.write') && <Link to="/admin/patients?new=1" className="hero-btn bg-black/22 text-white! hover:bg-black/32"><UserPlus size={18} />Add patient</Link>}</div></div>
      {next && <Link to={`/admin/patients/${next.patientId?._id}`} className="flex w-full items-center gap-3.5 rounded-2xl bg-white p-3.5 pr-5 text-ink! shadow-lift transition-transform hover:-translate-y-0.5 sm:w-auto sm:max-w-[320px]"><Face name={fullName(next.patientId)} color={next.doctorId?.color} size={52} /><span className="min-w-0"><span className="block text-[13px] font-semibold text-teal-ink">{when(next, now)}</span><b className="block truncate text-[17px] leading-snug font-bold text-navy">{fullName(next.patientId)}</b><span className="num block truncate text-[13px] text-muted">{time(next.start)}, {next.treatmentId?.name || next.type}</span></span></Link>}</div>
    <div className="relative mx-5 mt-1 h-[124px] sm:mx-8" role="group" aria-label={`Time now ${time(now)}. ${line}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[92px] w-full overflow-visible" aria-hidden="true"><path d="M0 100Q50 -60 100 100" fill="none" stroke="rgb(255 255 255 / .42)" strokeWidth="1.5" strokeDasharray="2 7" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>
      {up && <span className="sun" style={{ left: `${at}%`, bottom: high * 73.6 }} aria-hidden="true" />}
      {stack(visits, x, small && !crowd ? 11 : 4).map(({ a, at: l, n }) => { const s = stateOf(a); return crowd ? <i key={a._id} className="dot" style={{ left: `${l}%`, bottom: 16 + n * 16, background: s.ring }} aria-hidden="true" /> : <Tooltip key={a._id} title={<>{time(a.start)}, {fullName(a.patientId)}<br />{a.treatmentId?.name || a.type}, {drName(a.doctorId?.name)}<br />{a.status}</>}><Link to={`/admin/patients/${a.patientId?._id}`} aria-label={`${time(a.start)}, ${fullName(a.patientId)}, ${a.status}`} className={`stand ${s.name === 'Done' ? 'is-done' : ''}`} style={{ left: `${l}%`, bottom: 7 + n * 33, '--ring': s.ring }}><Face name={fullName(a.patientId)} size={30} /></Link></Tooltip>; })}</div>
    <div className="ground px-5 sm:px-8"><div className="relative flex h-14">{hours.map((x0, i) => { const past = x0 < Math.ceil(h - 0.01); const name = hourName(x0); const text = <span className={`num text-xs font-semibold whitespace-nowrap ${i % 3 ? 'max-md:hidden' : ''}`}>{name}</span>;
      return !write || past ? <span key={x0} className="flex min-w-0 flex-1 items-center text-white/70">{text}</span> : <Link key={x0} to={`/admin/appointments?new=1&at=${now.startOf('day').hour(x0).format('YYYY-MM-DDTHH:mm')}`} aria-label={`Book at ${name}`} title={`Book at ${name}`} className="hour group"><Plus size={14} strokeWidth={3} className="shrink-0 text-[#7ff0e6] max-lg:hidden" aria-hidden="true" />{text}</Link>; })}
      {up && <span className="num now-tag" style={{ left: `clamp(34px, ${at}%, calc(100% - 34px))` }}>{time(now)}</span>}</div></div></section>;
}

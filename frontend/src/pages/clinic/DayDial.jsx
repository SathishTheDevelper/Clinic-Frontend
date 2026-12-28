import { useState } from 'react';
import { dayjs, fullName, time } from '../../lib/format';

const C = 170; const SWEEP = 135; // degrees each side of the top; the open part is at the bottom, like the C in the logo turned to face down
const at = (r, deg) => { const a = (deg * Math.PI) / 180; return [C + r * Math.sin(a), C - r * Math.cos(a)]; };
const arc = (r, a, b) => { const [x1, y1] = at(r, a); const [x2, y2] = at(r, b); return `M${x1} ${y1}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2} ${y2}`; };
const LANES = [124, 111, 98]; const hourOf = (d) => dayjs(d).hour() + dayjs(d).minute() / 60;
const OPEN = ['Pending', 'Confirmed', 'Rescheduled', 'Checked In'];
const paint = (s) => (s === 'Completed' ? 'rgb(255 255 255 / .38)' : s === 'In Consultation' ? '#ffd27a' : s === 'Checked In' ? '#7ff0e6' : '#fff');

/** Visits that overlap (two doctors at the same time) sit on different lanes. */
function lanes(list) {
  const ends = []; return list.map((a) => { let n = ends.findIndex((e) => e <= +new Date(a.start)); if (n < 0) n = ends.length; ends[n] = +new Date(a.end); return { ...a, lane: Math.min(n, LANES.length - 1) }; });
}
export const nextVisit = (list) => list.find((a) => a.status === 'In Consultation') || list.find((a) => a.status === 'Checked In') || list.find((a) => OPEN.includes(a.status));
function when(a, now) {
  if (a.status === 'Completed') return 'Done'; if (a.status === 'In Consultation') return 'With the doctor'; if (a.status === 'Checked In') return 'Waiting now';
  const m = dayjs(a.start).diff(now, 'minute'); return m < 0 ? 'Was due at' : m < 1 ? 'Now' : m < 60 ? `In ${m} min` : 'Next at';
}

/** The clinic day as a ring: every visit at its hour, the lit part is the time that has passed. */
export function DayDial({ visits, now }) {
  const [over, setOver] = useState(null); const list = lanes(visits); const from = Math.min(8, ...list.map((a) => Math.floor(hourOf(a.start)))); const to = Math.max(20, ...list.map((a) => Math.min(24, Math.ceil(hourOf(a.end)) || 24)));
  const deg = (h) => -SWEEP + ((Math.min(to, Math.max(from, h)) - from) / (to - from)) * SWEEP * 2; const h = hourOf(now); const show = list.find((a) => a._id === over) || nextVisit(list);
  const hours = []; for (let x = from; x <= to; x += to - from > 14 ? 4 : 3) hours.push(x);
  const text = visits.length ? visits.map((a) => `${time(a.start)} ${fullName(a.patientId)}, ${a.status}`).join('; ') : 'No visits booked';
  return <div className="relative mx-auto w-full max-w-[330px]"><svg viewBox="0 0 340 318" role="img" aria-label={`Today: ${text}`} className="block w-full">
    <path d={arc(111, -SWEEP, SWEEP)} fill="none" stroke="rgb(255 255 255 / .13)" strokeWidth="46" strokeLinecap="round" />
    {h > from && <path d={arc(111, -SWEEP, deg(h))} pathLength="1" className="dial-fill" fill="none" stroke="rgb(127 240 230 / .22)" strokeWidth="46" strokeLinecap="round" />}
    {hours.map((x) => { const [tx, ty] = at(153, deg(x)); return <text key={x} x={tx} y={ty + 5} textAnchor="middle" fill="#d5efed" fontSize="14" fontWeight="600">{x % 24 === 0 ? '12' : x > 12 ? x - 12 : x}{x < 12 || x === 24 ? 'a' : 'p'}</text>; })}
    {list.map((a) => { const s = deg(hourOf(a.start)) + 1.4; const e = Math.max(s + 1.5, deg(hourOf(a.end) || 24) - 1.4); return <path key={a._id} d={arc(LANES[a.lane], s, e)} fill="none" stroke={paint(a.status)} strokeWidth={over === a._id ? 13 : 9} strokeLinecap="round" className="cursor-pointer transition-[stroke-width]" onMouseEnter={() => setOver(a._id)} onMouseLeave={() => setOver(null)} onClick={() => setOver(a._id)} />; })}
    {h >= from && h <= to && <g transform={`rotate(${deg(h)} ${C} ${C})`}><line x1={C} x2={C} y1={C - 137} y2={C - 84} stroke="#ffd27a" strokeWidth="2.5" strokeLinecap="round" /><circle cx={C} cy={C - 137} r="6" fill="#ffd27a" stroke="#06595c" strokeWidth="3" /></g>}
  </svg>
    <div className="absolute inset-x-0 top-[53.5%] mx-auto flex w-[43%] -translate-y-1/2 flex-col items-center text-center">{show ? <><span className="text-[13px] font-medium text-[#c9ecea]">{when(show, now)}</span><b className="num text-[26px] leading-tight font-bold tracking-tight whitespace-nowrap">{time(show.start)}</b><span className="mt-0.5 line-clamp-2 text-[14px] leading-tight font-semibold">{fullName(show.patientId)}</span></>
      : <><b className="num text-[26px] leading-tight font-bold tracking-tight whitespace-nowrap">{time(now)}</b><span className="mt-1 text-[13px] leading-snug text-[#d5efed]">{visits.length ? 'All visits are done' : 'No visits yet'}</span></>}</div></div>;
}

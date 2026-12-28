import { Boxes, CalendarDays, CircleDollarSign, HandCoins, Package, Scissors, Sparkles, Stethoscope, TimerReset, TrendingUp, Users, Wallet } from 'lucide-react';
import { dayjs, money } from '../../lib/format';

/** What each report answers, in the words of a clinic owner. `lead` starts the summary; the number comes first. */
export const GUIDE = {
  collection: { group: 'Money', icon: HandCoins, about: 'Money you received from patients, after refunds.', lead: 'was received from patients' },
  revenue: { group: 'Money', icon: TrendingUp, about: 'The total of the invoices you made. Some may not be paid yet.', lead: 'was billed to patients' },
  outstanding: { group: 'Money', icon: CircleDollarSign, about: 'Money that patients still have to pay you.', lead: 'is still to be paid by patients' },
  expenses: { group: 'Money', icon: Wallet, about: 'What the clinic spent, and on what.', lead: 'was spent by the clinic' },
  patients: { group: 'Patients and visits', icon: Users, about: 'New patients, and how they found you.', lead: ['new patient was added', 'new patients were added'] },
  appointments: { group: 'Patients and visits', icon: CalendarDays, about: 'How many were booked, who came, and your busiest days.', lead: ['appointment', 'appointments'] },
  followups: { group: 'Patients and visits', icon: TimerReset, about: 'Patients you planned to call or see again.', lead: ['follow-up was due', 'follow-ups were due'] },
  doctors: { group: 'Patients and visits', icon: Stethoscope, about: 'The work done by each doctor.', lead: ['appointment was with your doctors', 'appointments were with your doctors'] },
  hair: { group: 'Treatments and stock', icon: Scissors, about: 'Hair treatment sessions given and plans started.', lead: ['hair session was completed', 'hair sessions were completed'] },
  skin: { group: 'Treatments and stock', icon: Sparkles, about: 'Skin treatment sessions given and plans started.', lead: ['skin session was completed', 'skin sessions were completed'] },
  packages: { group: 'Treatments and stock', icon: Package, about: 'Packages sold, and sessions still to give.', lead: ['package was sold', 'packages were sold'] },
  inventory: { group: 'Treatments and stock', icon: Boxes, about: 'What is in stock, what it is worth, and what to buy.', lead: 'is the value of your stock today' },
};
export const GROUPS = ['Money', 'Patients and visits', 'Treatments and stock'];
export const show = (v, t) => (t === 'money' ? money(v) : t === 'percent' ? `${v || 0}%` : Number(v || 0).toLocaleString('en-IN'));
export const Y = 'YYYY-MM-DD';

/** The choices of time, always counted from today. */
export const TIMES = { today: ['Today', () => [dayjs(), dayjs()]], week: ['Last 7 days', () => [dayjs().subtract(6, 'day'), dayjs()]], month: ['This month', () => [dayjs().startOf('month'), dayjs()]], last: ['Last month', () => [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')]], quarter: ['Last 3 months', () => [dayjs().subtract(2, 'month').startOf('month'), dayjs()]], fy: ['This financial year', () => [dayjs().subtract(3, 'month').startOf('year').add(3, 'month'), dayjs()]] };
export function span(from, to) {
  const a = dayjs(from); const b = dayjs(to); if (a.isSame(b, 'day')) return a.format('D MMM YYYY');
  return `${a.format(a.isSame(b, 'month') ? 'D' : a.isSame(b, 'year') ? 'D MMM' : 'D MMM YYYY')} to ${b.format('D MMM YYYY')}`;
}
/** One number against the earlier dates: words, direction, and whether that is good news. */
export function change(c) {
  if (!c || c.before === undefined) return null; const a = c.value || 0; const b = c.before || 0; const was = show(b, c.type); if (a === b) return { text: 'Same as before', dir: 0, tone: 'flat', was };
  const dir = a > b ? 1 : -1; const tone = c.good === 'none' || !b ? 'flat' : (dir > 0) === (c.good !== 'down') ? 'good' : 'bad'; const pct = b > 0 && c.type !== 'percent' ? Math.round((Math.abs(a - b) / b) * 100) : null;
  return { text: pct && pct <= 300 ? `${pct}% ${dir > 0 ? 'more' : 'less'}` : `Was ${was}`, dir, tone, was, pct };
}
/** Days, weeks or months, so there are never too many columns. Days without work count as 0. */
export function buckets(points, from, to) {
  const a = dayjs(from).startOf('day'); const b = dayjs(to).startOf('day'); const days = b.diff(a, 'day') + 1; const by = days <= 31 ? 'day' : days <= 98 ? 'week' : 'month'; const out = [];
  if (by === 'month') for (let d = a.startOf('month'); !d.isAfter(b); d = d.add(1, 'month')) out.push({ at: d, name: d.format(days > 330 ? 'MMM YY' : 'MMM'), value: 0 });
  else for (let d = a; !d.isAfter(b); d = d.add(by === 'day' ? 1 : 7, 'day')) out.push({ at: d, name: d.format('D MMM'), value: 0 });
  for (const p of points) { const d = dayjs(p.date); const i = by === 'month' ? (d.year() - a.year()) * 12 + d.month() - a.month() : Math.floor(d.diff(a, 'day') / (by === 'day' ? 1 : 7)); if (out[i]) out[i].value += p.value; }
  return { by, list: out };
}
/** The report in two to four short sentences. */
export function words(key, d, from, to) {
  const g = GUIDE[key]; const c = d.cards[0]; if (!g || !c) return []; const n = show(c.value, c.type); const lead = Array.isArray(g.lead) ? g.lead[c.value === 1 ? 0 : 1] : g.lead; const out = [`${c.value ? n : c.type === 'money' ? '₹0' : 'No'} ${lead}${d.previous ? (from === to ? ` on ${span(from, to)}` : ` from ${span(from, to)}`) : ''}.`]; const x = change(c);
  if (x && d.previous && (c.value || c.before)) out.push(!c.before ? `There ${c.type === 'money' ? 'was nothing' : 'were none'} from ${span(d.previous.from, d.previous.to)}.` : x.dir ? `That is ${x.pct && x.pct <= 300 ? `${x.pct}% ` : ''}${x.dir > 0 ? 'more' : 'less'} than ${span(d.previous.from, d.previous.to)}, when it was ${x.was}.` : `That is the same as ${span(d.previous.from, d.previous.to)}.`);
  if (!c.value) return out; if (d.points?.length > 1) { const { by, list } = buckets(d.points, from, to); const best = list.reduce((m, i) => (i.value > m.value ? i : m), list[0]); if (best.value > 0) out.push(`Best ${by}: ${by === 'week' ? 'the week from ' : ''}${best.name}, with ${show(best.value, c.type)}.`); }
  const p = d.parts?.find((i) => !i.ordered && i.items.length > 1); if (p) { const sum = p.items.reduce((m, i) => m + i.value, 0); const top = p.items[0]; const pct = Math.round((top.value / sum) * 100); if (top.name !== 'Not given' && top.value > p.items[1].value) out.push(pct > 50 ? `${p.title}: mostly ${top.name} (${pct}%).` : `${p.title}: ${top.name} is the biggest part (${pct}%).`); }
  return out;
}

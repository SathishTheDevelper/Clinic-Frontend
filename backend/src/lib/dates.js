import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
dayjs.extend(utc); dayjs.extend(timezone);
export { dayjs };
export const TZ = 'Asia/Kolkata';
/** Start and end instants of a clinic-local date range, defaulting to the current month. */
export function range(query, tz = TZ) {
  const valid = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dayjs(v).isValid();
  const from = valid(query.from) ? dayjs.tz(query.from, tz).startOf('day') : dayjs().tz(tz).startOf('month');
  let to = valid(query.to) ? dayjs.tz(query.to, tz).endOf('day') : dayjs().tz(tz).endOf('day');
  if (to.isBefore(from)) to = from.endOf('day');
  return { from: from.toDate(), to: to.toDate() };
}
/**
 * The earlier dates a report is compared with: the same days of last month, or of last year for a long time,
 * and the same number of days just before for any other choice.
 */
export function before({ from, to }, tz = TZ) {
  const a = dayjs(from).tz(tz); const b = dayjs(to).tz(tz); const text = (d) => d.format('YYYY-MM-DD'); const long = (b.year() - a.year()) * 12 + b.month() - a.month() + 1;
  let x; let y;
  if (a.date() === 1 && text(a) !== text(b)) { const n = long > 3 && long <= 12 ? 12 : long; x = a.subtract(n, 'month'); y = b.subtract(n, 'month'); if (b.date() === b.daysInMonth()) y = y.endOf('month'); }
  else { const n = dayjs(text(b)).diff(dayjs(text(a)), 'day') + 1; x = a.subtract(n, 'day'); y = b.subtract(n, 'day'); }
  return range({ from: text(x), to: text(y) }, tz);
}

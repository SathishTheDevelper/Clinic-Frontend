import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
dayjs.extend(relativeTime);
export { dayjs };
export const money = (p) => `₹${((p || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: Math.round(p || 0) % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const compact = (p) => { const n = (p || 0) / 100; const a = Math.abs(n); return a >= 1e7 ? `₹${+(n / 1e7).toFixed(1)}Cr` : a >= 1e5 ? `₹${+(n / 1e5).toFixed(1)}L` : a >= 1e3 ? `₹${+(n / 1e3).toFixed(1)}K` : `₹${n}`; };
export const date = (d) => (d ? dayjs(d).format('DD MMM YYYY') : '—'); export const time = (d) => dayjs(d).format('h:mm A'); export const dateTime = (d) => (d ? dayjs(d).format('DD MMM YYYY, h:mm A') : '—');
export const fullName = (p) => (p ? `${p.firstName} ${p.lastName || ''}`.trim() : '—'); export const initials = (s = '') => s.replace(/^dr\.?\s+/i, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const drName = (n) => (n ? (/^dr\.?\s/i.test(n) ? n : `Dr. ${n}`) : '—'); export const age = (d) => (d ? `${dayjs().diff(d, 'year')} yrs` : '');
export const options = (l) => l.map((v) => ({ value: v, label: v }));
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

/** A phone-sized screen. Dates then use the phone's own picker and calendars do not open the keyboard. */
export const onPhone = () => window.matchMedia('(max-width: 767px)').matches;

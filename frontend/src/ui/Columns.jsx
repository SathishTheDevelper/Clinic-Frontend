import { Link } from 'react-router-dom';

/** Columns with their own numbers on top; the last one is now. */
export function Columns({ data, x, y, show = (v) => v, label, empty, tall }) {
  if (!data.some((r) => r[y])) return <p className="rounded-xl bg-canvas px-4 py-5 text-sm text-muted">{empty}</p>;
  const max = Math.max(...data.map((r) => r[y]), 1);
  return <ol className={`flex ${tall ? 'h-60' : 'h-44'} items-end gap-1.5 sm:gap-2`} aria-label={label}>{data.map((r, i) => { const last = i === data.length - 1; return <li key={r[x]} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${r[x]}: ${show(r[y])}`}><span className={`num text-xs font-semibold whitespace-nowrap ${last ? 'text-teal-ink' : 'text-muted'}`}>{r[y] ? show(r[y]) : ''}</span><span className={`grow-bar mt-1 w-full max-w-12 rounded-md ${last ? 'bg-teal' : 'bg-[#bfe0de]'} ${r[y] ? '' : 'bg-line!'}`} style={{ height: r[y] ? `${Math.max(5, (r[y] / max) * 72)}%` : 4, animationDelay: `${i * 25}ms` }} /><span className={`mt-2 text-xs whitespace-nowrap ${last ? 'font-semibold text-ink' : 'text-muted'}`}>{data.length > 8 ? r[x].split(' ')[0] : r[x]}</span></li>; })}</ol>;
}
export const Figure = ({ value, label, to }) => <Link to={to} className="group block"><b className="num block text-[30px] leading-tight font-bold tracking-tight text-navy group-hover:text-teal-ink">{value}</b><span className="text-[13px] text-muted">{label}</span></Link>;

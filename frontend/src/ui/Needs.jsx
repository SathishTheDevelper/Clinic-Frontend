import { Check, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from './basics';

/** Only what needs a person now. Each row is [icon, title, note, address]. */
export function Needs({ rows, clear }) {
  return <Card title="Needs you" pad={false}>{rows.length ? <ul className="p-2">{rows.map(([Icon, t, note, to]) => <li key={t}><Link to={to} className="group flex items-center gap-3.5 rounded-xl p-3 transition-colors hover:bg-canvas"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#fff1d6] text-[#7d4a00]"><Icon size={19} /></span><span className="min-w-0 flex-1"><b className="num block font-semibold">{t}</b><span className="block text-[13px] text-muted">{note}</span></span><ChevronRight size={18} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" /></Link></li>)}</ul>
    : <div className="flex items-center gap-4 p-5"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#e4f5ec] text-[#12633d]"><Check size={22} strokeWidth={2.6} /></span><p><b className="block font-semibold">All clear</b><span className="text-[13px] text-muted">{clear}</span></p></div>}</Card>;
}

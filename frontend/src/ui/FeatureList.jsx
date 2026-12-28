import { Check, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { onPhone } from '../lib/format';

/** What a plan includes. Phones show the first few and open the rest on a tap. */
export function FeatureList({ items, className = '' }) {
  const [all, setAll] = useState(!onPhone() || items.length < 6);
  return <div className={`flex-1 ${className}`}><ul className="space-y-2 text-sm">{(all ? items : items.slice(0, 4)).map((f) => <li key={f} className="flex items-start gap-2"><Check size={16} strokeWidth={2.6} className="mt-0.5 shrink-0 text-teal-ink" aria-hidden="true" />{f}</li>)}</ul>
    {!all && <button type="button" onClick={() => setAll(true)} className="mt-1 flex h-11 items-center gap-1 text-sm font-semibold text-teal-ink">See all {items.length}<ChevronDown size={16} /></button>}</div>;
}

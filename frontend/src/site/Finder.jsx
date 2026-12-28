import { ArrowRight, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { serviceKey, services } from './services';

/** Type a word, get the treatment. Looks in names, services and body areas. */
export function Finder({ data }) {
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const w = q.trim().toLowerCase(); const names = Object.fromEntries(services(data).map((s) => [s.key, s.name]));
  const hit = (t) => { const n = t.name.toLowerCase(); return n.startsWith(w) ? 0 : n.includes(w) ? 1 : `${names[serviceKey(t)] || ''} ${t.category || ''} ${(t.areas || []).join(' ')} ${t.description || ''}`.toLowerCase().includes(w) ? 2 : 9; };
  const found = w.length < 2 ? [] : data.map((t) => [hit(t), t]).filter(([k]) => k < 9).sort((a, b) => a[0] - b[0]).map(([, t]) => t); const show = open && w.length > 1 && data.length > 0; const label = data.length ? `Search ${data.length} treatments` : 'Search treatments';
  /** The list never grows past the bottom of the opening; it scrolls instead. */
  const fit = (el) => { if (el) el.style.maxHeight = `${Math.max(150, el.closest('section').firstElementChild.getBoundingClientRect().bottom - el.parentElement.getBoundingClientRect().bottom - 20)}px`; };
  return <div className="relative mt-6 max-w-[460px]" onFocus={() => setOpen(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
    <Search size={19} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-(--muted)" /><input type="search" aria-label={label} placeholder={label} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} className="min-h-13 w-full rounded-(--rb) border border-(--edge) bg-(--surface) pr-4 pl-12 text-[17px] text-(--ink) outline-none transition placeholder:text-(--muted) focus:border-(--a) focus:ring-3 focus:ring-(--a)/25" />
    <p role="status" className="sr-only">{show ? `${found.length} treatments found` : ''}</p>
    {show && <div ref={fit} className="enter absolute inset-x-0 top-full z-20 mt-2 overflow-y-auto rounded-(--r) border border-(--edge) bg-(--surface) shadow-[0_24px_50px_-20px_rgb(42_27_13/.45)]">{found.length ? <ul>{found.slice(0, 5).map((t) => <li key={t._id} className="border-b border-(--line) last:border-0"><Link to={`/treatments/${t.slug}`} className="group flex min-h-12 items-center justify-between gap-4 px-4 py-2 font-medium text-(--ink) hover:bg-(--a-tint) focus-visible:bg-(--a-tint)">{t.name}<ArrowRight size={17} className="shrink-0 text-(--a-ink) transition group-hover:translate-x-1" /></Link></li>)}</ul> : <p className="px-4 py-4 text-(--body)">No treatment has that name. Try a shorter word, such as acne or hair.</p>}{found.length > 5 && <p className="border-t border-(--line) px-4 py-2.5 text-sm text-(--muted)">{found.length - 5} more. Keep typing to narrow it down.</p>}</div>}</div>;
}

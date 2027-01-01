import { Menu, X } from 'lucide-react';
import { useState } from 'react';

export function Logo({ light }) {
  return <span className="flex items-center gap-2.5"><svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true"><rect width="32" height="32" rx="9" fill={light ? '#0c5a80' : '#033956'} /><path d="M21.5 11.2a7 7 0 1 0 0 9.6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><circle cx="22.6" cy="16" r="2.4" fill="#4fd3cc" /></svg><span className={`text-[19px] font-bold tracking-tight ${light ? 'text-white' : 'text-navy'}`}>ClinicOS</span></span>;
}
/** A value that is still missing in site.config.js. Dashed on purpose, so nobody publishes it by mistake. */
export const Todo = ({ children }) => <span className="inline-block rounded-md border border-dashed border-current px-2 py-0.5 text-[.9em] font-semibold">[{children}]</span>;

const NAV = [['/#day', 'A clinic day'], ['/#website', 'Your website'], ['/#plans', 'Plans'], ['/#questions', 'Questions']];
export function Header() {
  const [open, setOpen] = useState(false); const close = () => setOpen(false);
  return <header className="sticky top-0 z-30 bg-navy text-white" onKeyDown={(e) => e.key === 'Escape' && close()}>
    <div className="wrap flex h-[72px] items-center justify-between gap-6">
      <a href="/" aria-label="ClinicOS home" onClick={close}><Logo light /></a>
      <nav aria-label="Main" className="hidden gap-7 font-medium lg:flex">{NAV.map(([h, t]) => <a key={h} href={h} className="text-white/85 hover:text-white hover:underline hover:underline-offset-8">{t}</a>)}</nav>
      <div className="flex items-center gap-2 sm:gap-3">
        <a href="/login/" className="hidden min-h-11 items-center px-3 font-semibold hover:underline hover:underline-offset-8 sm:inline-flex">Clinic login</a>
        <a href="/#demo" onClick={close} className="btn min-h-11! bg-white px-5! text-navy hover:bg-teal-soft">Book a demo</a>
        <button type="button" className="grid size-11 place-items-center lg:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      </div>
    </div>
    {open && <nav id="menu" aria-label="Menu" className="wrap border-t border-white/15 pt-2 pb-5 lg:hidden">{[...NAV, ['/login/', 'Clinic login']].map(([h, t]) => <a key={h} href={h} onClick={close} className="block py-3 text-lg font-semibold">{t}</a>)}</nav>}
  </header>;
}
export function Footer() {
  return <footer className="bg-navy-deep py-10 text-white/75"><div className="wrap flex flex-wrap items-center justify-between gap-x-8 gap-y-5"><Logo light /><nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-3">{[...NAV, ['/login/', 'Clinic login']].map(([h, t]) => <a key={h} href={h} className="hover:text-white hover:underline">{t}</a>)}</nav><span className="text-sm">© {new Date().getFullYear()} ClinicOS</span></div></footer>;
}

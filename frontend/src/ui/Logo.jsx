export function Logo({ light, small }) {
  return <span className="flex items-center gap-2.5"><svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true"><rect width="32" height="32" rx="9" fill={light ? '#0c5a80' : '#033956'} /><path d="M21.5 11.2a7 7 0 1 0 0 9.6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><circle cx="22.6" cy="16" r="2.4" fill="#4fd3cc" /></svg>{!small && <span className={`text-[19px] font-bold tracking-tight ${light ? 'text-white' : 'text-navy'}`}>ClinicOS</span>}</span>;
}
export const Blank = () => <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading"><span className="size-9 animate-spin rounded-full border-[3px] border-line border-t-teal" /></div>;

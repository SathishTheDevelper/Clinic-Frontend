const C = 60; const R = 50; const SWEEP = 135; // the C of the logo, open at the bottom
const at = (deg) => { const a = (deg * Math.PI) / 180; return `${C + R * Math.sin(a)} ${C - R * Math.cos(a)}`; };
const arc = (a, b) => `M${at(a)}A${R} ${R} 0 ${b - a > 180 ? 1 : 0} 1 ${at(b)}`;
/** The open ring of ClinicOS. Each part is [size, colour]: sessions of a plan, money paid, or one part for a plain ring. */
export function Ring({ parts, size = 120, width = 9, label, children, className = '' }) {
  const list = parts.filter(([n]) => n > 0); const sum = list.reduce((n, [v]) => n + v, 0) || 1; const cap = width * 0.6; const gap = list.length > 1 ? Math.min(cap * 2 + 5, 180 / list.length) : 0; const room = SWEEP * 2 - gap * (list.length - 1); let from = -SWEEP;
  return <span className={`relative grid shrink-0 place-items-center ${className}`} style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}><svg viewBox="0 0 120 120" className="absolute inset-0 size-full" fill="none" strokeWidth={width} strokeLinecap={list.length > 14 ? 'butt' : 'round'} aria-hidden="true">{list.map(([n, color], i) => { const to = from + (n / sum) * room; const d = arc(from, Math.max(to, from + 0.1)); from = to + gap; return <path key={i} d={d} stroke={color} pathLength="1" className="dial-fill" style={{ animationDelay: `${Math.min(i * 40, 400)}ms` }} />; })}</svg><span className="relative grid place-items-center text-center">{children}</span></span>;
}

/** The same eight-petal butterfly as a flat drawing. `flap` makes it move its wings. */
const P = 'M0 0C-.34-.3-.36-.72 0-1C.36-.72.34-.3 0 0Z'; const SIDE = [[24, 1.42, 1], [56, 1.3, 0.82], [99, 0.98, 1], [127, 0.9, 0.78]];
export function Shape({ flap }) {
  return <>{[-1, 1].map((s) => <g key={s} transform={`scale(${s} 1)`}><g className={flap ? 'flap' : ''}>{SIDE.map(([a, l, o], i) => <path key={a} d={P} transform={`rotate(${a}) scale(${l * 0.92} ${l})`} fill={i > 1 ? 'var(--w2, var(--a))' : 'var(--w1, #1c8ba3)'} opacity={o} style={{ mixBlendMode: 'var(--wm, multiply)' }} />)}</g></g>)}<path d="M0-.34C.09-.2.08.2 0 .42C-.08.2-.09-.2 0-.34Z" fill="var(--w3, #7d1f3b)" /><path d="M0-.3C-.04-.6-.2-.8-.36-.8M0-.3C.04-.6.2-.8.36-.8" fill="none" stroke="var(--w3, #7d1f3b)" strokeWidth=".03" strokeLinecap="round" /></>;
}
export const Wings = ({ className = '', flap = true }) => <svg viewBox="-1.5 -1.45 3 2.5" aria-hidden="true" className={className}><Shape flap={flap} /></svg>;

import { lock, outline } from './strandShapes';

const D = [0, 1, 2, 3, 4].map((k) => outline(k)); const FILL = ['var(--f0, color-mix(in srgb, var(--a) 72%, #ffb8e6))', 'var(--f1, var(--a))', 'var(--f1, var(--a))', 'var(--f2, color-mix(in srgb, var(--p) 45%, var(--a)))', 'var(--f3, var(--p))'];
/** The hair and the four petals of the Strands design as a flat drawing. The face is the space between them. */
export const Petals = ({ className = '' }) => <svg viewBox="-.95 -1.1 1.9 2.2" aria-hidden="true" className={className}>{D.map((d, i) => <path key={d} d={d} fill={FILL[i]} />)}</svg>;
const LOCKS = Array.from({ length: 34 }, (_x, i) => lock(i / 33));
/** Long hair lines that sweep out of a corner. */
export const Locks = ({ className = '', box = '-1.7 -1.2 2.2 2.4' }) => <svg viewBox={box} aria-hidden="true" preserveAspectRatio="xMidYMid slice" fill="none" strokeLinecap="round" className={`locks ${className}`}>{LOCKS.map((d, i) => <path key={d} d={d} pathLength="1" stroke={i % 3 ? 'var(--a)' : 'var(--l2, var(--p))'} strokeWidth={i % 4 ? 0.008 : 0.016} opacity={0.35 + (i % 5) * 0.14} style={{ animationDelay: `${(i % 9) * 60}ms` }} />)}</svg>;

import { useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../lib/useFetch';
import { Actions, VisitBand } from './designs';
import { Wrap, useSite } from './ui';
import { clamp, smooth, useStage } from './useStage';

const load = () => import('./skinScene').then((m) => m.createSkin);
/* General facts about skin. The treatments are picked by name from the clinic's own list. */
const LAYERS = [
  { name: 'Outer surface', color: '#f6c3a2', text: 'The part you see and touch. It keeps water in and germs out.', find: /facial|peel|mask|dermaplan|abrasion/i },
  { name: 'Epidermis', color: '#ec8f7c', text: 'New skin cells grow here. So does melanin, which gives skin its colour.', find: /pigment|melan|de tan|bright|phototherapy/i },
  { name: 'Dermis', color: '#d9566a', text: 'Collagen keeps skin firm here. Hair roots and blood vessels run through it.', find: /needling|scar|booster|filler|hair transplant$|laser hair removal$|gfc|prp/i },
  { name: 'Fat layer', color: '#f0b03c', text: 'A soft cushion below the skin. It protects the body and keeps it warm.', find: /coolsculpt|double chin|fat/i },
];
const pick = (l, find) => { const m = l.filter((t) => find.test(t.name)); return [...m.filter((t) => t.description), ...m.filter((t) => !t.description)].slice(0, 5); };

/** Opening of the Layers design: a block of skin that comes apart as you scroll. */
export function LayersHero({ s, still }) {
  const site = useSite(); const { data } = useFetch(still ? null : '/public/treatments'); const lists = useMemo(() => LAYERS.map((l) => pick(data || [], l.find)), [data]); const a = useRef(null); const b = useRef(null); const words = useRef(null); const tour = useRef(null);
  const st = useStage({ still, load, steps: 4, start: 0.95, every: 0.8,
    layout: (at) => { const out = clamp((at - 0.1) / 0.4); words.current.style.opacity = 1 - out; words.current.style.transform = `translateY(${-out * 80}px)`; words.current.inert = out > 0.6; const into = clamp((at - 0.6) / 0.3); tour.current.style.opacity = into; tour.current.inert = into < 0.5; },
    frame: (scene, f) => { const c = st.canvas.current.getBoundingClientRect(); const spot = (el) => { const r = el.getBoundingClientRect(); return [r.left - c.left + r.width / 2, r.top - c.top + r.height / 2, Math.min(r.width, r.height)]; }; const e = smooth((f.at - 0.05) / 0.85); const [p, q] = [spot(a.current), spot(b.current)]; const [x, y, size] = p.map((v, i) => v + (q[i] - v) * e); scene.draw({ x, y, size, open: (f.at - 0.15) / 0.8, turn: f.at * 0.32, step: f.step, dt: f.dt, calm: f.calm, pointer: f.pointer }); } });
  return <><section ref={st.box} className="relative" style={still ? undefined : { height: st.height }}><div className={`overflow-clip ${still ? 'relative h-full min-h-[640px]' : 'sticky top-(--bar) h-[calc(100svh-var(--bar))]'}`} style={{ background: 'radial-gradient(90% 80% at 72% 46%, #f3f4ff, var(--surface) 72%)' }}>
    {!still && <canvas ref={st.canvas} aria-hidden="true" className="absolute inset-0 size-full" />}
    <div ref={words} className="absolute inset-0"><Wrap className="grid h-full gap-x-8 max-lg:grid-rows-[auto_minmax(0,1fr)] max-lg:pt-8 lg:grid-cols-[1.05fr_1fr] lg:items-center"><div className="relative z-10"><h1 className="font-(family-name:--font-head) text-[clamp(2.7rem,6.6vw,6.2rem)] leading-[.94] font-extrabold tracking-[-0.045em] text-balance text-(--head)">{s.title}</h1><p className="mt-5 max-w-[42ch] text-lg leading-relaxed whitespace-pre-line text-(--body)">{s.text}</p><Actions s={s} site={site} className="mt-7" /></div><div ref={a} className="relative h-full lg:h-[min(80svh,720px)]">{still && <Flat />}</div></Wrap></div>
    {!still && <div ref={tour} className="absolute inset-0 opacity-0" inert><Wrap className="grid h-full max-lg:grid-rows-[46%_1fr] lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-10"><div ref={b} className="h-full lg:h-[min(84svh,760px)]" /><div><ol className="flex flex-wrap gap-2 lg:mb-8">{LAYERS.map((l, i) => <li key={l.name}><button type="button" aria-pressed={i === st.step} onClick={() => st.go(i)} aria-label={`Layer ${i + 1}: ${l.name}`} className={`h-11 rounded-full border-2 transition-all duration-500 ${i === st.step ? 'w-20 border-(--p)' : 'w-11 border-transparent'}`} style={{ background: l.color }} /></li>)}</ol>
      <div className="grid">{LAYERS.map((l, i) => <div key={l.name} inert={i !== st.step} className={`col-start-1 row-start-1 transition duration-500 ${i === st.step ? '' : `opacity-0 ${i < st.step ? '-translate-y-10' : 'translate-y-10'}`}`}><h2 className="mt-4 font-(family-name:--font-head) text-[clamp(2.1rem,5vw,4.4rem)] leading-none font-extrabold tracking-[-0.04em] text-(--head)">{l.name}</h2><p className="mt-3 max-w-[38ch] text-lg leading-relaxed text-(--body) lg:mt-5 lg:text-xl">{l.text}</p>{lists[i].length > 0 && <><h3 className="mt-4 font-semibold text-(--head) lg:mt-7">Related treatments here</h3><ul className="mt-2 flex flex-wrap gap-2">{lists[i].map((t, j) => <li key={t._id} className={j > 1 ? 'max-sm:hidden' : ''}><Link to={`/treatments/${t.slug}`} className="inline-flex min-h-10 items-center rounded-full bg-white px-4 text-[15px] font-medium text-(--ink) transition hover:bg-(--p) hover:text-(--on-p)">{t.name}</Link></li>)}</ul></>}</div>)}</div></div></Wrap></div>}
  </div></section>{!still && <VisitBand site={site} />}</>;
}
/** Flat drawing for small previews. */
const Flat = () => <svg viewBox="0 0 400 400" aria-hidden="true" className="absolute inset-0 m-auto h-[82%]">{LAYERS.map((l, i) => { const y = 60 + i * 76; const h = [16, 34, 50, 46][i]; return <g key={l.name}><path d={`M200 ${y}L370 ${y + 58}V${y + 58 + h}L200 ${y + 116 + h}L30 ${y + 58 + h}V${y + 58}Z`} fill={l.color} style={{ filter: 'brightness(.86)' }} /><path d={`M200 ${y}L370 ${y + 58}L200 ${y + 116}L30 ${y + 58}Z`} fill={l.color} /></g>; }).reverse()}{[120, 190, 262].map((x) => <path key={x} d={`M${x} 118C${x} 80 ${x + 8} 50 ${x + 34} 30`} fill="none" stroke="#3a2030" strokeWidth="5" strokeLinecap="round" />)}</svg>;

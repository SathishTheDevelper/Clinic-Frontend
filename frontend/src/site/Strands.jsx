import { ArrowDown, ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../lib/useFetch';
import { Actions, VisitBand } from './designs';
import { best } from './groups';
import { Petals } from './Petals';
import { H2, Wrap, useSite } from './ui';
import { clamp, smooth, useStage } from './useStage';

const START = 1.1; const EVERY = 0.95;
/** The four words under the logo. A treatment belongs to the first one that fits, and a word without treatments is left out. */
const WORDS = [['laser', 'Laser', 'Laser sessions, planned by area and skin type.', (t) => /laser/i.test(`${t.category} ${t.name}`)], ['nail', 'Nail', 'Care for nail infections and nails that change in colour or shape.', (t) => /\bnails?\b|pedicure|manicure/i.test(`${t.category} ${t.name}`)], ['hair', 'Hair', 'For hair fall, thinning hair and the scalp.', (t) => t.kind === 'hair'], ['skin', 'Skin', 'The cause comes first, then a plan that suits your skin.', () => true]];
function wordsOf(data) {
  const g = Object.groupBy(data, (t) => WORDS.find((w) => w[3](t))[0]); return ['skin', 'hair', 'nail', 'laser'].filter((k) => g[k]).map((key) => { const [, name, text] = WORDS.find((w) => w[0] === key); return { key, name, text, items: best(g[key], 5), total: g[key].length, to: `/${g[key][0].kind === 'hair' ? 'hair' : 'skin'}-treatments`, dark: key === 'hair' || key === 'laser' }; });
}
const spot = (el, c) => { const r = el.getBoundingClientRect(); return [r.left - c.left + r.width / 2, r.top - c.top + r.height / 2, Math.min(r.width, r.height) / 2.2]; };

/** Opening of the Strands design. Hundreds of strands draw the mark, then turn into a face, long hair, nails and laser light as the visitor scrolls. */
export function StrandsHero({ s, still }) {
  const site = useSite(); const { data } = useFetch(still ? null : '/public/treatments'); const list = useMemo(() => wordsOf(data || []), [data]); const n = list.length; const first = useRef(null); const a = useRef(null); const b = useRef(null); const tour = useRef(null);
  const keys = list.map((g) => g.key).join(); const load = useCallback(() => import('./strandScene').then((m) => m.createStrands(['mark', ...keys.split(',').filter(Boolean)], site.primaryColor || '#4a1650', site.secondaryColor || '#93278f')), [keys, site.primaryColor, site.secondaryColor]);
  const st = useStage({ still, load, steps: n, start: START, every: EVERY,
    layout: (at) => { const out = n ? clamp((at - 0.06) / 0.36) : 0; first.current.style.opacity = 1 - out; first.current.style.transform = `translateY(${-out * 9}vh)`; first.current.inert = out > 0.6; if (!n) return; const into = clamp((at - 0.76) / 0.26); tour.current.style.opacity = into; tour.current.inert = into < 0.5; },
    frame: (scene, f) => { const c = st.canvas.current.getBoundingClientRect(); const e = n ? smooth((f.at - 0.1) / 0.8) : 0; const [p, q] = [spot(a.current, c), spot(n ? b.current : a.current, c)]; if (f.w < 1024) { q[2] *= 0.8; q[1] += q[2] * 0.1; if (f.w < 768) q[0] += q[2] * 0.36; } const [x, y, size] = p.map((v, i) => v + (q[i] - v) * e); let pic = e; for (let i = 1; i < n; i += 1) pic += smooth((f.at - (START + i * EVERY - 0.26)) / 0.42); scene.draw({ x, y, size, pic, dark: f.step >= 0 && list[f.step]?.dark ? 1 : 0, dt: f.dt, calm: f.calm, pointer: f.pointer }); } });
  const now = list[st.step]; const dark = Boolean(now?.dark);
  return <><section ref={st.box} className="relative" style={still ? undefined : { height: st.height }}><div data-word={now?.key} className={`strands-stage overflow-clip ${dark ? 'is-dark' : ''} ${still ? 'relative h-full min-h-[640px]' : 'sticky top-(--bar) h-[calc(100svh-var(--bar))] min-h-[540px]'}`}>
    {!still && <canvas ref={st.canvas} aria-hidden="true" className="absolute inset-0 size-full" />}
    <div ref={first} className="absolute inset-0"><Wrap className="grid h-full max-lg:grid-rows-[minmax(0,1fr)_auto] max-lg:pb-7 max-md:pb-24 lg:grid-cols-[1fr_1.12fr] lg:items-center lg:gap-6"><div ref={a} className="relative h-full max-lg:mt-3 lg:-ml-[2vw] lg:h-[min(84svh,760px)]">{(still || !st.live) && <Petals className={`absolute inset-0 m-auto h-[82%] max-w-full ${still ? '' : 'late'}`} />}</div>
      <div className="relative z-10"><h1 className="font-(family-name:--font-head) text-[clamp(2.5rem,min(5.6vw,10.5svh),5.4rem)] leading-[1.02] text-balance text-(--head)">{s.title}</h1><p className="mt-4 max-w-[42ch] text-lg leading-relaxed whitespace-pre-line text-(--body) lg:mt-7 lg:text-xl">{s.text}</p><div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-2 lg:mt-9"><Actions s={s} site={site} />{n > 0 && <button type="button" onClick={() => st.go(0)} className="inline-flex min-h-12 items-center gap-2 font-semibold text-(--head) underline decoration-(--a) decoration-2 underline-offset-6 max-sm:hidden">See treatments<ArrowDown size={18} /></button>}</div></div></Wrap></div>
    {n > 0 && <div ref={tour} className="absolute inset-0 opacity-0" inert><Wrap className="grid h-full max-lg:grid-rows-[43%_minmax(0,1fr)] max-lg:pb-16 max-md:pb-36 lg:grid-cols-[1.12fr_1fr] lg:items-center lg:gap-14"><div ref={b} className="h-full lg:-ml-[3vw] lg:h-[min(86svh,780px)]" />
      <div className="grid *:col-start-1 *:row-start-1 lg:items-center">{list.map((g, i) => { const on = i === st.step; return <div key={g.key} inert={!on} className={`transition-[opacity,translate] ease-[cubic-bezier(.2,.7,.2,1)] ${on ? 'duration-700' : `pointer-events-none opacity-0 duration-250 ${i < st.step ? '-translate-y-10' : 'translate-y-10'}`}`}><h2 className="font-(family-name:--font-head) text-[clamp(3.4rem,min(9.5vw,17svh),8.6rem)] leading-[.92] text-(--head)">{g.name}</h2><p className="mt-3 max-w-[38ch] text-lg leading-relaxed text-(--body) lg:mt-6 lg:text-xl">{g.text}</p><ul className="mt-3 max-w-md lg:mt-5">{g.items.map((t, j) => <li key={t._id} className={`border-t border-(--edge) ${j > 2 ? 'max-lg:hidden' : ''}`}><Link to={`/treatments/${t.slug}`} className="group flex min-h-11 items-center justify-between gap-3 text-[17px] text-(--ink) hover:underline">{t.name}<ArrowRight size={17} className="shrink-0 opacity-60 transition group-hover:translate-x-1" /></Link></li>)}</ul>{g.total > 3 && <Link to={g.to} className={`mt-3 inline-flex min-h-12 items-center gap-2 font-semibold text-(--head) hover:underline ${g.total > 5 ? '' : 'lg:hidden'}`}>See all {g.total}<ArrowRight size={18} /></Link>}</div>; })}</div></Wrap>
      <nav aria-label="Treatments" className="absolute inset-x-0 bottom-2 max-md:bottom-20 lg:bottom-5"><Wrap className="flex justify-center gap-1 sm:gap-4 lg:justify-end">{list.map((g, i) => <button key={g.key} type="button" aria-current={i === st.step ? 'true' : undefined} onClick={() => st.go(i)} className={`min-h-12 px-3.5 font-(family-name:--font-head) text-lg text-(--head) underline-offset-8 transition-opacity ${i === st.step ? 'underline decoration-2' : 'opacity-65 hover:opacity-100'}`}>{g.name}</button>)}</Wrap></nav></div>}
  </div></section>{!still && data && n > 0 && <ul className="sr-only">{list.map((g) => <li key={g.key}>{g.name}: {g.items.map((t) => t.name).join(', ')}</li>)}</ul>}{!still && <VisitBand site={site} />}</>;
}

const W = 1180; const N = 240; const TONE = ['color-mix(in srgb, var(--a) 62%, #ffc4ea)', 'var(--a)', 'var(--p)'];
/** One of three strands of a plait. Each strand crosses over the next, so the line is cut into parts, back parts first. */
const plait = (() => { const turns = 5.5; const parts = []; for (let k = 0; k < 3; k += 1) { const at = (i) => { const w = (i / N) * turns * Math.PI * 2 + (k * Math.PI * 2) / 3; const ease = Math.min(1, i / 26, (N - i) / 26); return [(i / N) * W, 62 + 34 * Math.sin(w) * (0.35 + 0.65 * ease), Math.sin(2 * w)]; }; for (let i = 0; i < N; i += 4) { const l = Array.from({ length: 6 }, (_x, j) => at(Math.min(N, i + j))); parts.push({ k, z: at(i + 2)[2], d: `M${l.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}` }); } } return parts.sort((x, y) => x.z - y.z); })();
/** Key points along a plait that closes as the section scrolls by. */
export function Plait({ s, still }) {
  const box = useRef(null); const cut = useRef(null);
  useEffect(() => {
    const put = (k) => cut.current?.setAttribute('width', W * k); if (still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { put(1); return undefined; } let raf = 0; const run = () => { raf = 0; const r = box.current.getBoundingClientRect(); put(clamp((window.innerHeight * 0.95 - r.top) / (window.innerHeight * 0.62))); }; const kick = () => { raf ||= requestAnimationFrame(run); };
    run(); window.addEventListener('scroll', kick, { passive: true }); window.addEventListener('resize', kick); return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', kick); window.removeEventListener('resize', kick); };
  }, [still]);
  return <section ref={box} className="overflow-clip bg-(--tint) py-16 sm:py-24"><Wrap><H2>{s.title}</H2><svg viewBox={`0 0 ${W} 124`} aria-hidden="true" preserveAspectRatio="xMinYMid slice" className="mt-8 h-20 w-full sm:h-28"><clipPath id="plait-cut"><rect ref={cut} width="0" height="124" /></clipPath><g clipPath="url(#plait-cut)" fill="none" strokeLinejoin="round">{plait.map((p) => <g key={p.d}><path d={p.d} stroke="var(--tint)" strokeWidth="27" /><path d={p.d} stroke={TONE[p.k]} strokeWidth="21" /></g>)}</g></svg>
    <ol className="mt-8 grid gap-9 md:auto-cols-fr md:grid-flow-col md:gap-10">{s.items.map((i, k) => <li key={k}><h3 className="font-(family-name:--font-head) text-[1.75rem] leading-tight text-(--head)">{i.title}</h3><p className="mt-2 max-w-[36ch] text-[17px] text-(--body)">{i.text}</p></li>)}</ol></Wrap></section>;
}

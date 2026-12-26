import { ArrowRight } from 'lucide-react';
import { useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../lib/useFetch';
import { Actions, VisitBand } from './designs';
import { anchor, best, group } from './groups';
import { useSite } from './ui';
import { clamp, smooth, useStage } from './useStage';

/** Opening of the Silk design: silk moves behind the words, then tall panels, one for each treatment group, slide past sideways. */
export function SilkHero({ s, still }) {
  const site = useSite(); const { data } = useFetch(still ? null : '/public/treatments'); const groups = useMemo(() => (data ? group(data).slice(0, 6) : []), [data]); const gold = site.secondaryColor; const load = useCallback(() => import('./silkScene').then((m) => m.createSilk(gold)), [gold]); const words = useRef(null); const rail = useRef(null); const every = 0.75; const start = 0.9; const n = groups.length;
  const slide = (at) => { const el = rail.current; if (!el) return; const w = el.parentElement.clientWidth; const into = smooth((at - 0.25) / 0.65); const go = clamp((at - start) / Math.max(0.01, n * every - 0.35)); el.style.transform = `translate3d(${(1 - into) * w - go * Math.max(0, el.scrollWidth - w)}px,0,0)`; el.inert = into < 0.5; };
  const st = useStage({ still, load, steps: n, start, every,
    layout: (at) => { const out = clamp((at - 0.08) / 0.5); words.current.style.opacity = 1 - out; words.current.style.transform = `translateX(${-out * 18}vw)`; words.current.inert = out > 0.6; if (!st.live) slide(at); }, frame: (scene, f) => { slide(f.at); scene.draw({ ...f, dim: 0.3 * smooth((f.at - 0.3) / 0.6) }); } });
  return <><section ref={st.box} className="relative" style={still ? undefined : { height: st.height }}><div className={`overflow-clip bg-(--p) text-(--ink) ${still ? 'relative h-full min-h-[640px]' : 'sticky top-(--bar) h-[calc(100svh-var(--bar))]'}`} style={{ backgroundImage: 'repeating-linear-gradient(112deg, #05261d 0, #146b50 9%, #5d8a5c 11%, #0f5a43 14%, #05261d 24%)' }}>
    {!still && <canvas ref={st.canvas} aria-hidden="true" className={`absolute inset-0 size-full transition-opacity duration-1000 ${st.live ? '' : 'opacity-0'}`} />}
    <div ref={words} className="absolute inset-0 flex flex-col justify-end bg-linear-to-t from-[#04211a] via-[#04211a]/45 to-transparent px-5 pb-20 sm:px-10 lg:px-14 lg:pb-16"><h1 className="max-w-[13ch] font-(family-name:--font-head) text-[clamp(3rem,9.2vw,9.4rem)] leading-[.92] tracking-[-0.03em] text-balance text-(--head)">{s.title}</h1><div className="mt-7 flex flex-wrap items-end justify-between gap-x-14 gap-y-6 lg:mt-9"><p className="max-w-[44ch] text-lg leading-relaxed whitespace-pre-line text-(--ink)">{s.text}</p><Actions s={s} site={site} /></div></div>
    {!still && <ul ref={rail} className="absolute inset-y-0 left-0 flex w-max items-stretch gap-4 px-5 pt-5 pb-20 sm:gap-6 sm:px-10 sm:pt-10 lg:px-14" style={{ transform: 'translate3d(100vw,0,0)' }}>{groups.map(([name, l], i) => <li key={name} className={`flex w-[82vw] flex-col p-6 sm:w-[460px] sm:p-9 ${i % 2 ? 'bg-(--a) text-(--on-a)' : 'bg-[#f3ead6] text-[#0a2a21]'}`}><p className="num font-(family-name:--font-head) text-[clamp(4.5rem,15svh,9rem)] leading-[.8]">{l.length}</p><h2 className="mt-5 font-(family-name:--font-head) text-[clamp(1.7rem,3vw,2.7rem)] leading-[1.04] tracking-[-0.015em]">{name}</h2><ul className="mt-auto pt-5">{best(l, 6).map((t, j) => <li key={t._id} className={`border-t border-current/25 ${j > 3 ? '[@media(max-height:760px)]:hidden' : ''}`}><Link to={`/treatments/${t.slug}`} className="flex min-h-10 items-center text-[17px] hover:underline">{t.name}</Link></li>)}</ul><Link to={`/${l[0].kind}-treatments#${anchor(name)}`} className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold hover:underline">See all {l.length}<ArrowRight size={18} /></Link></li>)}</ul>}
  </div></section>{!still && <VisitBand site={site} />}</>;
}

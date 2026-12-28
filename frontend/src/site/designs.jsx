import { ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../lib/useFetch';
import { QuickBook } from './Booking';
import { FaceMap } from './FaceMap';
import { AREA } from './themes';
import { Btn, Wrap, useSite } from './ui';

const call = (p) => `tel:${p.replace(/\s/g, '')}`;
export const Actions = ({ s, site, className = '' }) => <div className={`flex flex-wrap gap-3 ${className}`}>{s.buttonText && <Btn to={s.buttonLink || '/book'}>{s.buttonText}</Btn>}{site.phone && <Btn ghost to={call(site.phone)}>Call {site.phone}</Btn>}</div>;
/** Free times next to the address and hours. Used by the designs whose banner has no booking card. */
export function VisitBand({ site }) {
  if (!site.booking.open && !site.address) return null;
  return <section className="py-14 sm:py-20"><Wrap className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1fr_420px] lg:gap-20"><div className="io"><h2 className="font-(family-name:--font-head) text-[clamp(1.7rem,3.2vw,2.5rem)] leading-[1.12] font-bold tracking-[-0.02em] text-(--head)">Visit {site.name}</h2><dl className="mt-7 divide-y divide-(--line) border-y border-(--line)">{[['Address', site.address], ['Open', site.hours], ['Phone', site.phone]].filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid gap-1 py-4 sm:grid-cols-[110px_1fr]"><dt className="font-semibold text-(--muted)">{k}</dt><dd className="max-w-[46ch] whitespace-pre-line text-(--ink)">{v}</dd></div>)}</dl></div>{site.booking.open && <div className="io rounded-(--r) border border-(--line)"><QuickBook /></div>}</Wrap></section>;
}

const HEAD = ['scalp', 'forehead', 'eyes', 'nose', 'face', 'lips', 'chin', 'jaw', 'neck'];
export function useAreas(data) {
  const [area, setArea] = useState('face'); const by = useMemo(() => { const m = {}; (data || []).forEach((t) => (t.areas || []).forEach((a) => { (m[a] ||= []).push(t); })); return m; }, [data]); const has = Object.keys(AREA).filter((a) => by[a]?.length); return { by, has, setArea, now: by[area] ? area : has[0] };
}
export function AreaPanel({ m: { by, has, now, setArea }, label }) {
  const list = by[now] || []; const Chip = ({ a }) => <button type="button" aria-pressed={a === now} onClick={() => setArea(a)} className={`min-h-10 shrink-0 rounded-(--rb) border px-3.5 text-[15px] font-medium transition ${a === now ? 'border-(--a) bg-(--a) text-(--on-a)' : 'border-current/25 hover:border-current'}`}>{AREA[a]}</button>;
  return <div className="pt-8 pb-12 lg:pt-10 lg:pb-16"><p className="font-semibold">{label}</p><div className="mt-3 flex flex-wrap gap-2">{[...HEAD, ...Object.keys(AREA).filter((a) => !HEAD.includes(a))].filter((a) => has.includes(a)).map((a) => <Chip key={a} a={a} />)}</div>
      <div className="mt-6 min-h-[172px] border-t border-current/20 pt-4" aria-live="polite"><p className="font-(family-name:--font-head) text-xl font-semibold">{AREA[now]}, {list.length} {list.length === 1 ? 'treatment' : 'treatments'}</p><ul key={now} className="enter mt-2 grid gap-x-8 sm:grid-cols-2">{list.slice(0, 6).map((t) => <li key={t._id}><Link to={`/treatments/${t.slug}`} className="inline-flex min-h-9 items-center underline decoration-current/30 underline-offset-4 hover:decoration-(--a)">{t.name}</Link></li>)}</ul>{list.length > 6 && <Link to={`/${list[0].kind}-treatments?area=${now}`} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-(--a)">See all {list.length}<ArrowRight size={17} /></Link>}</div></div>;
}
export function AtlasHero({ s, still }) {
  const site = useSite(); const { data } = useFetch(still ? null : '/public/treatments'); const m = useAreas(data);
  return <><section className="relative isolate overflow-hidden bg-(--p) text-(--on-p)" style={{ '--face': 'color-mix(in srgb, var(--a) 78%, white)', '--face-hot': '#ffffff' }}><Wrap className={`grid grid-cols-1 gap-x-12 lg:grid-cols-[1fr_minmax(420px,520px)] ${still ? 'items-center' : ''}`}>
    <div className="pt-12 sm:pt-16 lg:pt-20"><h1 className="font-(family-name:--font-head) text-[clamp(2.5rem,5.6vw,4.6rem)] leading-[.98] font-bold tracking-[-0.035em] text-balance">{s.title}</h1><p className="mt-5 max-w-[46ch] text-lg leading-relaxed whitespace-pre-line opacity-85">{s.text}</p><Actions s={s} site={site} className="mt-8" /></div>
    <div className="relative -mx-5 h-[430px] sm:mx-0 sm:h-[540px] lg:row-span-2 lg:h-[680px]"><FaceMap area={m.now} onPick={(a) => m.by[a] && m.setArea(a)} still={still} className="absolute inset-0 size-full touch-pan-y" /></div>
    {m.has.length > 0 && <AreaPanel m={m} label="Choose an area on the face, or here" />}
  </Wrap></section>{!still && <VisitBand site={site} />}</>;
}

const DROPS = [[6, 16, 150, 11, 14, -30], [80, 8, 210, 14, -20, 26], [90, 58, 96, 9, -12, -34], [15, 66, 104, 10, 22, 22], [27, 6, 46, 7, -8, 30], [70, 72, 60, 8, 14, -26], [3, 47, 38, 6, 10, -22], [62, 5, 34, 7, 8, 20]];
const Drop = ({ d: [x, y, w, t, dx, dy], still }) => <span aria-hidden="true" className={`absolute -z-10 rounded-full ${still ? '' : 'drift'} ${w > 90 ? 'max-sm:scale-50' : ''}`} style={{ left: `${x}%`, top: `${y}%`, width: w, height: w * 1.04, '--dt': `${t}s`, '--dx': `${dx}px`, '--dy': `${dy}px`, borderRadius: '52% 48% 47% 53% / 55% 52% 48% 45%', background: `radial-gradient(circle at 32% 24%, #fff 0 5%, rgb(255 255 255 / .75) 9%, transparent 26%), radial-gradient(circle at 72% 82%, rgb(255 255 255 / .85), transparent 34%), radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--a) 22%, transparent) 20%, color-mix(in srgb, var(--a) 62%, white) 78%, color-mix(in srgb, var(--a) 88%, white))`, boxShadow: `inset 0 0 ${w / 6}px rgb(255 255 255 / .7), 0 ${w / 5}px ${w / 3}px -${w / 7}px color-mix(in srgb, var(--p) 34%, transparent)` }} />;
export function GlowHero({ s, still }) {
  const site = useSite(); const img = s.image || site.banner;
  return <section className="relative isolate overflow-hidden text-(--ink)" style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--a) 26%, white), color-mix(in srgb, var(--a) 7%, white) 70%, var(--surface))' }}>{DROPS.map((d) => <Drop key={d[0]} d={d} still={still} />)}
    <Wrap className="flex flex-col items-center pt-16 pb-14 text-center sm:pt-24"><h1 className="max-w-[15ch] font-(family-name:--font-head) text-[clamp(2.8rem,7.4vw,6rem)] leading-[.95] font-extrabold tracking-[-0.045em] text-balance text-(--head)">{s.title}</h1><p className="mt-6 max-w-[48ch] text-xl leading-relaxed whitespace-pre-line text-(--body)">{s.text}</p><Actions s={s} site={site} className="mt-8 justify-center" />{img && <img src={img} alt="" className="mt-14 max-h-[460px] w-full rounded-(--r) object-cover" />}{site.booking.open && <div className="mt-14 w-full max-w-[460px] text-left"><QuickBook /></div>}</Wrap></section>;
}

export function NoirHero({ s, still }) {
  const site = useSite(); const img = s.image || site.banner; const h = 'font-(family-name:--font-head) text-[clamp(2.6rem,8.4vw,7.6rem)] leading-[.94] font-extrabold tracking-[-0.045em] text-balance';
  return <section className="relative isolate overflow-hidden bg-(--surface) text-(--ink)">{img && <><img src={img} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-45" /><span className="absolute inset-0 -z-10 bg-linear-to-t from-(--surface) to-transparent" /></>}
    <Wrap className="pt-16 pb-14 sm:pt-24"><div className={`relative ${still ? '' : 'scan'}`}><h1 className={`${h} text-transparent`} style={{ WebkitTextStroke: '1px #565b67' }}>{s.title}</h1><p aria-hidden="true" className={`scan-fill absolute inset-0 ${h}`}>{s.title}</p><span aria-hidden="true" className="scan-line pointer-events-none absolute -top-10 -bottom-10 w-px bg-(--a)" style={{ boxShadow: '0 0 10px 1px var(--a), 0 0 46px 6px color-mix(in srgb, var(--a) 60%, transparent)' }} /></div>
      <div className="mt-14 grid grid-cols-1 items-start gap-12 lg:grid-cols-[1fr_400px] lg:gap-24"><div className="border-t border-(--line) pt-7"><p className="max-w-[46ch] text-xl leading-relaxed whitespace-pre-line text-(--body)">{s.text}</p><Actions s={s} site={site} className="mt-8" /></div>{site.booking.open && <div className="border border-(--line)"><QuickBook /></div>}</div></Wrap></section>;
}

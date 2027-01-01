import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { site } from '../site.config';
import { DESIGNS, MOMENTS, PLANS, QUESTIONS, ROLES, SAFETY, STEPS } from './content';
import { Demo } from './parts/Demo';
import { Footer, Header, Todo } from './parts/Frame';

const Shot = ({ name, alt, w = 1372, h = 989, className = 'shot', eager }) => <img src={`/screens/${name}.webp`} alt={alt} width={w} height={h} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" className={className} />;

function Hero() {
  return <section className="relative isolate overflow-hidden bg-white text-white"><div className="sky absolute inset-x-0 top-0 bottom-[16%] -z-20" />
    <svg viewBox="0 0 1240 360" className="absolute top-16 left-1/2 -z-10 hidden w-[1500px] max-w-none -translate-x-1/2 md:block" aria-hidden="true"><defs><linearGradient id="arc" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="1200" y2="0"><stop offset=".2" stopColor="#fff" stopOpacity=".4" /><stop offset=".28" stopColor="#fff" stopOpacity="0" /><stop offset=".72" stopColor="#fff" stopOpacity="0" /><stop offset=".8" stopColor="#fff" stopOpacity=".4" /></linearGradient></defs><path d="M40 330 Q620 -150 1200 330" fill="none" stroke="url(#arc)" strokeWidth="1.5" strokeDasharray="2 8" strokeLinecap="round" /><g className="sun"><circle r="34" fill="#ffc861" opacity=".18" /><circle r="17" fill="#ffc861" /></g></svg>
    <div className="wrap pt-16 text-center sm:pt-24"><h1 className="mx-auto max-w-[17ch] text-[clamp(2.5rem,6vw,4.75rem)] leading-[1.02] font-bold tracking-[-0.035em]">Your whole clinic day in one system</h1><p className="mx-auto mt-6 max-w-[54ch] text-lg leading-relaxed text-white/90 sm:text-xl">ClinicOS is software for hair and skin clinics: appointments, patient records, treatment packages, billing and your own booking website.</p>
      <div className="mt-9 flex flex-wrap justify-center gap-3"><a href="#demo" className="btn bg-sun text-navy-deep hover:bg-[#ffd685]">Book a demo</a><a href="#day" className="btn border border-white/60 text-white hover:bg-white/10">See a clinic day</a></div>
      <figure className="relative mx-auto mt-14 max-w-[1080px] sm:mt-16"><Shot eager name="dashboard" w={1900} h={1188} alt="ClinicOS dashboard: today’s visits along the day, collection, patients and running treatment plans" className="shot hidden sm:block" /><Shot eager name="phone-dashboard" w={600} h={1298} alt="ClinicOS dashboard on a phone" className="mx-auto w-[74%] rounded-[30px] border-[6px] border-navy-deep sm:absolute sm:-right-4 sm:-bottom-6 sm:w-[19%] sm:rounded-[22px] sm:border-4 xl:-right-14" /></figure>
      <p className="mt-10 text-sm text-muted">Real ClinicOS screens. The clinic and patients in them are examples.</p></div></section>;
}
function Day() {
  return <section id="day" className="daylight pt-20 pb-24 sm:pt-28"><div className="wrap"><h2 className="h2 max-w-[20ch]">One ordinary Monday, from the first visit to the last rupee</h2>
    <ol className="mt-14 sm:mt-20">{MOMENTS.map((m) => <li key={m.time} className="relative grid gap-x-10 gap-y-7 border-l-2 border-sun pb-16 pl-7 last:pb-0 sm:pb-24 sm:pl-10 lg:grid-cols-[1fr_1.45fr] lg:gap-x-16"><span aria-hidden="true" className="absolute top-2 -left-[9px] size-4 rounded-full border-[3px] border-white bg-[#f0a92e]" />
      <div className="lg:sticky lg:top-28 lg:self-start"><p className="text-xl font-bold text-sun-ink tabular-nums">{m.time} {m.half}</p><h3 className="mt-2 text-2xl leading-tight font-bold tracking-tight text-navy sm:text-[1.75rem]">{m.title}</h3><p className="mt-4 text-[1.0625rem] leading-relaxed text-body">{m.text}</p><ul className="mt-5 space-y-2.5">{m.points.map((p) => <li key={p} className="flex gap-3"><Check size={20} className="mt-0.5 shrink-0 text-teal-ink" aria-hidden="true" />{p}</li>)}</ul></div>
      <Shot name={m.image} alt={m.alt} className="shot self-start" /></li>)}</ol></div></section>;
}
function Website() {
  const [on, setOn] = useState(0); const [key, name, about] = DESIGNS[on];
  return <section id="website" className="py-20 sm:py-28"><div className="wrap"><div className="grid gap-x-16 gap-y-5 lg:grid-cols-2 lg:items-end"><h2 className="h2">A website for your clinic that takes bookings</h2><p className="lead">Your doctors, treatments and packages on your own clinic website, with a booking page that shows real free times. Pick one of these designs with us.</p></div>
    <div role="group" aria-label="Website designs" className="mt-10 flex flex-wrap gap-2">{DESIGNS.map(([k, n], i) => <button key={k} type="button" aria-pressed={i === on} onClick={() => setOn(i)} className={`min-h-11 rounded-full px-5 font-semibold transition-colors ${i === on ? 'bg-navy text-white' : 'bg-canvas text-ink hover:bg-teal-soft'}`}>{n}</button>)}</div>
    <div className="relative mt-6 pb-10 sm:pr-[14%]"><figure className="shot overflow-hidden"><Shot key={key} name={`site-${key}`} w={1200} h={750} alt={`Example clinic website in the ${name} design`} className="block aspect-[8/5] h-auto w-full" /><figcaption aria-live="polite" className="border-t border-line px-5 py-4 text-body"><b className="text-navy">{name}.</b> {about}</figcaption></figure><Shot name="phone-booking" w={600} h={1298} alt="Booking page on a phone with doctor, day and free times" className="absolute right-0 bottom-0 hidden w-[21%] rounded-[24px] border-[5px] border-navy-deep sm:block" /></div>
    <p className="mt-6 max-w-[70ch] text-body">With the website builder, part of the Professional plan, you change the words, logo, colours, pictures and blog yourself. Edits stay as a draft until you publish.</p></div></section>;
}
function Team() {
  return <section id="team" className="bg-canvas py-20 sm:py-28"><div className="wrap grid gap-x-20 gap-y-16 lg:grid-cols-[1.35fr_1fr]"><div><h2 className="h2">Everyone sees only what their work needs</h2><dl className="mt-10 divide-y divide-line border-y border-line">{ROLES.map(([r, t]) => <div key={r} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[150px_1fr]"><dt className="font-bold text-navy">{r}</dt><dd className="text-body">{t}</dd></div>)}</dl><p className="mt-5 text-body">You can change these roles or make your own.</p></div>
    <div><h3 className="text-2xl font-bold tracking-tight text-navy lg:mt-3">How patient data is protected</h3><dl className="mt-8 space-y-7">{SAFETY.map(([t, d]) => <div key={t}><dt className="text-lg font-bold">{t}</dt><dd className="mt-1 leading-relaxed text-body">{d}</dd></div>)}</dl></div></div></section>;
}
function Start() {
  return <section id="start" className="py-20 sm:py-28"><div className="wrap"><h2 className="h2">How you get started</h2><ol className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">{STEPS.map(([t, d], i) => <li key={t} className="border-t-2 border-navy pt-5"><span className="text-lg font-bold text-teal-ink" aria-hidden="true">{i + 1}</span><h3 className="mt-1 text-xl font-bold text-navy">{t}</h3><p className="mt-2 leading-relaxed text-body">{d}</p></li>)}</ol></div></section>;
}
function Plans() {
  return <section id="plans" className="bg-canvas py-20 sm:py-28"><div className="wrap"><h2 className="h2">Three plans, each adds to the one before</h2><div className="mt-12 grid overflow-hidden rounded-3xl border border-line bg-white lg:grid-cols-3">{PLANS.map(([k, name, about, list]) => <div key={k} className="flex flex-col border-line p-7 not-first:border-t sm:p-9 lg:not-first:border-t-0 lg:not-first:border-l"><h3 className="text-2xl font-bold text-navy">{name}</h3><p className="mt-3 text-lg font-semibold">{site.prices[k] || <span className="text-sun-ink"><Todo>{name} price</Todo></span>}</p><p className="mt-5 text-body">{about}</p><ul className="mt-4 space-y-2.5">{list.map((f) => <li key={f} className="flex gap-3"><Check size={20} className="mt-0.5 shrink-0 text-teal-ink" aria-hidden="true" />{f}</li>)}</ul></div>)}</div>
    <a href="#demo" className="btn mt-8 bg-navy text-white hover:bg-teal-ink">Ask which plan fits you</a></div></section>;
}
function Questions() {
  return <section id="questions" className="py-20 sm:py-28"><div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.7fr]"><h2 className="h2">Questions clinic owners ask</h2><div className="divide-y divide-line border-y border-line">{QUESTIONS.map(([q, a]) => <details key={q} className="group"><summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-bold text-navy">{q}<Plus size={22} className="shrink-0 text-teal-ink transition-transform group-open:rotate-45" aria-hidden="true" /></summary><p className="max-w-[62ch] pb-6 leading-relaxed text-body">{a}</p></details>)}</div></div></section>;
}
export function Home() { return <><Header /><main><Hero /><Day /><Website /><Team /><Start /><Plans /><Questions /><Demo /></main><Footer /></>; }

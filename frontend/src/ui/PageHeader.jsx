import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Ring } from './Ring';
import { usePage } from './page';

/** Top of every page: where you are, the numbers that matter, and what you can do here. `figures` is a list of [number, words]. */
export function PageHeader({ title, sub, crumbs, children, figures, mark }) {
  const { icon: Icon, tone = 'clinic' } = usePage(); const nums = (figures || []).filter((f) => f && f[0] !== undefined && f[0] !== null);
  return <header className={`band band-${tone} mb-5 rounded-[20px] p-5 text-white sm:px-7 sm:py-6`}>
    {crumbs && <nav aria-label="Back" className="mb-1 sm:mb-3">{crumbs.map(([t, to]) => <Link key={t} to={to} className="-ml-1 inline-flex items-center gap-1 rounded-md py-2 pr-3 text-sm sm:py-0.5 font-semibold text-white/85! hover:text-white!"><ChevronLeft size={17} />{t}</Link>)}</nav>}
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4 sm:gap-y-5"><div className="flex min-w-0 flex-1 basis-full items-center sm:basis-72 gap-4">{mark || (Icon && <Ring parts={[[1, 'rgb(255 255 255 / .34)']]} size={60} width={11} className="max-sm:hidden"><Icon size={23} strokeWidth={1.9} aria-hidden="true" /></Ring>)}
      <div className="min-w-0"><h1 className="text-2xl leading-tight font-bold tracking-tight break-words sm:text-[28px]">{title}</h1>{sub && <p className={`mt-1 max-w-xl text-[15px] text-white/85 ${crumbs ? '' : 'max-sm:hidden'}`}>{sub}</p>}</div></div>
      {nums.length > 0 && <dl className="flex flex-wrap gap-x-8 gap-y-2">{nums.map(([n, words]) => <div key={words} className="flex flex-col-reverse"><dt className="text-[13px] text-white/85">{words}</dt><dd className="num text-[26px] leading-tight font-bold">{n}</dd></div>)}</dl>}
      {children && <div className="band-tools flex flex-wrap items-center gap-2 max-sm:w-full">{children}</div>}</div></header>;
}

import { Badge, Button, Drawer, Dropdown, Popover, Tooltip } from 'antd';
import { Bell, ChevronsLeft, ChevronsRight, ExternalLink, KeyRound, Lock, LogOut, Menu } from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api, prefetch } from '../lib/api';
import { date, dayjs } from '../lib/format';
import { useFetch } from '../lib/hooks';
import '../lib/onlyNumbers';
import { logout, setMenu, toggleSide, useCan, useFeature, useMe } from '../lib/store';
import { Finder } from './Finder';
import { Face, Loading, Logo, Nothing } from './basics';
import { PageContext } from './page';

/** The fourth part of a question says who may ask it. */
const firstData = (i, can) => (typeof i.data === 'function' ? i.data() : i.data || []).filter(([, , , need]) => !need || can(...need));
/** Shortly after log in, get the code and first data of every menu this person may open, one after another so the server is not rushed. */
function useReadyMenus(groups) {
  const can = useCan(); const has = useFeature(); const list = useRef([]); useEffect(() => { list.current = groups.flatMap((g) => g.items).filter((i) => (!i.can || can(...i.can)) && has(i.feature)).map((i) => ({ preload: i.preload, first: () => firstData(i, can) })); });
  useEffect(() => {
    let on = true; if (navigator.connection?.saveData) return undefined;
    const t = setTimeout(async () => { for (const i of list.current) i.preload?.().catch(() => {}); for (const i of list.current) { if (!on) return; await prefetch(i.first(), true); } }, 800);
    return () => { on = false; clearTimeout(t); };
  }, [groups]);
}
function Nav({ groups, mini }) {
  const can = useCan(); const has = useFeature(); const d = useDispatch();
  return <nav aria-label="Main" className="thin-scroll flex-1 overflow-y-auto px-3 pb-6">{groups.map((g) => { const items = g.items.filter((i) => !i.can || can(...i.can)); if (!items.length) return null; return <div key={g.title} className="mt-5 first:mt-1">{!mini && <p className="mb-1.5 px-3 text-xs font-medium text-white/55">{g.title}</p>}{mini && <hr className="mx-3 my-3 border-white/10" />}
    {items.map((i) => { const { to, label, icon: Icon, feature, end } = i; const locked = !has(feature); const ready = () => { i.preload?.(); if (!locked) prefetch(firstData(i, can)); }; return <Tooltip key={to} title={mini ? label : ''} placement="right"><NavLink to={to} end={end} onMouseEnter={ready} onFocus={ready} onTouchStart={ready} onClick={() => d(setMenu(false))} aria-label={label} className={({ isActive }) => `relative mb-0.5 flex h-10 items-center gap-3 rounded-[10px] text-[14px] transition-colors ${mini ? 'justify-center' : 'px-3'} ${isActive ? 'bg-white/12 font-semibold text-white before:absolute before:top-2.5 before:left-0 before:h-5 before:w-[3px] before:rounded-r before:bg-[#4fd3cc]' : 'text-white/75 hover:bg-white/6 hover:text-white'}`}><Icon size={18} strokeWidth={1.8} className="shrink-0" />{!mini && <><span className="flex-1 truncate">{label}</span>{locked && <Lock size={13} className="opacity-60" aria-label="Not in your plan" />}</>}</NavLink></Tooltip>; })}</div>; })}</nav>;
}
function Inbox() {
  const { data, reload } = useFetch('/notifications/inbox'); const go = useNavigate(); useEffect(() => { const t = setInterval(reload, 60000); return () => clearInterval(t); }, [reload]);
  const list = <div className="w-80 max-w-[80vw]"><div className="mb-1 flex items-center justify-between"><b className="text-navy">Notifications</b>{data?.unread > 0 && <Button size="small" type="link" onClick={async () => { await api.post('/notifications/inbox/read').catch(() => {}); reload(); }}>Mark all read</Button>}</div><ul className="max-h-96 overflow-y-auto">{data?.items.length ? data.items.map((n) => <li key={n._id}><button type="button" onClick={() => n.link && go(n.link)} className="w-full border-b border-line py-2.5 text-left hover:bg-canvas"><span className="flex items-center gap-2 text-sm font-semibold">{n.status === 'Unread' && <i className="size-1.5 rounded-full bg-teal" />}{n.subject}</span><span className="block text-[13px] text-muted">{n.body}</span><span className="text-xs text-muted">{dayjs(n.createdAt).fromNow()}</span></button></li>) : <Nothing icon={Bell} title="No notifications" text="New bookings and payments show here." />}</ul></div>;
  return <Popover content={list} trigger="click" placement="bottomRight"><Badge count={data?.unread || 0} size="small" offset={[-6, 6]}><Button type="text" shape="circle" aria-label={`Notifications, ${data?.unread || 0} new`} icon={<Bell size={19} />} /></Badge></Popover>;
}
function PlanNotice() {
  const s = useMe()?.subscription; const can = useCan(); if (!s) return null; const left = dayjs(s.trialEndsAt).diff(dayjs(), 'day'); let t; let bad = false;
  if (!s.usable) { t = 'Your ClinicOS plan has ended. You can see your data, but cannot make changes.'; bad = true; } else if (s.status === 'Past Due') { t = `Your ClinicOS payment is overdue. Please pay before ${date(s.graceEndsAt)}.`; bad = true; } else if (s.status === 'Trial' && left <= 7) t = `Your free trial ends in ${Math.max(0, left)} ${left === 1 ? 'day' : 'days'}.`; if (!t) return null;
  return <div role="status" className={`flex flex-wrap items-center justify-center gap-x-3 px-4 py-2 text-center text-sm font-medium ${bad ? 'bg-[#fdeceb] text-[#8f281e]' : 'bg-teal-soft text-[#075a57]'}`}>{t}{can('subscription.manage') && <NavLink to="/admin/subscription" className="font-bold underline underline-offset-2">See plans</NavLink>}</div>;
}
/** On phones the four most used pages stay under the thumb. */
function ThumbBar({ items, onMenu }) {
  return <nav aria-label="Quick menu" className="fixed inset-x-0 bottom-0 z-10 grid auto-cols-fr grid-flow-col border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">{items.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${isActive ? 'text-teal-ink' : 'text-muted'}`}>{({ isActive }) => <><span className={`grid h-7 w-12 place-items-center rounded-full ${isActive ? 'bg-teal-soft' : ''}`}><Icon size={20} strokeWidth={1.9} /></span><span className="max-w-full truncate">{label}</span></>}</NavLink>)}<button type="button" onClick={onMenu} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-muted"><span className="grid h-7 w-12 place-items-center"><Menu size={20} strokeWidth={1.9} /></span>Menu</button></nav>;
}
export function Shell({ groups, title, site, clinic, quick = [], actions = [], find }) {
  const d = useDispatch(); const { collapsed, menu } = useSelector((s) => s.ui); const me = useMe(); const go = useNavigate(); const { pathname } = useLocation(); const can = useCan(); const has = useFeature();
  const all = groups.flatMap((g) => g.items.map((i) => ({ ...i, tone: g.tone }))); const at = all.filter((i) => pathname.replace(/\/$/, '') === i.to || (i.path && pathname.startsWith(`${i.to}/`))).at(-1); const page = at?.label; const place = useMemo(() => ({ icon: at?.icon, tone: at?.tone }), [at?.icon, at?.tone]);
  const allowed = (i) => (!i.can || can(...i.can)) && has(i.feature); const mine = all.filter(allowed); const thumbs = quick.map((p) => mine.find((i) => i.path === p)).filter(Boolean).slice(0, 4);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]); useEffect(() => { document.title = `${page ? `${page} | ` : ''}${title}`; }, [page, title]);
  useReadyMenus(groups);
  const side = (mini) => <div className="flex h-full flex-col bg-navy text-white"><div className={`flex h-16 shrink-0 items-center ${mini ? 'justify-center' : 'px-6'}`}><Logo light small={mini} /></div>{!mini && <p className="mx-6 mb-2 truncate border-b border-white/10 pb-3 text-[13px] text-white/70">{title}</p>}<Nav groups={groups} mini={mini} /></div>;
  return <PageContext.Provider value={place}><div className="min-h-dvh"><a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3">Skip to content</a>
    <aside className={`fixed inset-y-0 left-0 z-20 hidden transition-[width] duration-200 lg:block ${collapsed ? 'w-[72px]' : 'w-60'}`}>{side(collapsed)}</aside><Drawer placement="left" open={menu} onClose={() => d(setMenu(false))} closable={false} size={264} styles={{ body: { padding: 0 } }}>{side(false)}</Drawer>
    <div className={`transition-[padding] duration-200 ${collapsed ? 'lg:pl-[72px]' : 'lg:pl-60'}`}><header className="sticky top-0 z-10 flex h-16 items-center gap-2 border-b border-line bg-white px-3 sm:px-6"><Button type="text" className="lg:hidden!" aria-label="Open menu" icon={<Menu size={20} />} onClick={() => d(setMenu(true))} /><Button type="text" className="max-lg:hidden!" aria-label={collapsed ? 'Open sidebar' : 'Close sidebar'} icon={collapsed ? <ChevronsRight size={19} /> : <ChevronsLeft size={19} />} onClick={() => d(toggleSide())} /><span className="min-w-0 flex-1 truncate font-semibold text-navy md:hidden">{title}</span><Finder pages={[...actions.filter(allowed), ...mine]} find={find && (!find.can || can(...find.can)) ? find : undefined} /><span className="flex-1 max-md:hidden" />
      {site && <a href={site} target="_blank" rel="noreferrer" className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-teal-ink hover:bg-teal-soft sm:flex">View website<ExternalLink size={14} /></a>}{clinic && <Inbox />}
      <Dropdown trigger={['click']} menu={{ items: [{ key: 'p', icon: <KeyRound size={15} />, label: 'Change password', onClick: () => go('/admin/password') }, { type: 'divider' }, { key: 'o', icon: <LogOut size={15} />, label: 'Log out', onClick: () => d(logout()) }] }}><button type="button" className="ml-1 flex items-center gap-2.5 rounded-xl p-1 pr-2 text-left hover:bg-canvas"><Face name={me.user.name} /><span className="hidden leading-tight sm:block"><span className="block max-w-36 truncate text-sm font-semibold">{me.user.name}</span><span className="block text-xs text-muted">{me.scope === 'platform' ? { super_admin: 'Super Admin', support: 'Support', billing: 'Billing' }[me.user.role] : me.user.role}</span></span></button></Dropdown></header>
      {clinic && <PlanNotice />}<main id="main" className="mx-auto max-w-[1480px] p-4 max-lg:pb-24 sm:p-6"><Suspense fallback={<Loading />}><div key={pathname.split('/').slice(0, 3).join('/')} className="enter"><Outlet /></div></Suspense></main></div><ThumbBar items={thumbs} onMenu={() => d(setMenu(true))} /></div></PageContext.Provider>;
}

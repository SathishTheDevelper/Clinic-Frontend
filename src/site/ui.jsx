import { createContext, use, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { THEME } from './themes';

/** The clinic's public details. The builder's preview gives the same context, so preview and live page match. */
export const SiteContext = createContext(null);
export const useSite = () => use(SiteContext);
const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const darker = (hex, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
const lighter = (hex, k) => `#${[1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, '0'); }).join('')}`;
/** A clinic may choose any two colours. Text colours are worked out so they stay readable, on light and dark designs. */
export function palette(s) {
  const t = THEME[s.theme] || THEME.classic; const p = s.primaryColor || '#033956'; const a = s.secondaryColor || '#16A6A0'; let ink = a; let head = p; const paper = t.paper || '#ffffff'; const top = lum(paper) + 0.05; const base = { ...t.vars, fontFamily: 'var(--font-body)' };
  const on = (c) => (1.05 / (lum(c) + 0.05) >= 4.5 ? '#ffffff' : t.onLight || '#10202b');
  if (t.dark) { for (let k = 0.05; (lum(ink) + 0.05) / 0.056 < 5.5 && k < 1; k += 0.05) ink = lighter(a, k); const panel = lum(p) < 0.02 ? '#1d2027' : p; return { ...base, colorScheme: 'dark', '--p': panel, '--on-p': on(panel), '--sel': a, '--on-sel': on(a), '--a': a, '--on-a': on(a), '--a-ink': ink, '--head': '#f4f3ef', '--tint': t.tintColor || '#17191f', '--a-tint': `color-mix(in srgb, ${a} 16%, ${t.paper || '#0d0e12'})` }; }
  for (let k = 0.95; (lum(ink) + 0.05) * 4.9 > top && k > 0.1; k -= 0.05) ink = darker(a, k); for (let k = 0.95; (lum(head) + 0.05) * 8 > top && k > 0.1; k -= 0.05) head = darker(p, k);
  return { ...base, '--p': p, '--on-p': on(p), '--sel': p, '--on-sel': on(p), '--a': a, '--on-a': on(a), '--a-ink': ink, '--head': head, '--tint': `color-mix(in srgb, ${t.tint === 'a' ? a : p} ${t.tint === 'a' ? 11 : 6}%, ${paper})`, '--a-tint': `color-mix(in srgb, ${a} ${t.tint === 'a' ? 26 : 12}%, ${paper})` };
}
export function useTitle(title, description) { const s = useSite(); useEffect(() => { document.title = title ? `${title} | ${s.name}` : s.seoTitle || `${s.name}, ${s.tagline || 'clinic'}`; let m = document.querySelector('meta[name="description"]'); if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.append(m); } m.content = description || s.seoDescription || s.tagline || s.name; }, [title, description, s]); }
export function Btn({ to, children, ghost, className = '', ...rest }) {
  const c = `inline-flex min-h-12 items-center justify-center gap-2 rounded-(--rb) px-6 font-semibold transition duration-200 active:scale-[.98] disabled:opacity-50 ${ghost ? 'border border-current/25 hover:border-current' : 'bg-(--a) text-(--on-a) hover:brightness-95'} ${className}`;
  if (!to) return <button type="button" className={c} {...rest}>{children}</button>; return /^(https?:|tel:|mailto:|#)/.test(to) ? <a href={to} className={c} {...(to.startsWith('http') && { target: '_blank', rel: 'noreferrer' })}>{children}</a> : <Link to={to} className={c}>{children}</Link>;
}
export const Wrap = ({ children, className = '' }) => <div className={`mx-auto w-full max-w-[1180px] px-5 sm:px-8 ${className}`}>{children}</div>;
export const H2 = ({ children }) => (children ? <h2 className="font-(family-name:--font-head) text-[clamp(1.7rem,3.2vw,2.5rem)] leading-[1.12] font-bold tracking-[-0.02em] text-(--head)">{children}</h2> : null);
export const Text = ({ children, className = '' }) => (children ? <div className={`max-w-[66ch] text-[17px] leading-relaxed whitespace-pre-line text-(--body) ${className}`}>{children}</div> : null);
export const Spinner = () => <div className="grid min-h-64 place-items-center" role="status" aria-label="Loading"><span className="size-8 animate-spin rounded-full border-[3px] border-(--line) border-t-(--a)" /></div>;
export const Empty = ({ children }) => <p className="rounded-2xl bg-(--tint) px-6 py-12 text-center text-(--body)">{children}</p>;

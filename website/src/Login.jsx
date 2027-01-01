import { useState } from 'react';
import { site } from '../site.config';
import { Footer, Header } from './parts/Frame';

const APP = site.appUrl || (import.meta.env.DEV ? 'http://localhost:5300' : '');
/** Same rule as the app: free hosts have one address, so clinics open as /clinic-name there. Otherwise clinic-name.address. */
const PATHS = /\.(run\.app|onrender\.com|netlify\.app|vercel\.app)$/;
const parts = () => { const u = new URL(APP); return { u, host: u.host.replace(/^www\./, ''), byPath: PATHS.test(u.hostname) }; };
const loginUrl = (slug) => { const { u, host, byPath } = parts(); return byPath ? `${u.origin}/${slug}/admin` : `${u.protocol}//${slug}.${host}/admin`; };

export function Login() {
  const [slug, setSlug] = useState(''); const [error, setError] = useState('');
  const { host, byPath } = APP ? parts() : { host: 'clinicos-address' };
  const open = (e) => {
    e.preventDefault(); const s = slug.trim().toLowerCase();
    if (!/^[a-z0-9-]{3,40}$/.test(s)) return setError('Write only the clinic name part: 3 or more small letters, numbers or hyphens.');
    if (!APP) return setError('The app address is not filled in on this website yet (site.config.js, appUrl).');
    window.location.href = loginUrl(s); return undefined;
  };
  return <><Header /><main className="sky grid min-h-[70vh] place-items-center px-5 py-16"><form onSubmit={open} noValidate className="w-full max-w-lg rounded-3xl bg-white p-7 sm:p-10">
    <h1 className="text-3xl font-bold tracking-tight text-navy">Clinic login</h1><p className="mt-3 leading-relaxed text-body">Write your clinic’s name as it is in your ClinicOS address. We open your login page.</p>
    <label htmlFor="slug" className="mt-7 block font-semibold">Clinic address</label>
    <div className="field mt-2 flex items-center focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-sun">{byPath && <span className="shrink-0 text-muted">{host}/</span>}<input id="slug" className="w-full min-w-0 bg-transparent font-semibold outline-none" placeholder="yourclinic" autoCapitalize="none" autoCorrect="off" spellCheck="false" value={slug} onChange={(e) => { setSlug(e.target.value); setError(''); }} aria-invalid={Boolean(error)} aria-describedby={error ? 'slug-error' : undefined} />{!byPath && <span className="shrink-0 text-muted">.{host}</span>}</div>
    {error && <p id="slug-error" role="alert" className="mt-2 text-[#a32d22]">{error}</p>}
    <button type="submit" className="btn mt-6 w-full bg-navy text-white hover:bg-teal-ink">Open my login page</button>
    <p className="mt-6 text-body">New to ClinicOS? <a href="/#demo" className="font-semibold text-teal-ink underline underline-offset-4">Book a demo</a></p>
  </form></main><Footer /></>;
}
export function NotFound() {
  return <><Header /><main className="wrap min-h-[60vh] py-24"><h1 className="h2">This page does not exist</h1><p className="lead mt-4">The link may be old or typed wrong.</p><a href="/" className="btn mt-8 bg-navy text-white hover:bg-teal-ink">Go to the home page</a></main><Footer /></>;
}

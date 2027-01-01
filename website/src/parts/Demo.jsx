import { useState } from 'react';
import { site } from '../../site.config';
import { Todo } from './Frame';

const FIELDS = [['name', 'Your name', { autoComplete: 'name', required: true }], ['clinic', 'Clinic name', { autoComplete: 'organization', required: true }], ['phone', 'Phone number', { type: 'tel', autoComplete: 'tel', required: true, pattern: '[+0-9 \\-]{10,16}', title: 'Write a phone number with at least 10 digits' }], ['city', 'City', { autoComplete: 'address-level2' }]];
const words = (d) => ['Hello, I would like a ClinicOS demo.', '', `Name: ${d.name}`, `Clinic: ${d.clinic}`, `Phone: ${d.phone}`, d.city ? `City: ${d.city}` : undefined, d.note ? `Note: ${d.note}` : undefined].filter((x) => x !== undefined).join('\n');
const WAY = site.demoFormUrl ? 'form' : site.whatsapp ? 'whatsapp' : site.email ? 'email' : null;
const HINT = { form: 'We use these details only to arrange your demo.', whatsapp: 'This opens WhatsApp with your details written. You press send.', email: 'This opens your email app with your details written. You press send.' };

function DemoForm() {
  const [state, setState] = useState('ready');
  const send = async (e) => {
    e.preventDefault(); const form = e.currentTarget; const d = Object.fromEntries(new FormData(form));
    if (!WAY) return setState('off');
    if (WAY === 'whatsapp') { window.open(`https://wa.me/${site.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(words(d))}`, '_blank', 'noopener'); return setState('opened'); }
    if (WAY === 'email') { window.location.href = `mailto:${site.email}?subject=${encodeURIComponent('ClinicOS demo')}&body=${encodeURIComponent(words(d))}`; return setState('opened'); }
    setState('sending');
    try { const r = await fetch(site.demoFormUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(d) }); if (!r.ok) throw new Error(r.status); form.reset(); return setState('sent'); } catch { return setState('failed'); }
  };
  const say = { off: 'This form is not connected yet, so nothing was sent. Add a WhatsApp number, an email or a form address in site.config.js.', opened: WAY === 'email' ? 'Your email app should be open now. Press send there.' : 'WhatsApp should be open now. Press send there.', sent: 'Thank you. We received your request and will call you to fix a time.', failed: 'Your request was not sent. Check your internet and try again.' }[state];
  return <form onSubmit={send} className="rounded-3xl bg-white p-6 text-ink sm:p-9"><div className="grid gap-5 sm:grid-cols-2">{FIELDS.map(([name, label, p]) => <label key={name} className="block font-semibold">{label}{!p.required && <span className="font-normal text-muted"> (optional)</span>}<input name={name} maxLength={100} className="field mt-2 font-normal" {...p} /></label>)}<label className="block font-semibold sm:col-span-2">What would you like to see? <span className="font-normal text-muted">(optional)</span><textarea name="note" rows={3} maxLength={600} className="field mt-2 font-normal" /></label></div>
    <button type="submit" disabled={state === 'sending'} className="btn mt-6 w-full bg-navy text-white hover:bg-teal-ink disabled:opacity-60 sm:w-auto">{state === 'sending' ? 'Sending…' : 'Book a demo'}</button>
    <p role="status" className={`mt-4 ${['off', 'failed'].includes(state) ? 'font-semibold text-[#a32d22]' : 'text-body'}`}>{say || HINT[WAY] || ''}</p></form>;
}
export function Demo() {
  const contacts = [['Phone', site.phone && <a className="underline underline-offset-4" href={`tel:${site.phone.replace(/[^+\d]/g, '')}`}>{site.phone}</a>, 'Phone number'], ['Email', site.email && <a className="underline underline-offset-4" href={`mailto:${site.email}`}>{site.email}</a>, 'Email address'], ['Office', site.address, 'Office address']];
  return <section id="demo" className="bg-navy py-20 text-white sm:py-28"><div className="wrap grid gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-20"><div><h2 className="h2 text-white!">See your own clinic day in ClinicOS</h2><p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-white/85">Tell us about your clinic. We show you a sample clinic on screen and answer your questions.</p>
    <dl className="mt-10 space-y-4 text-lg">{contacts.map(([k, v, todo]) => <div key={k} className="grid grid-cols-[84px_1fr] items-baseline"><dt className="text-white/70">{k}</dt><dd className="font-semibold">{v || <span className="text-sun"><Todo>{todo}</Todo></span>}</dd></div>)}</dl></div><DemoForm /></div></section>;
}

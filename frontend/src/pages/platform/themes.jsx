import { Alert, Button, Checkbox, Select, Switch } from 'antd';
import { Eye } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, clinicUrl } from '../../lib/api';
import { useAction, useFetch } from '../../lib/hooks';
import { useCan } from '../../lib/store';
import { Hero } from '../../site/blocks';
import { loadFonts } from '../../site/themes';
import { SiteContext, palette } from '../../site/ui';
import { FormDrawer } from '../../ui/Form';
import { ErrorBox, Loading, PageHeader } from '../../ui/basics';
import { clinicPick } from './shared';

const preview = (slug, t) => clinicUrl(slug, `/?theme=${t.key}&c=${t.primary.slice(1)}-${t.secondary.slice(1)}`);
/** The real banner of the design, drawn small. */
function Thumb({ t }) {
  const box = useRef(null); const [k, setK] = useState(0); useEffect(() => { const ro = new ResizeObserver(([e]) => setK(e.contentRect.width / 1280)); ro.observe(box.current); return () => ro.disconnect(); }, []);
  const site = { name: 'Your clinic', theme: t.key, primaryColor: t.primary, secondaryColor: t.secondary, social: {}, menu: [], booking: { open: false } };
  return <div ref={box} inert className="relative aspect-[16/9] overflow-hidden border-b border-line" style={{ background: t.primary }}>{k > 0 && <SiteContext value={site}><div style={{ ...palette(site), width: 1280, height: 720, transform: `scale(${k})`, transformOrigin: '0 0' }} className="absolute top-0 left-0 overflow-hidden bg-(--surface) [&>section]:h-full"><Hero still s={{ title: 'Skin and hair care, planned around you', text: 'Meet the doctors, understand your options and start with a clear plan.', buttonText: 'Book an appointment', buttonLink: '#' }} /></div></SiteContext>}</div>;
}
export function ThemePick({ clinic, onDone }) {
  const { data } = useFetch('/superadmin/themes'); const can = useCan(); const { run, busy } = useAction(); const cur = clinic.siteTheme || 'classic'; const [v, setV] = useState(cur); const [colours, setColours] = useState(true); const [all, setAll] = useState(Boolean(clinic.designPicker)); if (!data) return <Loading rows={2} />; const t = data.find((x) => x.key === v);
  return <div className="space-y-3"><Select aria-label="Website theme" className="w-full" value={v} onChange={setV} disabled={!can('clinics.write')} options={data.map((x) => ({ value: x.key, label: x.name, disabled: !x.offered && x.key !== cur }))} /><p className="text-sm text-muted">{t.description}</p><Checkbox checked={colours} onChange={(e) => setColours(e.target.checked)}>Also use this theme’s own colours</Checkbox><Checkbox checked={all} onChange={(e) => setAll(e.target.checked)}>Show buttons for all designs on this website</Checkbox><p className="text-sm text-muted">Use this while the clinic is choosing. Turn it off before the website goes public.</p><div className="flex gap-2"><a href={preview(clinic.slug, t)} target="_blank" rel="noreferrer"><Button icon={<Eye size={15} />}>Preview</Button></a>{can('clinics.write') && <Button type="primary" loading={busy} disabled={v === cur && !colours && all === Boolean(clinic.designPicker)} onClick={async () => { if (await run(() => api.put(`/superadmin/clinics/${clinic._id}/theme`, { theme: v, useColours: colours, designPicker: all }), `${clinic.name} now has the ${t.name} theme`)) onDone(); }}>Save</Button>}</div></div>;
}
export function Themes() {
  const { data, error, reload } = useFetch('/superadmin/themes'); const can = useCan(); const { run, message } = useAction(); const [give, setGive] = useState(null); useEffect(loadFonts, []); if (error) return <ErrorBox error={error} retry={reload} />; if (!data) return <Loading />;
  return <><PageHeader title="Website themes" sub="Choose the design each clinic’s website uses. The clinic keeps its own words, doctors, treatments and pictures." />
    <ul className="grid grid-cols-1 gap-5 lg:grid-cols-2">{data.map((t) => <li key={t.key} className="card flex flex-col overflow-hidden"><Thumb t={t} /><div className="flex flex-1 flex-col p-5"><div className="flex items-start justify-between gap-4"><div><h2 className="text-lg font-bold text-navy">{t.name}</h2><p className="mt-0.5 text-muted">{t.description}</p></div>{can('settings') && <label className="flex shrink-0 items-center gap-2 text-sm font-medium">Offered<Switch size="small" checked={t.offered} disabled={t.key === 'classic'} onChange={async (offered) => { await run(() => api.patch(`/superadmin/themes/${t.key}`, { offered }), 'Saved'); reload(); }} /></label>}</div>
      <p className="mt-4 text-sm">{t.clinics.length ? <><span className="text-muted">Used by </span>{t.clinics.map((c, i) => <span key={c._id}>{i > 0 && ', '}<Link className="font-semibold text-teal-ink hover:underline" to={`/admin/clinics/${c._id}`}>{c.name}</Link></span>)}</> : <span className="text-muted">No clinic uses this yet.</span>}</p>{can('clinics.write') && <div className="mt-auto pt-5"><Button type="primary" disabled={!t.offered} onClick={() => setGive(t)}>Give to a clinic</Button></div>}</div></li>)}</ul>
    <FormDrawer open={give} width={460} title={`Give ${give?.name} to a clinic`} okText="Give theme" onClose={() => setGive(null)} fields={[{ note: <Alert type="info" showIcon title="The clinic’s website changes at once." /> }, { key: 'tenantId', label: 'Clinic', required: true, ...clinicPick }, { key: 'useColours', type: 'check', value: true, label: 'Also use this theme’s own colours' }]} onSubmit={async (v) => { await api.put(`/superadmin/clinics/${v.tenantId}/theme`, { theme: give.key, useColours: Boolean(v.useColours) }); message.success('The website has the new theme'); setGive(null); reload(); }} /></>;
}

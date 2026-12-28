import { Button, Drawer, Grid, Modal, Upload } from 'antd';
import { Check, ChevronRight, House, ImagePlus, Plus, Stethoscope, X } from 'lucide-react';
import { api } from '../../lib/api';
import { money } from '../../lib/format';
import { useAction } from '../../lib/hooks';
import { useCan } from '../../lib/store';
import { TreatmentArt } from '../../ui/TreatmentArt';
import { guideOf } from '../../ui/treatmentGuide';
import { assetUrl } from './shared';

const H = ({ icon: Icon, children }) => <h3 className="mb-2.5 flex items-center gap-2 text-[17px] font-bold text-navy">{Icon && <Icon size={19} className="text-teal-ink" aria-hidden="true" />}{children}</h3>;
const time = (m) => (m >= 120 ? `${m / 60} hours` : `${m} minutes`);
/** The picture of a treatment, its words and its price, big enough to show a patient. `action` is the add button or the count. */
export function TreatmentView({ item, kind, onClose, onPicture, price, action, onAdd }) {
  const wide = Grid.useBreakpoint().lg !== false; const can = useCan(); const { run, busy } = useAction(); if (!item) return null;
  const pack = kind === 'package'; const t = pack ? item.treatmentId || {} : item; const g = guideOf({ name: pack ? `${t.name || ''} ${item.name}` : item.name, kind: t.kind || item.kind, category: item.categoryId?.name }); const photo = assetUrl(t.imageAssetId); const own = t.content?.trim(); const lead = (item.description || t.description || '').trim();
  const net = (item.price || price || 0) - (item.discount || 0); const facts = [pack && ['Sessions', item.totalSessions], pack && net > 0 && ['Each session', money(Math.round(net / item.totalSessions))], !pack && item.price > 0 && item.durationMinutes && ['Time', time(item.durationMinutes)], !pack && item.price > 0 && item.defaultSessions && ['Usual plan', `${item.defaultSessions} ${item.defaultSessions === 1 ? 'visit' : 'sessions'}`], item.taxPercent > 0 && ['GST', `${item.taxPercent}%`]].filter(Boolean);
  const upload = (file) => { run(async () => { const a = await api.upload('/websites/assets', file, { usage: 'Treatment' }); await api.patch(`/treatments/${item._id}`, { imageAssetId: a._id }); onPicture({ ...item, imageAssetId: a._id }); }, 'Picture added. It also shows on your website.'); return false; };
  const art = <TreatmentArt art={g.art} label={`Drawing: how ${item.name} works`} />;
  const picture = <figure className="overflow-hidden bg-canvas lg:rounded-2xl">{photo ? <img src={photo} alt={item.name} className="aspect-video w-full object-cover" /> : art}</figure>;
  const top = <div><p className="text-sm font-semibold text-teal-ink">{pack ? `Package of ${item.totalSessions} sessions` : item.categoryId?.name || 'Treatment'}</p><h2 className="mt-0.5 text-[26px] leading-tight font-bold tracking-tight text-balance break-words text-navy">{item.name}</h2>
    <p className="num mt-2 text-xl font-bold text-navy">{net > 0 ? <>{money(net)}{item.discount > 0 && <s className="ml-2 text-base font-normal text-muted">{money(item.price)}</s>}{!pack && <span className="text-sm font-normal text-muted"> for one session</span>}</> : <span className="text-base font-semibold text-[#8a5200]">Price not saved yet</span>}</p>
    {facts.length > 0 && <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-2">{facts.map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="num font-semibold">{v}</dd></div>)}</dl>}</div>;
  const words = <div className="space-y-7 text-[15px] leading-relaxed">
    <section><H>What it is</H>{lead && <p className="mb-2 text-base font-semibold">{lead}</p>}{own ? <p className="whitespace-pre-wrap">{own}</p> : <p>{g.what}</p>}{photo && <div className="mt-4 overflow-hidden rounded-xl">{art}</div>}</section>
    {!own && g.good.length > 0 && <section><H>People ask for it for</H><ul className="flex flex-wrap gap-2">{g.good.map((x) => <li key={x} className="rounded-full bg-teal-soft px-3.5 py-1.5 text-sm font-semibold text-[#075a57]">{x}</li>)}</ul></section>}
    {!own && <section><H>What happens at the visit</H><ol>{g.steps.map((x, i) => <li key={x} className="relative flex gap-3.5 pb-4 last:pb-0"><span className="num z-[1] grid size-8 shrink-0 place-items-center rounded-full bg-navy text-sm font-bold text-white">{i + 1}</span>{i < g.steps.length - 1 && <span className="absolute top-8 bottom-0 left-[15px] w-0.5 bg-line" />}<span className="pt-1">{x}</span></li>)}</ol></section>}
    <section><H icon={House}>Care at home</H>{t.aftercare?.trim() ? <p className="whitespace-pre-wrap">{t.aftercare}</p> : <ul className="space-y-2">{g.after.map((x) => <li key={x} className="flex gap-2.5"><Check size={18} strokeWidth={2.6} className="mt-1 shrink-0 text-teal-ink" aria-hidden="true" />{x}</li>)}</ul>}</section>
    <section className="rounded-2xl bg-[#fff6e6] p-4 sm:p-5"><H icon={Stethoscope}>Tell the doctor first if</H><ul className="space-y-1.5">{g.tell.map((x) => <li key={x} className="flex gap-2.5"><span className="mt-[11px] size-1.5 shrink-0 rounded-full bg-[#b06a00]" />{x}</li>)}</ul></section>
    <p className="text-[13px] text-muted">{own && t.aftercare ? '' : 'General information. '}Results differ from person to person. The doctor decides if this treatment is right for you.</p>
    {!pack && can('treatments.write') && <Upload accept="image/png,image/jpeg,image/webp" showUploadList={false} beforeUpload={upload}><Button size="small" loading={busy} icon={<ImagePlus size={15} />}>{photo ? 'Change picture' : 'Use your own picture'}</Button></Upload>}</div>;
  const foot = <div className="flex items-center gap-3">{action || <Button block type="primary" size="large" icon={<Plus size={18} />} onClick={onAdd}>Add to the bill</Button>}</div>;
  return wide ? <Modal open onCancel={onClose} centered width={1040} footer={null} closeIcon={<X size={20} />} styles={{ body: { padding: 0 } }}><div className="grid max-h-[84vh] grid-cols-[1.12fr_1fr] gap-8 overflow-y-auto pr-1"><div className="sticky top-0 self-start">{picture}<div className="mt-5">{top}</div><div className="mt-5">{foot}</div></div><div className="pt-1 pr-8 pb-2">{words}</div></div></Modal>
    : <Drawer open placement="bottom" size="94dvh" onClose={onClose} closable={false} title={null} styles={{ section: { borderRadius: '20px 20px 0 0', overflow: 'hidden' }, body: { padding: 0 }, footer: { padding: '12px 16px calc(12px + env(safe-area-inset-bottom))' } }} footer={foot}><button type="button" aria-label="Close" onClick={onClose} className="absolute top-3 right-3 z-[2] grid size-11 place-items-center rounded-full bg-white text-navy shadow-card"><X size={21} /></button>{picture}<div className="space-y-6 p-5">{top}{words}</div></Drawer>;
}
/** The small words on a card that open the view. */
export const ViewLink = () => <span className="mt-0.5 inline-flex items-center text-[13px] font-semibold text-teal-ink">View details<ChevronRight size={15} aria-hidden="true" /></span>;

import { Button, Upload } from 'antd';
import { ImagePlus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { options } from '../../lib/format';
import { useAction } from '../../lib/hooks';

export const assetUrl = (id) => (id ? `/api/v1/public/assets/${id}` : null);
/** Website picture: uploads at once and gives back its id. */
export function Uploader({ usage = 'Content', value, onChange, wide }) {
  const { run, busy } = useAction();
  return <div className="flex flex-wrap items-center gap-3">{value ? <img src={assetUrl(value)} alt="" className={`rounded-xl border border-line bg-canvas object-contain ${wide ? 'h-24 w-44 object-cover' : 'size-20'}`} /> : <span className={`grid place-items-center rounded-xl border border-dashed border-[#b8c6cf] bg-canvas text-muted ${wide ? 'h-24 w-44' : 'size-20'}`}><ImagePlus size={20} /></span>}<div className="flex gap-2"><Upload accept="image/png,image/jpeg,image/webp" showUploadList={false} beforeUpload={(file) => { run(() => api.upload('/websites/assets', file, { usage })).then((a) => a && onChange(a._id)); return false; }}><Button loading={busy}>{value ? 'Change' : 'Upload'}</Button></Upload>{value && <Button aria-label="Remove picture" icon={<Trash2 size={15} />} onClick={() => onChange(null)} />}</div></div>;
}
const S = (key, label, list, half = true) => ({ key: `assessment.${key}`, label, type: 'suggest', options: options(list), half });
export const assessmentFields = {
  hair: [{ section: 'Hair and scalp check' }, S('hairLossType', 'Type of hair loss', ['Androgenetic alopecia', 'Telogen effluvium', 'Alopecia areata', 'Traction alopecia', 'Scarring alopecia', 'Not sure yet']), S('hairLossGrade', 'Grade', ['Norwood I', 'Norwood II', 'Norwood III', 'Norwood III vertex', 'Norwood IV', 'Norwood V', 'Norwood VI', 'Norwood VII', 'Ludwig I', 'Ludwig II', 'Ludwig III']), S('hairDensity', 'Hair density', ['High', 'Medium', 'Low', 'Very low']), S('donorArea', 'Donor area', ['Good', 'Average', 'Poor', 'Not checked']), S('scalpCondition', 'Scalp', ['Normal', 'Oily', 'Dry', 'Inflamed', 'Infected']), S('dandruff', 'Dandruff', ['None', 'Mild', 'Moderate', 'Severe']), { key: 'assessment.scalpNotes', label: 'Other findings', type: 'textarea', rows: 2 }],
  skin: [{ section: 'Skin check' }, S('skinType', 'Skin type (Fitzpatrick)', ['Type I', 'Type II', 'Type III', 'Type IV', 'Type V', 'Type VI']), S('skinConcern', 'Main concern', ['Acne', 'Pigmentation', 'Melasma', 'Scars', 'Fine lines', 'Dull skin', 'Rosacea', 'Eczema', 'Unwanted hair']), S('severity', 'Severity', ['Mild', 'Moderate', 'Severe']), S('affectedArea', 'Area', ['Full face', 'Cheeks', 'Forehead', 'Nose', 'Chin', 'Neck', 'Under eyes', 'Back', 'Body']), { key: 'assessment.lesions', label: 'Lesions seen', half: true }, { key: 'assessment.durationOfProblem', label: 'How long', half: true }, { key: 'assessment.skinNotes', label: 'Other findings', type: 'textarea', rows: 2 }],
};
const NAMES = { hairLossType: 'Type of hair loss', hairLossGrade: 'Grade', hairDensity: 'Hair density', donorArea: 'Donor area', scalpCondition: 'Scalp', dandruff: 'Dandruff', scalpNotes: 'Hair and scalp notes', skinType: 'Skin type', skinConcern: 'Main concern', severity: 'Severity', affectedArea: 'Area', lesions: 'Lesions', skinNotes: 'Skin notes', durationOfProblem: 'How long', previousTreatments: 'Earlier treatments' };
export const Assessment = ({ value }) => { const l = Object.entries(value || {}).filter(([k, v]) => v && NAMES[k]); return l.length ? <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2">{l.map(([k, v]) => <div key={k}><dt className="text-muted">{NAMES[k]}</dt><dd className="font-medium">{v}</dd></div>)}</dl> : null; };

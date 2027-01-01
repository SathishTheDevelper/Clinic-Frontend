import { Alert, Button } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { age, dayjs, fullName, options } from '../../lib/format';
import { useAction, useFetch } from '../../lib/hooks';
import { useCan } from '../../lib/store';
import { FormDrawer } from '../../ui/Form';

export function patientFields(can, isNew, afterPhone) {
  return [{ key: 'firstName', label: 'First name', required: true, half: true, max: 80 }, { key: 'lastName', label: 'Last name', half: true }, { key: 'phone', label: 'Phone', type: 'phone', required: true, half: true }, { key: 'email', label: 'Email', type: 'email', half: true }, afterPhone && { note: afterPhone }, { key: 'dob', label: 'Date of birth', type: 'date', half: true, disabledDate: (d) => d.isAfter(dayjs()) }, { key: 'gender', label: 'Gender', type: 'select', options: options(['Male', 'Female', 'Other']), half: true }, { key: 'address', label: 'Address', type: 'textarea', rows: 2 }, { key: 'city', label: 'City', half: true }, { key: 'pincode', label: 'PIN code', half: true, pattern: [/^\d{6}$/, 'PIN code has 6 digits'] },
    { section: 'Emergency contact' }, { key: 'emergencyContact.name', label: 'Name', half: true }, { key: 'emergencyContact.phone', label: 'Phone', type: 'phone', half: true }, { key: 'emergencyContact.relation', label: 'Relation', half: true },
    ...(can('clinical.write') ? [{ section: 'Medical details' }, { key: 'allergies', label: 'Allergies', type: 'textarea', rows: 2 }, { key: 'medicalHistory', label: 'Medical history', type: 'textarea' }, { key: 'currentMedications', label: 'Current medicines', type: 'textarea', rows: 2 }] : []),
    { section: 'Record' }, isNew ? { key: 'source', label: 'How did they come?', type: 'select', value: 'Walk-in', options: options(['Walk-in', 'Phone', 'Referral', 'Social Media', 'Website', 'Other']), half: true } : { key: 'status', label: 'Status', type: 'select', required: true, options: options(['Active', 'Inactive']), half: true }, isNew && { key: 'consent', type: 'check', label: 'The patient signed the consent to store their personal data' }].filter(Boolean);
}

/** Patients already saved with the number being typed. */
function SamePhone({ phone, useText, onUse }) {
  const [asked, setAsked] = useState('');
  useEffect(() => { const t = setTimeout(() => setAsked((phone || '').replace(/\D/g, '').length >= 10 ? phone.trim() : ''), 350); return () => clearTimeout(t); }, [phone]);
  const { data } = useFetch(asked ? '/patients/same-phone' : null, { phone: asked }, { live: true });
  if (!data?.length) return null;
  return <Alert type="warning" showIcon role="status" title={data.length === 1 ? 'This phone number is already saved' : `${data.length} patients already have this phone number`} description={<><ul className="mt-1 divide-y divide-[#f0dcae]">{data.map((p) => <li key={p._id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5"><span className="min-w-0 flex-1"><b className="block font-semibold break-words">{fullName(p)}</b><span className="text-[13px]">{[p.patientNo, age(p.dob), p.gender, p.status !== 'Active' && p.status].filter(Boolean).join(' · ')}</span></span>{(p.status !== 'Archived' || useText === 'Open') && <Button onClick={() => onUse(p)}>{useText}</Button>}</li>)}</ul><p className="mt-1.5 text-[13px]">Is this a family member? Fill in the form and add them as a new patient.</p></>} />;
}

/** Add a patient. Asks first when the phone number is already in use. `onUse` gets the patient who was saved before. */
export function PatientDrawer({ open, onClose, onAdded, onUse, okText = 'Add patient', useText = 'Open' }) {
  const can = useCan(); const { confirm } = useAction();
  const save = async (v) => {
    try { return await api.post('/patients', { ...v, checkPhone: true }); } catch (e) {
      if (e.code !== 'SAME_PHONE') throw e;
      return await confirm({ title: `Add ${fullName(v)} as a new patient?`, content: `${e.message}. Add a new patient only if this is another person.`, okText: 'Add new patient' }) ? api.post('/patients', v) : null;
    }
  };
  return <FormDrawer open={open} title="Add patient" fields={patientFields(can, true, (v) => <SamePhone phone={v.phone} useText={useText} onUse={onUse} />)} onClose={onClose} okText={okText} onSubmit={async (v) => { const p = await save(v); if (p) onAdded(p); }} />;
}

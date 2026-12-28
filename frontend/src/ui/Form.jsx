import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, AutoComplete, Button, Checkbox, ColorPicker, DatePicker, Drawer, Input, InputNumber, Select, Switch } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../lib/api';
import { dayjs, fullName, onPhone } from '../lib/format';

/** Dropdown that searches on the server. */
export function Remote({ url, params, option, value, onChange, current, placeholder, ...rest }) {
  const [q, setQ] = useState(''); const [list, setList] = useState([]); const [busy, setBusy] = useState(false); const key = JSON.stringify(params || {});
  useEffect(() => { let live = true; const t = setTimeout(async () => { setBusy(true); try { const r = await api.page(url, { ...JSON.parse(key), q, limit: 30 }); if (live) setList(r.items); } catch { if (live) setList([]); } if (live) setBusy(false); }, q ? 250 : 0); return () => { live = false; clearTimeout(t); }; }, [url, key, q]);
  const opts = list.map((r) => ({ value: r._id, label: option(r), row: r })); if (current && value === current._id && !opts.some((o) => o.value === value)) opts.unshift({ value: current._id, label: option(current), row: current });
  return <Select allowClear loading={busy} showSearch={{ filterOption: false, onSearch: setQ, autoClearSearchValue: true }} options={opts} value={value || undefined} onChange={(v, o) => onChange?.(v ?? null, o?.row)} placeholder={placeholder || 'Choose'} notFoundContent={busy ? 'Searching…' : 'No match'} className="w-full" {...rest} />;
}
export const patientOption = (p) => `${fullName(p)} · ${p.patientNo}${p.phone ? ` · ${p.phone}` : ''}`;
export const pick = {
  patient: { type: 'remote', url: '/patients', option: patientOption, placeholder: 'Search name or phone' }, doctor: { type: 'remote', url: '/doctors', params: { active: true }, option: (d) => d.name },
  treatment: { type: 'remote', url: '/treatments', params: { active: true }, option: (t) => t.name }, package: { type: 'remote', url: '/packages', params: { active: true }, option: (p) => `${p.name} · ${p.totalSessions} sessions` },
};
const phoneRule = /^\+?[0-9 ()-]{8,18}$/;
function ruleFor(f) {
  const need = 'Please fill this'; let r;
  if (['number', 'money', 'percent'].includes(f.type)) { r = z.number({ error: need }).min(f.min ?? 0, `Minimum is ${f.min ?? 0}`); if (f.max !== undefined || f.type === 'percent') r = r.max(f.max ?? 100, `Maximum is ${f.max ?? 100}`); return f.required ? r : r.nullish(); }
  if (['switch', 'check'].includes(f.type)) return f.required ? z.literal(true, { error: f.requiredText || need }) : z.boolean().nullish();
  if (['date', 'datetime'].includes(f.type)) { r = z.custom((v) => dayjs.isDayjs(v), need).refine((v) => !f.disabledDate?.(v), 'This date cannot be chosen'); return f.required ? r : r.nullish(); }
  if (['select', 'remote'].includes(f.type)) return z.any().refine((v) => !f.required || (v !== undefined && v !== null && v !== ''), need);
  if (f.type === 'multi') return f.required ? z.array(z.any()).min(1, need) : z.array(z.any()).nullish(); if (f.type === 'custom') return z.any();
  const some = (x) => (f.required ? z.string({ error: need }).trim().min(1, { error: need, abort: true }).pipe(x) : x);
  if (f.type === 'phone') r = z.string().trim().regex(phoneRule, 'Enter a valid phone number'); else if (f.type === 'email') r = z.string().trim().pipe(z.email('Enter a valid email')); else { r = z.string({ error: need }).trim(); if (f.required) r = r.min(1, need); if (f.max) r = r.max(f.max, `Use ${f.max} characters or fewer`); if (f.pattern) r = r.regex(f.pattern[0], f.pattern[1]); }
  return f.required ? some(r) : z.union([z.literal(''), r]).nullish();
}
const get = (o, k) => k.split('.').reduce((x, y) => x?.[y], o); const put = (o, k, v) => { const p = k.split('.'); let x = o; p.slice(0, -1).forEach((y) => { x[y] ??= {}; x = x[y]; }); x[p.at(-1)] = v; };
const toForm = (f, v) => (v === undefined || v === null ? (['switch', 'check'].includes(f.type) ? Boolean(f.value) : f.value ?? (['text', 'textarea', 'phone', 'email', 'password', undefined].includes(f.type) ? '' : null)) : f.type === 'money' ? v / 100 : ['date', 'datetime'].includes(f.type) ? dayjs(v) : ['remote', 'select'].includes(f.type) && typeof v === 'object' && !Array.isArray(v) ? v._id : v);
const fromForm = (f, v) => (v === undefined ? undefined : f.type === 'money' ? (v === null ? undefined : Math.round(v * 100)) : f.type === 'date' ? (v ? v.format('YYYY-MM-DD') : null) : f.type === 'datetime' ? (v ? v.second(0).millisecond(0).toISOString() : null) : ['number', 'percent'].includes(f.type) && v === null ? undefined : typeof v === 'string' ? v.trim() : v);

/** The phone's own date wheel: easier for a finger than a small calendar. */
function PhoneDate({ value, onChange, time, ref: _r, ...p }) { const shape = time ? 'YYYY-MM-DDTHH:mm' : 'YYYY-MM-DD'; return <Input {...p} type={time ? 'datetime-local' : 'date'} value={value ? value.format(shape) : ''} onChange={(e) => { const v = e.target.value; onChange(v ? dayjs(v) : null); }} />; }
function Control({ f, field, values, id }) {
  const p = { id, ...field, placeholder: f.placeholder, disabled: f.disabled }; const { ref: _r, ...n } = p;
  switch (f.type) {
    case 'textarea': return <Input.TextArea {...p} autoSize={{ minRows: f.rows || 3, maxRows: 12 }} />; case 'password': return <Input.Password {...p} autoComplete={f.autoComplete || 'new-password'} />;
    case 'number': return <InputNumber {...p} inputMode="decimal" className="w-full!" min={f.min} max={f.max} step={f.step} suffix={f.suffix} />; case 'percent': return <InputNumber {...p} inputMode="decimal" className="w-full!" suffix="%" />; case 'money': return <InputNumber {...p} inputMode="decimal" className="w-full!" prefix="₹" precision={2} step={100} formatter={(v) => (v === undefined || v === '' ? '' : String(v).replace(/\.00$/, ''))} />;
    case 'date': return onPhone() ? <PhoneDate {...p} /> : <DatePicker {...p} className="w-full" format="DD MMM YYYY" disabledDate={f.disabledDate} />; case 'datetime': return onPhone() ? <PhoneDate {...p} time /> : <DatePicker {...p} className="w-full" format="DD MMM YYYY, h:mm A" showTime={{ minuteStep: 5, format: 'h:mm A', use12Hours: true }} />;
    case 'select': return <Select {...n} allowClear={!f.required} showSearch={{ optionFilterProp: 'label' }} options={typeof f.options === 'function' ? f.options(values) : f.options} placeholder={f.placeholder || 'Choose'} className="w-full" />; case 'multi': return <Select {...n} mode="multiple" options={f.options} className="w-full" />; case 'suggest': return <AutoComplete {...n} value={n.value ?? ''} options={f.options} className="w-full" showSearch={{ filterOption: (i, o) => o.value.toLowerCase().includes(i.toLowerCase()) }} />;
    case 'remote': return <Remote {...n} url={f.url} params={typeof f.params === 'function' ? f.params(values) : f.params} option={f.option} current={f.current} onChange={(v, row) => { field.onChange(v); f.onPick?.(row, values); }} />;
    case 'switch': return <Switch id={id} checked={field.value} onChange={field.onChange} disabled={f.disabled} />; case 'check': return <Checkbox id={id} checked={field.value} onChange={(e) => field.onChange(e.target.checked)}>{f.label}</Checkbox>; case 'color': return <ColorPicker value={field.value || '#033956'} onChangeComplete={(c) => field.onChange(c.toHexString().slice(0, 7))} showText disabledAlpha />;
    case 'custom': return f.render(field, values); case 'email': return <Input {...p} type="email" inputMode="email" />; case 'phone': return <Input {...p} type="tel" inputMode="tel" />; default: return <Input {...p} />;
  }
}
/** React Hook Form + Zod, drawn from a list of fields. Money is typed in rupees and sent in paise. */
export function Form({ fields, initial, onSubmit, okText = 'Save', onCancel, footer = true, sticky, id: fid = 'f', onValues, setRef }) {
  const all = useMemo(() => fields.filter((f) => f && f.key), [fields]); const [err, setErr] = useState('');
  const defaults = useMemo(() => { const o = {}; all.forEach((f) => put(o, f.key, toForm(f, get(initial, f.key)))); return o; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const resolver = useMemo(() => async (v, c, o) => { const shape = {}; all.filter((f) => !f.show || f.show(v)).forEach((f) => put(shape, f.key, ruleFor(f))); const obj = (s) => z.looseObject(Object.fromEntries(Object.entries(s).map(([k, x]) => [k, x instanceof z.ZodType ? x : obj(x)]))); return zodResolver(obj(shape))(v, c, o); }, [all]);
  const { control, handleSubmit, setValue, setError, formState: { errors, isSubmitting } } = useForm({ defaultValues: defaults, resolver, mode: 'onTouched' }); const values = useWatch({ control });
  useEffect(() => { onValues?.(values, setValue); }, [values]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (setRef) setRef.current = setValue; }, [setRef, setValue]);
  const send = handleSubmit(async (v) => { setErr(''); const out = {}; all.filter((f) => !f.show || f.show(v)).forEach((f) => { const x = fromForm(f, get(v, f.key)); if (x !== undefined) put(out, f.key, x); }); try { await onSubmit(out); } catch (e) { setErr(e.message); (e.details || []).forEach?.((d) => { if (all.some((f) => f.key === d.field)) setError(d.field, { message: d.message }); }); } });
  return <form onSubmit={send} noValidate className={sticky ? 'flex min-h-full flex-col' : ''}>
    {err && <Alert type="error" showIcon title={err} className="mb-4!" role="alert" />}
    <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">{fields.filter((f) => f && (!f.show || f.show(values))).map((f, i) => (f.section ? <h3 key={f.section} className={`col-span-full font-semibold text-navy ${i ? 'mt-3 border-t border-line pt-4' : ''}`}>{f.section}{f.text && <span className="block text-sm font-normal text-muted">{f.text}</span>}</h3> : f.note ? <div key={i} className="col-span-full">{typeof f.note === 'function' ? f.note(values) : f.note}</div>
      : <div key={f.key} className={f.half ? '' : 'col-span-full'}>{f.type !== 'check' && f.label && <label htmlFor={`${fid}-${f.key}`} className="mb-1.5 block text-[13px] font-semibold">{f.label}{f.required && <span className="text-[#c43d2f]"> *</span>}</label>}<Controller name={f.key} control={control} render={({ field }) => <Control f={f} field={field} values={values} id={`${fid}-${f.key}`} />} />{get(errors, f.key)?.message ? <p role="alert" className="mt-1 text-[13px] text-[#b5362a]">{get(errors, f.key).message}</p> : f.help && <p className="mt-1 text-[13px] text-muted">{f.help}</p>}</div>))}</div>
    {footer && <div className={sticky ? 'sticky -bottom-6 z-10 -mx-6 mt-auto -mb-6 flex justify-end gap-2 border-t border-line bg-white px-6 py-4 max-sm:pb-[calc(16px+env(safe-area-inset-bottom))] max-sm:[&>button]:h-12 max-sm:[&>button]:flex-1' : 'mt-5 flex justify-end gap-2'} style={sticky && { marginTop: 'auto' }}>{onCancel && <Button onClick={onCancel}>Cancel</Button>}<Button type="primary" htmlType="submit" loading={isSubmitting}>{okText}</Button></div>}
  </form>;
}
export function FormDrawer({ open, title, onClose, width = 560, children, ...form }) {
  return <Drawer open={Boolean(open)} title={title} onClose={onClose} size={Math.min(width, window.innerWidth)} destroyOnHidden mask={{ closable: false }} styles={{ body: { display: 'flex', flexDirection: 'column' } }}>{children}{form.fields && <div className="flex-1 [&>form]:min-h-full"><Form sticky onCancel={onClose} {...form} /></div>}</Drawer>;
}

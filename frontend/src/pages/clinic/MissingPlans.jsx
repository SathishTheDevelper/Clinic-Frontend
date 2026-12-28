import { Button } from 'antd';
import { CalendarCheck, ClipboardPlus, ReceiptIndianRupee } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../lib/api';
import { date, fullName } from '../../lib/format';
import { useAction, useFetch } from '../../lib/hooks';
import { Card } from '../../ui/basics';

/** Treatments that were billed or booked without a plan, so they are missing from the counts. One click adds them. */
export function MissingPlans({ kind, onDone }) {
  const { data, reload } = useFetch('/treatment-plans/missing', kind ? { kind } : {}); const { run, busy, confirm } = useAction(); const [all, setAll] = useState(false); if (!data?.length) return null;
  const send = async (list, skip) => { if (await run(() => api.post('/treatment-plans/missing', { items: list.map(({ type, id }) => ({ type, id })), skip }), skip ? 'Taken off this list' : list.length === 1 ? 'Added to treatment plans' : `${list.length} added to treatment plans`)) { reload(); onDone(); } };
  const skip = async (x) => { if (await confirm({ title: 'Leave this one out?', content: `${x.treatment} for ${fullName(x.patient)} will not be counted in treatment plans. The ${x.type === 'bill' ? 'bill' : 'appointment'} stays as it is.`, okText: 'Leave it out' })) send([x], true); };
  const n = data.length; const shown = all ? data : data.slice(0, 4);
  return <Card className="mb-4" pad={false}><div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-[#fff8ec] px-5 py-4"><div className="min-w-0 flex-1 basis-60"><h2 className="font-bold text-navy">{n === 1 ? '1 treatment is not counted yet' : `${n} treatments are not counted yet`}</h2><p className="text-sm text-muted">They were billed or booked without a treatment plan.</p></div><Button type="primary" icon={<ClipboardPlus size={16} />} loading={busy} onClick={() => send(data)}>{n === 1 ? 'Add to plans' : `Add all ${n} to plans`}</Button></div>
    <ul className="divide-y divide-line">{shown.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-navy-soft text-navy">{x.type === 'bill' ? <ReceiptIndianRupee size={18} aria-hidden="true" /> : <CalendarCheck size={18} aria-hidden="true" />}</span><span className="min-w-0 flex-1 basis-48"><b className="block font-semibold break-words">{fullName(x.patient)}</b><span className="block text-[13px] text-muted">{x.treatment}</span><span className="block text-[13px] text-muted">{x.type === 'bill' ? 'Bill' : 'Visit'} {x.no}, {date(x.date)}{x.status ? `, ${x.status}` : ''}</span></span><span className="flex gap-2 max-sm:w-full max-sm:pl-14"><Button disabled={busy} onClick={() => send([x])}>Add</Button><Button type="text" disabled={busy} onClick={() => skip(x)}>Not needed</Button></span></li>)}</ul>
    {n > 4 && <button type="button" onClick={() => setAll(!all)} className="min-h-11 w-full border-t border-line text-sm font-semibold text-teal-ink">{all ? 'Show fewer' : `Show all ${n}`}</button>}</Card>;
}

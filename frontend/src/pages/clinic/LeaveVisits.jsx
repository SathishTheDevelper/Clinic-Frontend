import { Alert, Button } from 'antd';
import { useState } from 'react';
import { api } from '../../lib/api';
import { dateTime, fullName } from '../../lib/format';
import { useAction, useFetch } from '../../lib/hooks';
import { useCan } from '../../lib/store';
import { BookDrawer } from './appointments';

/** Patients already booked on the doctor's leave days, each with a way to move or cancel the visit. */
export function LeaveVisits({ doctorId, leaves }) {
  const can = useCan(); const { run, confirm, busy } = useAction(); const [move, setMove] = useState(null);
  const days = leaves.map((l) => `${l.from}~${l.to}`).join(','); const { data, reload } = useFetch(days ? `/doctors/${doctorId}/leave-visits` : null, { days }, { live: true });
  if (!data?.count) return null;
  const cancel = async (a) => { if (await confirm({ title: `Cancel the visit of ${fullName(a.patientId)}?`, content: `${dateTime(a.start)}. The patient gets a message if messages are switched on.`, okText: 'Cancel visit', danger: true }) && await run(() => api.post(`/appointments/${a._id}/status`, { status: 'Cancelled', note: 'Doctor on leave' }), 'Visit cancelled')) reload(); };
  return <><Alert className="mt-3!" type="warning" showIcon role="status" title={`${data.count} ${data.count === 1 ? 'patient is' : 'patients are'} booked on the leave days`} description={<><p>These visits stay on the calendar until you move or cancel them.</p>{data.visits.length > 0 && <ul className="mt-2 max-h-80 divide-y divide-[#f0dcae] overflow-y-auto">{data.visits.map((a) => <li key={a._id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5"><span className="min-w-44 flex-1"><b className="block font-semibold break-words">{fullName(a.patientId)}</b><span className="num block text-[13px]">{dateTime(a.start)}</span><span className="num block text-[13px]">{a.patientId?.phone}</span></span>{can('appointments.write') && <span className="flex gap-2"><Button onClick={() => setMove(a)}>Move</Button><Button danger disabled={busy} onClick={() => cancel(a)}>Cancel</Button></span>}</li>)}</ul>}</>} />
    <BookDrawer open={Boolean(move)} move={move} onClose={() => setMove(null)} onDone={reload} /></>;
}

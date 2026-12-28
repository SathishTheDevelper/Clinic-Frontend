import { Alert, Button, InputNumber } from 'antd';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useFeature } from '../../lib/store';
import { FormDrawer, Remote } from '../../ui/Form';

function Used({ value, onChange }) { const l = value || []; return <div className="space-y-2">{l.map((c, i) => <div key={i} className="flex gap-2"><Remote url="/inventory" option={(x) => `${x.name} (${x.quantity} ${x.unit} left)`} value={c.itemId} onChange={(itemId) => onChange(l.map((x, n) => (n === i ? { ...x, itemId } : x)))} placeholder="Stock item" /><InputNumber aria-label="Quantity" min={0.01} value={c.quantity} onChange={(quantity) => onChange(l.map((x, n) => (n === i ? { ...x, quantity } : x)))} /><Button aria-label="Remove item" icon={<Trash2 size={15} />} onClick={() => onChange(l.filter((_x, n) => n !== i))} /></div>)}<Button size="small" icon={<Plus size={14} />} onClick={() => onChange([...l, { itemId: null, quantity: 1 }])}>Add item</Button></div>; }
export function CompleteDrawer({ session, onClose, onDone }) {
  const has = useFeature();
  return <FormDrawer open={session} title={`Complete session ${session?.number || ''}`} okText="Complete session" onClose={onClose} fields={[{ note: <Alert type="info" showIcon title="A completed session cannot be opened again." /> }, { key: 'procedureNotes', label: 'What was done', type: 'textarea' }, { key: 'parameters', label: 'Settings used', placeholder: 'Machine, strength, volume, area' }, { key: 'reaction', label: 'Any reaction', type: 'textarea', rows: 2 }, has('inventory') && { key: 'consumables', label: 'Items used from stock', type: 'custom', value: [], render: (f) => <Used value={f.value} onChange={f.onChange} /> }, { key: 'followUpOn', label: 'Follow-up on', type: 'date', half: true }]} onSubmit={async (v) => { await api.post(`/treatment-sessions/${session._id}/complete`, { ...v, consumables: (v.consumables || []).filter((c) => c.itemId && c.quantity) }); onDone(); onClose(); }} />;
}

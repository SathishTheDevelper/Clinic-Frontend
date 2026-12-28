import { DatePicker, Segmented, Select, Table } from 'antd';
import { ArrowDownRight, ArrowUpRight, Equal } from 'lucide-react';
import { dayjs } from '../../lib/format';
import { TIMES, Y, buckets, change, show, span } from './reportWords';

const TONE = { good: 'bg-[#e3f4e8] text-[#1c6335]', bad: 'bg-[#fdeceb] text-[#a83226]', flat: 'bg-canvas text-muted' };
export function Change({ card, className = '' }) {
  const c = change(card); if (!c) return null; const Icon = c.dir > 0 ? ArrowUpRight : c.dir < 0 ? ArrowDownRight : Equal;
  return <span title={`Earlier: ${c.was}`} className={`num inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] font-semibold ${TONE[c.tone]} ${className}`}><Icon size={14} strokeWidth={2.4} aria-hidden="true" />{c.text}</span>;
}
/** The time of the report. One list on a phone, one tap on a computer, and any two dates. */
export function When({ time, from, to, set, previous }) {
  const pick = (k) => (k === 'own' ? set({ time: 'own', from, to }) : set({ time: k })); const list = [...Object.entries(TIMES).map(([value, [label]]) => ({ value, label })), { value: 'own', label: 'Choose dates' }];
  const one = (k, label) => <label className="block"><span className="mb-1 block text-[13px] text-muted">{label}</span><DatePicker className="w-full" size="large" inputReadOnly allowClear={false} format="D MMM YYYY" value={dayjs(k === 'from' ? from : to)} disabledDate={(d) => d.isAfter(dayjs().add(1, 'year'))} onChange={(d) => { const v = d.format(Y); const o = { time: 'own', from, to, [k]: v }; if (o.from > o.to) o[k === 'from' ? 'to' : 'from'] = v; set(o); }} /></label>;
  return <div className="card no-print mb-4 p-4"><Select className="section-pick w-full lg:hidden!" size="large" aria-label="Time" value={time} onChange={pick} options={list} listHeight={420} />
    <div className="max-lg:hidden"><Segmented options={list} value={time} onChange={pick} /></div>
    {time === 'own' && <div className="mt-3 grid max-w-md grid-cols-2 gap-3">{one('from', 'From')}{one('to', 'To')}</div>}
    <p className="mt-3 text-[15px]"><b className="font-semibold text-navy">{span(from, to)}</b>{previous && <span className="text-muted max-sm:block"><span className="max-sm:hidden">, </span>compared with {span(previous.from, previous.to)}</span>}</p></div>;
}
/** Small columns on a card, only the shape. */
export function Spark({ points, from, to }) {
  const { list } = buckets(points, from, to); const top = Math.max(...list.map((i) => i.value), 0); if (!top || list.length < 2) return null;
  return <span className="flex h-9 items-end gap-0.5" aria-hidden="true">{list.map((i) => <i key={i.at.valueOf()} className={`max-w-2.5 flex-1 rounded-sm ${i.value === top ? 'bg-teal' : 'bg-[#bfe0de]'}`} style={{ height: i.value > 0 ? `${Math.max(10, (i.value / top) * 100)}%` : 2 }} />)}</span>;
}
/** Names with bars. The biggest is dark; every bar has its own number. */
export function Shares({ part }) {
  const all = part.items; const sum = all.reduce((n, i) => n + i.value, 0); const max = Math.max(...all.map((i) => i.value), 1); const first = part.ordered ? all : all.slice(0, 7); const rest = all.length - first.length; const other = sum - first.reduce((n, i) => n + i.value, 0);
  if (sum <= 0) return <p className="text-sm text-muted">Nothing recorded in these dates.</p>;
  return <ul className="space-y-3.5">{[...first, ...(rest > 0 ? [{ name: `${rest} more`, value: other, more: true }] : [])].map((i, n) => <li key={`${i.name}${n}`}><div className="flex items-baseline justify-between gap-3 text-[15px]"><span className="min-w-0 break-words">{i.name}</span><span className="num shrink-0 font-semibold">{show(i.value, part.type)}<span className="ml-2 inline-block w-10 text-right text-[13px] font-normal text-muted">{Math.round((i.value / sum) * 100)}%</span></span></div>
    <span className="mt-1.5 block h-2 rounded-full bg-[#e9eff2]"><i className={`block h-full rounded-full ${i.more ? 'bg-[#a9bac4]' : i.value === max ? 'bg-teal-ink' : 'bg-[#7cc7c3]'}`} style={{ width: `${Math.min(100, i.value ? Math.max(1.5, (i.value / max) * 100) : 0)}%` }} /></span></li>)}</ul>;
}
export const totalRow = (columns, sums) => () => <Table.Summary.Row className="bg-canvas">{columns.map((c, i) => <Table.Summary.Cell key={c.dataIndex} index={i} align={c.align}><b className="num font-bold text-navy">{i === 0 ? 'Total' : sums[c.dataIndex] === undefined ? '' : show(sums[c.dataIndex], c.type)}</b></Table.Summary.Cell>)}</Table.Summary.Row>;
const MOST = 500;
/** The whole list for paper: every row, not only the open page of the table. */
export const PrintList = ({ rows, columns, sums }) => <div className="print-only"><table className="w-full text-left text-[12px]"><thead><tr className="border-b border-line">{columns.map((c) => <th key={c.dataIndex} className={`px-2 py-2 font-semibold ${c.align === 'right' ? 'text-right' : ''}`}>{c.title}</th>)}</tr></thead>
  <tbody>{rows.slice(0, MOST).map((r, n) => <tr key={n} className="border-b border-line">{columns.map((c) => <td key={c.dataIndex} className={`px-2 py-1.5 ${c.align === 'right' ? 'text-right' : ''}`}>{c.render(r[c.dataIndex], r)}</td>)}</tr>)}
    {sums && <tr className="font-bold">{columns.map((c, i) => <td key={c.dataIndex} className={`px-2 py-2 ${c.align === 'right' ? 'text-right' : ''}`}>{i === 0 ? 'Total' : sums[c.dataIndex] === undefined ? '' : show(sums[c.dataIndex], c.type)}</td>)}</tr>}</tbody></table>{rows.length > MOST && <p className="p-2 text-[12px]">The first {MOST} of {rows.length} rows. Download for Excel to get all.</p>}</div>;

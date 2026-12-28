import { Segmented } from 'antd';
import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compact, money } from '../lib/format';

const COLOR = '#009e95'; const tick = { fill: '#566874', fontSize: 12 }; const short = (s) => (String(s).length > 16 ? `${String(s).slice(0, 15)}…` : s);
/** One measure, one colour. `still` draws at once, for pages that are printed. The same numbers are always available as a table. */
export function Chart(props) {
  if (!props.data.some((d) => Number(d[props.y]))) return <p className="rounded-xl bg-canvas px-4 py-5 text-sm text-muted">Nothing recorded in this period yet.</p>;
  return <Plot {...props} />;
}
function Plot({ data, x, y, label, money: isMoney, kind = 'bar', height = 240, table = true, still = false }) {
  const [view, setView] = useState('Chart'); const show = isMoney ? money : (v) => Number(v).toLocaleString('en-IN'); const C = kind === 'area' ? AreaChart : BarChart;
  const sideways = kind === 'bar' && data.length <= 12 && data.some((d) => String(d[x]).length > 9);
  return <div>{table && <div className="mb-2 flex justify-end"><Segmented size="small" options={['Chart', 'Table']} value={view} onChange={setView} /></div>}
    {view === 'Table' ? <div className="overflow-auto" style={{ height }}><table className="w-full text-sm"><tbody>{data.map((d) => <tr key={d[x]} className="border-b border-line"><th scope="row" className="py-2 text-left font-medium">{d[x]}</th><td className="num py-2 text-right">{show(d[y])}</td></tr>)}</tbody></table></div>
      : <div role="img" aria-label={`${label}: ${data.map((d) => `${d[x]} ${show(d[y])}`).join(', ').slice(0, 600)}`}><ResponsiveContainer width="100%" height={sideways ? Math.max(height, data.length * 34) : height}><C data={data} layout={sideways ? 'vertical' : 'horizontal'} margin={{ top: 6, right: 8, left: sideways ? 8 : -8, bottom: 0 }} barCategoryGap="28%"><CartesianGrid stroke="#e8eef2" vertical={sideways} horizontal={!sideways} />
        {sideways ? <><XAxis type="number" tick={tick} axisLine={false} tickLine={false} tickFormatter={isMoney ? compact : undefined} allowDecimals={false} /><YAxis type="category" dataKey={x} tick={tick} axisLine={false} tickLine={false} width={124} tickFormatter={short} /></> : <><XAxis dataKey={x} tick={tick} axisLine={{ stroke: '#d3dde3' }} tickLine={false} minTickGap={18} /><YAxis tick={tick} axisLine={false} tickLine={false} tickFormatter={isMoney ? compact : undefined} allowDecimals={false} width={isMoney ? 62 : 44} /></>}
        <Tooltip cursor={{ fill: 'rgb(3 57 86 / .05)', stroke: '#9db0bc' }} formatter={(v) => [show(v), label]} contentStyle={{ borderRadius: 10, border: '1px solid #e1e8ed', boxShadow: '0 10px 24px -12px rgb(3 57 86 / .3)', fontSize: 13 }} itemStyle={{ color: '#14242f' }} />
        {kind === 'area' ? <Area type="monotone" dataKey={y} name={label} stroke={COLOR} strokeWidth={2} fill={COLOR} fillOpacity={0.1} isAnimationActive={!still} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} /> : <Bar dataKey={y} name={label} fill={COLOR} radius={sideways ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={32} isAnimationActive={!still} />}</C></ResponsiveContainer></div>}</div>;
}

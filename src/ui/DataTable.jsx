import { Button, DatePicker, Grid, Input, Pagination, Select, Spin, Table } from 'antd';
import { Search } from 'lucide-react';
import { useEffect, useImperativeHandle, useMemo, useState } from 'react';
import { useFetch } from '../lib/hooks';
import { ErrorBox, Nothing } from './basics';

const cell = (c, r, i) => (c.render ? c.render(c.key ? r[c.key] : r, r, i) : r[c.key]) ?? '—';
/** List with search, filters, sorting and pages. All of it runs on the server. On phones each row becomes a card. */
export function DataTable({ url, columns, filters = [], params, api: ref, onRow, empty, search = 'Search', toolbar, initial = {}, size = 20, flat }) {
  const [f, setF] = useState(initial); const [q, setQ] = useState(''); const [page, setPage] = useState({ page: 1, limit: size }); const [sort, setSort] = useState();
  useEffect(() => { const t = setTimeout(() => { setF((o) => ((o.q || '') === q ? o : { ...o, q })); }, 300); return () => clearTimeout(t); }, [q]);
  const fKey = JSON.stringify([f, params]); useEffect(() => { setPage((p) => (p.page === 1 ? p : { ...p, page: 1 })); }, [fKey]);
  const query = { ...params, ...f, ...page, sort }; const { data, meta, loading, error, reload } = useFetch(url, query, { paged: true });
  useImperativeHandle(ref, () => ({ reload, query }));
  const wide = Grid.useBreakpoint().md !== false;
  const cols = useMemo(() => columns.filter(Boolean).map((c) => ({ ...c, dataIndex: c.key, sorter: c.sort || undefined, render: (_v, r, i) => cell(c, r, i) })), [columns]);
  const set = (k, v) => setF((o) => ({ ...o, [k]: v })); const dirty = Object.values(f).some(Boolean);
  return <div className={flat ? '' : 'card overflow-hidden'}>
    {(search || filters.length > 0 || toolbar) && <div className={`flex flex-wrap items-center gap-2 ${flat ? 'pb-3' : 'border-b border-line p-3'}`}>
      {search && <Input allowClear prefix={<Search size={16} className="text-muted" />} placeholder={search} value={q} onChange={(e) => setQ(e.target.value)} className="w-full! sm:w-64!" aria-label={search} />}
      {filters.map((x) => (x.type === 'dates' ? <DatePicker.RangePicker key={x.key} format="DD MMM YYYY" className="max-sm:w-full" onChange={(d) => setF((o) => ({ ...o, from: d?.[0]?.format('YYYY-MM-DD'), to: d?.[1]?.format('YYYY-MM-DD') }))} /> : <Select key={x.key} allowClear placeholder={x.label} aria-label={x.label} options={x.options} value={f[x.key]} onChange={(v) => set(x.key, v)} className="min-w-36 max-sm:flex-1" popupMatchSelectWidth={false} />))}
      {dirty && <Button type="text" onClick={() => { setF({}); setQ(''); }}>Clear</Button>}<span className="flex-1" />{toolbar}
    </div>}
    {error ? <div className="p-4"><ErrorBox error={error} retry={reload} /></div> : wide
      ? <Table rowKey="_id" columns={cols} dataSource={data || []} loading={loading} pagination={false} scroll={{ x: 'max-content' }} onRow={onRow && ((r) => ({ onClick: (e) => { if (!e.target.closest('button,a,.ant-dropdown')) onRow(r); }, className: 'cursor-pointer' }))} onChange={(_p, _f, s) => setSort(s.order ? `${s.order === 'descend' ? '-' : ''}${s.field}` : undefined)} locale={{ emptyText: loading ? ' ' : empty || <Nothing title={dirty ? 'No match found' : undefined} text={dirty ? 'Try another word or clear the filters.' : undefined} /> }} />
      : <Spin spinning={loading}><ul className="divide-y divide-line">{(data || []).map((r, i) => <li key={r._id} className="p-4" onClick={(e) => { if (onRow && !e.target.closest('button,a')) onRow(r); }}>{cols.map((c, n) => <div key={c.key || n} className={n ? 'mt-1.5 flex items-center justify-between gap-4 text-sm' : 'mb-2'}>{n > 0 && c.title && <span className="shrink-0 text-muted">{c.title}</span>}<span className={n ? 'ml-auto text-right' : ''}>{cell(c, r, i)}</span></div>)}</li>)}</ul>{!loading && !data?.length && (empty || <Nothing />)}</Spin>}
    {meta && meta.total > 0 && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3"><span className="num text-[13px] text-muted">{meta.total.toLocaleString('en-IN')} {meta.total === 1 ? 'record' : 'records'}</span>{meta.total > page.limit && <Pagination size="small" current={page.page} pageSize={page.limit} total={meta.total} showSizeChanger pageSizeOptions={[20, 50, 100]} onChange={(p, l) => setPage({ page: p, limit: l })} />}</div>}
  </div>;
}

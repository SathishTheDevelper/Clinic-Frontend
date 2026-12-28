import { badRequest } from './errors.js';

export const ok = (res, data, meta) => res.json({ success: true, data, ...(meta && { meta }) });
export const created = (res, data) => res.status(201).json({ success: true, data });

/** Validate and replace req.body with only the known, checked fields. */
export const body = (schema) => (req, _res, next) => {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) {
    const details = r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw badRequest(details[0] ? `${details[0].field ? `${details[0].field}: ` : ''}${details[0].message}` : 'Invalid data', details);
  }
  req.body = r.data;
  next();
};

/** Query values may only be plain strings, so nobody can smuggle in Mongo operators. */
export const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function paging(req, max = 100) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(max, Math.max(1, parseInt(req.query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

export async function paginate(Model, filter, req, { sort = '-createdAt', sortable = [], populate = [], select, max } = {}) {
  const { page, limit, skip } = paging(req, max);
  const wanted = str(req.query.sort);
  const order = wanted && sortable.includes(wanted.replace(/^-/, '')) ? wanted : sort;
  const q = Model.find(filter).sort(order).skip(skip).limit(limit);
  if (select) q.select(select);
  populate.forEach((p) => q.populate(p));
  const [items, total] = await Promise.all([q.lean({ virtuals: false }), Model.countDocuments(filter)]);
  return { items, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
}

export function csv(res, filename, columns, rows) {
  const cell = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = [columns.map((c) => cell(c.title)).join(','), ...rows.map((r) => columns.map((c) => cell(r[c.key])).join(','))].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(`\ufeff${text}`);
}

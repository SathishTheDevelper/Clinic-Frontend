/**
 * Price of a list of items, in whole paise. Works exactly like `totals` in the backend (services/billing.js),
 * so the calculator and the invoice always show the same amount.
 * `extra` is a discount on the whole bill: { value, kind: '₹' (paise) or '%' }. It is shared over the items before GST.
 */
export function bill(items, extra) {
  const rows = items.map((i) => { const gross = Math.round((i.quantity || 0) * (i.unitPrice || 0)); const own = Math.min(i.discount || 0, gross); return { ...i, gross, discount: own, net: gross - own }; });
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0); const net = sum('net');
  const off = Math.min(net, Math.max(0, Math.round(extra?.kind === '%' ? (net * (extra.value || 0)) / 100 : extra?.value || 0)));
  if (off) {
    let left = off; for (const r of rows) { const share = Math.floor((off * r.net) / net); r.share = share; left -= share; }
    // The few paise lost by rounding go where there is still room.
    for (const r of rows) { const more = Math.min(left, r.net - r.share); r.discount += r.share + more; r.net -= r.share + more; left -= more; }
  }
  for (const r of rows) { r.tax = Math.round((r.net * (r.taxPercent || 0)) / 100); r.total = r.net + r.tax; }
  const rates = [...new Set(rows.filter((r) => r.tax).map((r) => r.taxPercent))].sort((a, b) => a - b).map((rate) => { const l = rows.filter((r) => r.taxPercent === rate); return { rate, on: l.reduce((n, r) => n + r.net, 0), tax: l.reduce((n, r) => n + r.tax, 0) }; });
  return { rows, subtotal: sum('gross'), off, discount: sum('discount'), taxable: sum('net'), tax: sum('tax'), total: sum('total'), rates };
}

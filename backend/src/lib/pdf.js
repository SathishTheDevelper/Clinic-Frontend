import PDFDocument from 'pdfkit';
import { dayjs, TZ } from './dates.js';

const rs = (p) => `Rs. ${(p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
const day = (d) => dayjs(d).tz(TZ).format('DD MMM YYYY');
const NAVY = '#033956'; const GREY = '#5B6B76';

function start(res, filename, from, title, number) {
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  doc.pipe(res);
  doc.rect(0, 0, 595, 8).fill(NAVY);
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(18).text(from.name, 48, 40, { width: 300 });
  const a = from.address || {};
  doc.fillColor(GREY).font('Helvetica').fontSize(9).text([a.line1, a.line2, [a.city, a.pincode].filter(Boolean).join(' - '), a.state, from.phone && `Phone: ${from.phone}`, from.email, from.gstin && `GSTIN: ${from.gstin}`].filter(Boolean).join('\n'), { width: 300 });
  const bottom = doc.y;
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(16).text(title, 350, 40, { width: 197, align: 'right' });
  doc.fillColor(GREY).font('Helvetica').fontSize(10).text(number, 350, 62, { width: 197, align: 'right' });
  doc.y = Math.max(bottom, 100) + 16; doc.x = 48;
  return doc;
}
function pair(doc, left, right) {
  const y = doc.y; doc.fillColor('#1C2B36').fontSize(10).font('Helvetica').text(left, 48, y, { width: 250 }); const h = doc.y;
  doc.text(right, 330, y, { width: 217, align: 'right' }); doc.y = Math.max(h, doc.y) + 14;
}
function table(doc, cols, rows) {
  const line = (vals, bold, bg) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
    const h = Math.max(...cols.map((c, i) => doc.heightOfString(String(vals[i] ?? ''), { width: c.w - 8 }))) + 10;
    if (doc.y + h > 780) doc.addPage();
    const y = doc.y; if (bg) doc.rect(48, y, 499, h).fill(bg);
    let x = 48; cols.forEach((c, i) => { doc.fillColor('#1C2B36').text(String(vals[i] ?? ''), x + 4, y + 5, { width: c.w - 8, align: c.right ? 'right' : 'left' }); x += c.w; });
    doc.y = y + h; doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#DDE4E9').lineWidth(0.5).stroke();
  };
  line(cols.map((c) => c.t), true, '#EAF1F4'); rows.forEach((r) => line(r)); doc.y += 10;
}
const totals = (doc, rows) => rows.forEach(([k, v, bold]) => {
  const y = doc.y; doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor('#1C2B36').text(k, 330, y, { width: 110 }); doc.text(v, 440, y, { width: 107, align: 'right' }); doc.y = y + 17;
});

export function invoicePdf(res, { tenant, invoice, patient }) {
  const doc = start(res, `${invoice.invoiceNo}.pdf`, tenant, 'INVOICE', invoice.invoiceNo);
  pair(doc, `Bill to:\n${patient.firstName} ${patient.lastName}\n${patient.patientNo}\n${patient.phone}`, `Date: ${day(invoice.date)}\nStatus: ${invoice.status}`);
  table(doc, [{ t: 'Description', w: 199 }, { t: 'Qty', w: 40, right: true }, { t: 'Rate', w: 80, right: true }, { t: 'Discount', w: 60, right: true }, { t: 'Tax', w: 40, right: true }, { t: 'Amount', w: 80, right: true }],
    invoice.items.map((i) => [i.description, i.quantity, rs(i.unitPrice), rs(i.discount), `${i.taxPercent}%`, rs(i.total)]));
  totals(doc, [['Subtotal', rs(invoice.subtotal)], ['Discount', rs(invoice.discount)], ['Tax', rs(invoice.tax)], ['Total', rs(invoice.total), true], ['Paid', rs(invoice.paid)], ...(invoice.refunded ? [['Refunded', rs(invoice.refunded)]] : []), ['Balance due', rs(invoice.status === 'Cancelled' ? 0 : invoice.total - invoice.paid), true]]);
  if (tenant.invoice?.footer) doc.moveDown().fillColor(GREY).font('Helvetica').fontSize(9).text(tenant.invoice.footer, 48, doc.y, { width: 499 });
  doc.end();
}
export function receiptPdf(res, { tenant, payment, patient, invoices }) {
  const doc = start(res, `${payment.receiptNo}.pdf`, tenant, 'RECEIPT', payment.receiptNo);
  pair(doc, `Received from:\n${patient.firstName} ${patient.lastName}\n${patient.patientNo}`, `Date: ${day(payment.paidAt)}\nMethod: ${payment.method}${payment.reference ? `\nRef: ${payment.reference}` : ''}`);
  table(doc, [{ t: 'For', w: 379 }, { t: 'Amount', w: 120, right: true }], [...payment.allocations.map((a) => [`Invoice ${invoices[String(a.invoiceId)] || ''}`, rs(a.amount)]), ...(payment.unallocated ? [['Advance payment', rs(payment.unallocated)]] : []), ...(payment.refunded ? [['Refunded', `- ${rs(payment.refunded)}`]] : [])]);
  totals(doc, [['Amount received', rs(payment.amount), true]]); doc.end();
}
export function prescriptionPdf(res, { tenant, rx, patient, doctor }) {
  const doc = start(res, `${rx.prescriptionNo}.pdf`, tenant, 'PRESCRIPTION', rx.prescriptionNo);
  const age = patient.dob ? `${dayjs().diff(patient.dob, 'year')} years` : '';
  pair(doc, `${patient.firstName} ${patient.lastName}\n${patient.patientNo}\n${[age, patient.gender].filter(Boolean).join(', ')}`, `Date: ${day(rx.createdAt)}\nDr. ${doctor.name.replace(/^dr\.?\s*/i, '')}\n${doctor.qualification || ''}\n${doctor.registrationNo ? `Reg. No: ${doctor.registrationNo}` : ''}`);
  if (patient.allergies) doc.font('Helvetica-Bold').fillColor('#B42318').fontSize(10).text(`Allergies: ${patient.allergies}`, 48).moveDown(0.5);
  if (rx.diagnosis) doc.font('Helvetica').fillColor('#1C2B36').text(`Diagnosis: ${rx.diagnosis}`, 48).moveDown();
  table(doc, [{ t: 'Medicine', w: 149 }, { t: 'Dosage', w: 80 }, { t: 'Frequency', w: 90 }, { t: 'Duration', w: 70 }, { t: 'Instructions', w: 110 }], rx.medicines.map((m) => [m.name, m.dosage, m.frequency, m.duration, m.instructions]));
  doc.font('Helvetica').fontSize(10).fillColor('#1C2B36'); if (rx.advice) doc.text(`Advice: ${rx.advice}`, 48).moveDown(0.5); if (rx.followUpOn) doc.text(`Follow-up: ${day(rx.followUpOn)}`, 48);
  doc.moveDown(4).text('Signature', 400, doc.y, { width: 147, align: 'right' }); doc.end();
}
export function platformInvoicePdf(res, { settings, invoice, tenant, plan }) {
  const doc = start(res, `${invoice.number}.pdf`, { name: settings.companyName, address: { line1: settings.address }, phone: settings.supportPhone, email: settings.supportEmail, gstin: settings.gstin }, 'INVOICE', invoice.number);
  pair(doc, `Bill to:\n${tenant.name}\n${tenant.owner?.name || ''}\n${tenant.gstin ? `GSTIN: ${tenant.gstin}` : ''}`, `Date: ${day(invoice.createdAt)}\nStatus: ${invoice.status}`);
  table(doc, [{ t: 'Description', w: 379 }, { t: 'Amount', w: 120, right: true }], [[`${settings.companyName} ${plan.name} plan (${invoice.cycle})${invoice.periodStart ? `\n${day(invoice.periodStart)} to ${day(invoice.periodEnd)}` : ''}`, rs(invoice.amount)]]);
  totals(doc, [...(invoice.discount ? [[`Coupon ${invoice.couponCode || ''}`, `- ${rs(invoice.discount)}`]] : []), ...(invoice.credit ? [['Unused time credit', `- ${rs(invoice.credit)}`]] : []), [`GST ${invoice.taxPercent}%`, rs(invoice.tax)], ['Total', rs(invoice.total), true]]); doc.end();
}

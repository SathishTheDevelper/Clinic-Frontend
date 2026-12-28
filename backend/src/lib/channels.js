import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { decrypt } from './crypto.js';

let transport;
export async function sendEmail({ to, subject, text, fromName }) {
  if (!config.smtp.host) return { skipped: 'Email is not set up on the server (SMTP_HOST is empty)' };
  transport ||= nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465, auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined });
  const from = fromName ? { name: fromName, address: /<(.+)>/.exec(config.smtp.from)?.[1] || config.smtp.from } : config.smtp.from;
  await transport.sendMail({ from, to, subject, text });
  return { sent: true };
}

/** WhatsApp Business (Meta Cloud API). Business-started messages must use a template approved by Meta. */
export async function sendWhatsApp(tenant, { to, template, params = [] }) {
  if (!tenant.whatsapp?.enabled || !tenant.whatsapp.phoneNumberId || !tenant.whatsapp.tokenEnc) return { skipped: 'WhatsApp is not set up for this clinic' };
  if (!template) return { skipped: 'No approved WhatsApp template name is saved for this message' };
  let number = String(to).replace(/\D/g, '').replace(/^0+/, ''); if (number.length === 10) number = `91${number}`;
  const res = await fetch(`${config.whatsappBase}/${encodeURIComponent(tenant.whatsapp.phoneNumberId)}/messages`, {
    method: 'POST', signal: AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${decrypt(tenant.whatsapp.tokenEnc)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: number, type: 'template', template: { name: template, language: { code: 'en' }, components: params.length ? [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text: String(text || '-') })) }] : [] } }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error?.message || `WhatsApp error ${res.status}`);
  return { sent: true };
}

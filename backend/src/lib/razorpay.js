import { config } from '../config.js';
import { hmac, safeEqual } from './crypto.js';
import { AppError } from './errors.js';

/** Small Razorpay client. Used with the platform's keys (subscriptions) or a clinic's own keys (patients). */
export function razorpay({ keyId, keySecret, webhookSecret }) {
  async function call(method, path, payload, headers = {}) {
    let res;
    try {
      res = await fetch(`${config.razorpay.base}${path}`, {
        method, headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`, 'Content-Type': 'application/json', ...headers },
        body: payload && JSON.stringify(payload), signal: AbortSignal.timeout(15000),
      });
    } catch { throw new AppError(502, 'Could not reach Razorpay. Please try again.', 'GATEWAY'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new AppError(502, data.error?.description || 'Razorpay refused the request', res.status < 500 ? 'GATEWAY_REJECTED' : 'GATEWAY');
    return data;
  }
  return {
    keyId,
    createOrder: (amount, receipt, notes) => call('POST', '/v1/orders', { amount, currency: 'INR', receipt, notes }),
    getPayment: (id) => call('GET', `/v1/payments/${encodeURIComponent(id)}`),
    refund: (id, amount, receipt) => call('POST', `/v1/payments/${encodeURIComponent(id)}/refund`, { amount, receipt }),
    checkoutSignatureOk: (orderId, paymentId, sig) => safeEqual(hmac(`${orderId}|${paymentId}`, keySecret), sig),
    webhookSignatureOk: (raw, sig) => Boolean(webhookSecret) && safeEqual(hmac(raw, webhookSecret), sig),
  };
}
export function platformGateway() {
  const { keyId, keySecret, webhookSecret } = config.razorpay;
  if (!keyId || !keySecret) throw new AppError(503, 'Online payment is not set up on this platform yet', 'GATEWAY_NOT_CONFIGURED');
  return razorpay({ keyId, keySecret, webhookSecret });
}

let loading;
const script = () => { loading ||= new Promise((ok, no) => { if (window.Razorpay) return ok(); const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = () => { loading = null; no(new Error('Could not open the payment page. Check your internet.')); }; document.head.append(s); }); return loading; };
/** Opens Razorpay. The result is only a claim: the server checks it again before it counts as paid. */
export async function payWithRazorpay({ orderId, amount, keyId, invoiceNo }, { name, color = '#033956' }) {
  await script();
  return new Promise((ok, no) => { new window.Razorpay({ key: keyId, order_id: orderId, amount, currency: 'INR', name, description: `Invoice ${invoiceNo}`, theme: { color }, handler: (r) => ok({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }), modal: { ondismiss: () => no(new Error('Payment was not completed')) } }).open(); });
}

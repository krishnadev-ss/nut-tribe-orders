import Razorpay from 'razorpay';
import { config, enabled } from '../config.js';

/**
 * Lazily constructed: the SDK throws on empty credentials, and we want the
 * service to boot before the Razorpay account exists.
 */
let client: Razorpay | null = null;

export function rzp(): Razorpay {
  if (!enabled.razorpay) {
    throw new Error('Razorpay is not configured (RAZORPAY_KEY_ID / KEY_SECRET missing)');
  }
  client ??= new Razorpay({
    key_id: config.RAZORPAY_KEY_ID,
    key_secret: config.RAZORPAY_KEY_SECRET,
  });
  return client;
}

/**
 * reference_id carries OUR order_id. That is how payment_link.paid gets matched
 * back to the order without trusting anything else in the payload.
 * notify is off because we deliver the link over WhatsApp ourselves.
 */
export async function createPaymentLink(opts: {
  orderId: string;
  amountPaise: number;
  customerName: string;
  customerPhone: string;
  description: string;
}) {
  return rzp().paymentLink.create({
    amount: opts.amountPaise,
    currency: 'INR',
    accept_partial: false,
    description: opts.description,
    reference_id: opts.orderId,
    customer: { name: opts.customerName, contact: opts.customerPhone },
    notify: { sms: false, email: false },
    reminder_enable: false,
    expire_by: Math.floor(Date.now() / 1000) + 24 * 60 * 60,
  });
}

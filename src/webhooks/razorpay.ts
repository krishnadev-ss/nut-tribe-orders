import { Router, type Request, type Response } from 'express';
import { config, enabled } from '../config.js';
import { verifyRazorpaySignature } from '../lib/signatures.js';
import { claimEvent, getOrderByPlink, patchOrder } from '../db/orders.js';
import { enqueue } from '../queue/index.js';
import { messaging } from '../services/messaging/index.js';
import { logger } from '../lib/logger.js';

export const razorpayWebhook = Router();

razorpayWebhook.post('/', async (req: Request, res: Response) => {
  if (!enabled.razorpayWebhook) {
    logger.warn('razorpay webhook hit but RAZORPAY_WEBHOOK_SECRET is unset');
    return res.status(503).send('razorpay webhook not configured');
  }

  const raw = (req as any).rawBody as Buffer;

  if (!verifyRazorpaySignature(raw, req.header('x-razorpay-signature'), config.RAZORPAY_WEBHOOK_SECRET)) {
    logger.warn('razorpay webhook: bad signature');
    return res.status(400).send('invalid signature');
  }

  // Acknowledge fast. Razorpay retries on timeout, which would duplicate work.
  res.status(200).send('ok');

  try {
    const body = JSON.parse(raw.toString('utf8'));
    const eventId = req.header('x-razorpay-event-id') ?? `${body.event}:${body.created_at}`;

    if (!(await claimEvent('razorpay', eventId))) {
      logger.info({ eventId }, 'razorpay webhook: duplicate, skipping');
      return;
    }

    const plink = body.payload?.payment_link?.entity;
    const payment = body.payload?.payment?.entity;
    if (!plink?.id) return;

    const order = await getOrderByPlink(plink.id);
    if (!order) {
      logger.warn({ plinkId: plink.id }, 'razorpay webhook: no matching order');
      return;
    }

    switch (body.event) {
      case 'payment_link.paid': {
        if (order.state === 'paid' || order.sr_order_id) return;   // already handled
        await patchOrder(order.order_id, { state: 'paid', rzp_payment_id: payment?.id ?? null });

        await messaging.sendTemplate(order.wa_id, 'payment_received', [
          { type: 'text', text: order.order_id },
          { type: 'text', text: String((order.amount_paise ?? 0) / 100) },
        ]);

        // Never call Shiprocket inline here. If it is down, the order must wait
        // in the queue - Razorpay has the money either way.
        await enqueue({ kind: 'create_sr_order', orderId: order.order_id });
        return;
      }

      case 'payment_link.expired':
      case 'payment.failed': {
        await patchOrder(order.order_id, { state: 'payment_failed' });
        return;
      }
    }
  } catch (err) {
    logger.error({ err }, 'razorpay webhook handler threw');
  }
});

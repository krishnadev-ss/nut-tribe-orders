import { Router, type Request, type Response } from 'express';
import { config } from '../config.js';
import { verifyMetaSignature } from '../lib/signatures.js';
import { claimEvent } from '../db/orders.js';
import { logger } from '../lib/logger.js';
import type { InboundMessage } from '../services/messaging/types.js';

export const metaWebhook = Router();

/** Subscription handshake. Meta calls this once when you save the callback URL. */
metaWebhook.get('/', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === config.META_WEBHOOK_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

metaWebhook.post('/', async (req: Request, res: Response) => {
  const raw = (req as any).rawBody as Buffer;

  if (!verifyMetaSignature(raw, req.header('x-hub-signature-256'), config.META_APP_SECRET)) {
    logger.warn('meta webhook: bad signature');
    return res.sendStatus(401);
  }

  // Meta retries anything slower than ~5s. Ack first, work after.
  res.sendStatus(200);

  try {
    const body = JSON.parse(raw.toString('utf8'));
    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const m of change.value?.messages ?? []) {
          if (!(await claimEvent('meta', m.id))) continue;
          const msg: InboundMessage = {
            waId: m.from,
            messageId: m.id,
            type: m.type,
            text: m.text?.body,
            raw: m,
          };
          await handleInbound(msg);
        }
      }
    }
  } catch (err) {
    logger.error({ err }, 'meta webhook handler threw');
  }
});

/**
 * TODO: the conversation itself - cart, address capture, pincode.
 * Flow per order:
 *   1. collect items + address + pincode  -> sessions table
 *   2. sr.checkServiceability(...)        -> bail here if not deliverable
 *   3. createPaymentLink({ reference_id: orderId })
 *   4. send the link over WhatsApp
 * Steps 2 and 3 must stay in that order.
 */
async function handleInbound(msg: InboundMessage): Promise<void> {
  logger.info({ waId: msg.waId, type: msg.type }, 'inbound message');
}

import express from 'express';
import { config, enabled } from './config.js';
import { logger } from './lib/logger.js';
import { metaWebhook } from './webhooks/meta.js';
import { razorpayWebhook } from './webhooks/razorpay.js';

const app = express();

/**
 * Raw body is kept on req.rawBody for signature verification.
 * Both Meta and Razorpay sign the exact bytes they sent - re-serialising the
 * parsed object produces a different string and the check fails.
 */
app.use(
  express.json({
    verify: (req, _res, buf) => {
      (req as any).rawBody = buf;
    },
  }),
);

app.get('/healthz', (_req, res) => res.json({ ok: true, provider: config.MESSAGING_PROVIDER, enabled }));
app.use('/webhook/meta', metaWebhook);
app.use('/webhook/razorpay', razorpayWebhook);

app.listen(config.PORT, () => {
  logger.info(`listening on :${config.PORT} (messaging: ${config.MESSAGING_PROVIDER})`);
});

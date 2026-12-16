# Nut Tribe — WhatsApp → Razorpay → Shiprocket

Order flow: customer messages on WhatsApp → serviceability checked → Razorpay
payment link sent → on `payment_link.paid` the order is queued into Shiprocket
→ AWB assigned → pickup scheduled → customer gets tracking on WhatsApp.

## Run locally

```bash
cp .env.example .env        # fill in Razorpay + Shiprocket first
docker compose up -d        # postgres + redis
npm install
npm run migrate
npm run dev                 # webhook server
npm run worker              # in a second terminal
```

Expose the server with a tunnel (`cloudflared tunnel --url http://localhost:3000`)
and point both webhooks at it:

- Razorpay → Account & Settings → Webhooks → `<url>/webhook/razorpay`
  Events: `payment_link.paid`, `payment_link.expired`, `payment.failed`
- Meta → App Dashboard → WhatsApp → Configuration → `<url>/webhook/meta`
  Verify token = `META_WEBHOOK_VERIFY_TOKEN`

## Design decisions worth keeping

**Serviceability before payment.** `checkServiceability()` runs while collecting
the address, not after payment. Collecting money for an undeliverable pincode
means a refund.

**One correlation ID.** The internal `order_id` goes into Razorpay as
`reference_id` and into Shiprocket as `order_id`. Nothing is matched on amount
or phone number.

**Raw body signatures.** `req.rawBody` is preserved in `src/index.ts`.
Re-serialising the parsed JSON breaks both Meta and Razorpay verification.

**Everything is idempotent.** `processed_events` dedupes webhook redelivery,
BullMQ `jobId` dedupes enqueues, and each worker branch returns early if its
work is already recorded.

**Shiprocket is never called inline.** A payment webhook enqueues; the worker
retries with exponential backoff. If Shiprocket is down the order waits instead
of vanishing.

**Messaging is behind an adapter.** `MESSAGING_PROVIDER=cloud` uses Meta Cloud
API directly; `bsp` routes through a provider (AiSensy / Wati / Interakt).
Switching is one env var plus the vendor's paths in `src/services/messaging/bsp.ts`.

## Still to build

- The conversation itself — `handleInbound()` in `src/webhooks/meta.ts` is a stub.
  Cart, address capture and pincode collection live there.
- WhatsApp templates must be submitted and approved before anything sends:
  `payment_received`, `order_shipped`, plus order confirmation.
  Post-payment messages fall outside the 24h window, so free-form text will not work.
- Weight and dimensions in the worker are hardcoded. Put real values per SKU.
- COD: the flow inverts (no Razorpay; straight to Shiprocket with
  `payment_method: "COD"`).

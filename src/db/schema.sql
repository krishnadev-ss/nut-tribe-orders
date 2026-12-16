-- Order lifecycle for the WhatsApp -> Razorpay -> Shiprocket flow.
-- One internal order_id is the correlation key across all three systems.

CREATE TABLE IF NOT EXISTS orders (
  order_id          TEXT PRIMARY KEY,
  wa_id             TEXT NOT NULL,                 -- customer's WhatsApp number
  state             TEXT NOT NULL DEFAULT 'collecting',
  -- collecting | serviceable | awaiting_payment | paid | payment_failed
  -- | sr_created | awb_assigned | pickup_scheduled | cancelled

  items             JSONB NOT NULL DEFAULT '[]'::jsonb,
  amount_paise      BIGINT,
  customer          JSONB NOT NULL DEFAULT '{}'::jsonb,  -- name, phone, address, pincode
  pincode           TEXT,

  plink_id          TEXT UNIQUE,
  rzp_payment_id    TEXT,

  sr_order_id       TEXT,
  sr_shipment_id    TEXT,
  awb               TEXT,
  courier_name      TEXT,

  last_error        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS orders_wa_id_idx ON orders (wa_id);
CREATE INDEX IF NOT EXISTS orders_state_idx ON orders (state);

-- Webhook dedupe. Razorpay and Meta both redeliver; the same event must not
-- create a second Shiprocket order.
CREATE TABLE IF NOT EXISTS processed_events (
  source      TEXT NOT NULL,          -- 'razorpay' | 'meta'
  event_id    TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (source, event_id)
);

-- Conversation state. WhatsApp is stateless; this is the cart between messages.
CREATE TABLE IF NOT EXISTS sessions (
  wa_id       TEXT PRIMARY KEY,
  step        TEXT NOT NULL DEFAULT 'idle',
  draft       JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS orders_touch ON orders;
CREATE TRIGGER orders_touch BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

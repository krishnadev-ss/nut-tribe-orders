import { pool } from './pool.js';

export type OrderState =
  | 'collecting' | 'serviceable' | 'awaiting_payment' | 'paid' | 'payment_failed'
  | 'sr_created' | 'awb_assigned' | 'pickup_scheduled' | 'cancelled';

export interface Order {
  order_id: string;
  wa_id: string;
  state: OrderState;
  items: Array<{ sku: string; name: string; qty: number; price_paise: number }>;
  amount_paise: number | null;
  customer: Record<string, unknown>;
  pincode: string | null;
  plink_id: string | null;
  rzp_payment_id: string | null;
  sr_order_id: string | null;
  sr_shipment_id: string | null;
  awb: string | null;
}

export async function createOrder(o: Pick<Order, 'order_id' | 'wa_id'>): Promise<void> {
  await pool.query('INSERT INTO orders (order_id, wa_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [
    o.order_id, o.wa_id,
  ]);
}

export async function getOrder(orderId: string): Promise<Order | null> {
  const { rows } = await pool.query('SELECT * FROM orders WHERE order_id=$1', [orderId]);
  return (rows[0] as Order) ?? null;
}

export async function getOrderByPlink(plinkId: string): Promise<Order | null> {
  const { rows } = await pool.query('SELECT * FROM orders WHERE plink_id=$1', [plinkId]);
  return (rows[0] as Order) ?? null;
}

export async function patchOrder(orderId: string, patch: Record<string, unknown>): Promise<void> {
  const keys = Object.keys(patch);
  if (keys.length === 0) return;
  const sets = keys.map((k, i) => `${k}=$${i + 2}`).join(', ');
  await pool.query(`UPDATE orders SET ${sets} WHERE order_id=$1`, [orderId, ...Object.values(patch)]);
}

/**
 * Returns true the FIRST time an event is seen, false on redelivery.
 * Both Razorpay and Meta redeliver by design.
 */
export async function claimEvent(source: string, eventId: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    'INSERT INTO processed_events (source, event_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
    [source, eventId],
  );
  return rowCount === 1;
}

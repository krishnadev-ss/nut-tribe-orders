import { Worker } from 'bullmq';
import { connection, FULFILMENT_QUEUE, enqueue, type FulfilmentJob } from '../index.js';
import { getOrder, patchOrder } from '../../db/orders.js';
import * as sr from '../../services/shiprocket.js';
import { messaging } from '../../services/messaging/index.js';
import { config } from '../../config.js';
import { logger } from '../../lib/logger.js';

const worker = new Worker<FulfilmentJob>(
  FULFILMENT_QUEUE,
  async (job) => {
    const order = await getOrder(job.data.orderId);
    if (!order) throw new Error(`order ${job.data.orderId} not found`);

    switch (job.data.kind) {
      case 'create_sr_order': {
        if (order.sr_order_id) return;                   // already done; redelivery
        const cust = order.customer as any;
        const res = await sr.createOrder({
          order_id: order.order_id,
          order_date: new Date().toISOString().slice(0, 16).replace('T', ' '),
          pickup_location: config.SHIPROCKET_PICKUP_LOCATION,
          billing_customer_name: cust.name ?? 'Customer',
          billing_last_name: '',
          billing_address: cust.address ?? '',
          billing_city: cust.city ?? '',
          billing_pincode: order.pincode ?? '',
          billing_state: cust.state ?? '',
          billing_country: 'India',
          billing_email: cust.email ?? '',
          billing_phone: (order.wa_id ?? '').replace(/^91/, ''),
          shipping_is_billing: true,
          order_items: order.items.map((i) => ({
            name: i.name, sku: i.sku, units: i.qty,
            selling_price: i.price_paise / 100,
          })),
          payment_method: 'Prepaid',
          sub_total: (order.amount_paise ?? 0) / 100,
          length: 15, breadth: 15, height: 10, weight: 0.5,
        });
        await patchOrder(order.order_id, {
          sr_order_id: String(res.order_id),
          sr_shipment_id: String(res.shipment_id),
          state: 'sr_created',
        });
        await enqueue({ kind: 'assign_awb', orderId: order.order_id });
        return;
      }

      case 'assign_awb': {
        if (order.awb) return;
        const res = await sr.assignAwb(Number(order.sr_shipment_id));
        const data = res.response?.data;
        await patchOrder(order.order_id, {
          awb: data?.awb_code, courier_name: data?.courier_name, state: 'awb_assigned',
        });
        await messaging.sendTemplate(order.wa_id, 'order_shipped', [
          { type: 'text', text: order.order_id },
          { type: 'text', text: data?.courier_name ?? 'Courier' },
          { type: 'text', text: data?.awb_code ?? '' },
        ]);
        await enqueue({ kind: 'request_pickup', orderId: order.order_id });
        return;
      }

      case 'request_pickup': {
        await sr.requestPickup(Number(order.sr_shipment_id));
        await patchOrder(order.order_id, { state: 'pickup_scheduled' });
        return;
      }
    }
  },
  { connection, concurrency: 5 },
);

worker.on('failed', (job, err) => {
  logger.error({ jobId: job?.id, attempts: job?.attemptsMade, err: err.message }, 'fulfilment job failed');
  if (job?.data?.orderId) void patchOrder(job.data.orderId, { last_error: err.message });
});

worker.on('completed', (job) => logger.info({ jobId: job.id }, 'fulfilment job done'));

logger.info('fulfilment worker up');

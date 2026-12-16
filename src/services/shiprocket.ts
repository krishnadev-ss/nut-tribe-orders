import { request } from 'undici';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';

const BASE = 'https://apiv2.shiprocket.in/v1/external';

/**
 * Shiprocket tokens are valid 240 hours (10 days). Logging in per request will
 * get you rate-limited. Cache it, refresh on 401, and keep a safety margin.
 */
let cached: { token: string; expiresAt: number } | null = null;
const NINE_DAYS_MS = 9 * 24 * 60 * 60 * 1000;

async function login(): Promise<string> {
  const res = await request(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: config.SHIPROCKET_API_EMAIL,
      password: config.SHIPROCKET_API_PASSWORD,
    }),
  });
  const body = (await res.body.json()) as { token?: string; message?: string };
  if (res.statusCode !== 200 || !body.token) {
    throw new Error(`Shiprocket auth failed (${res.statusCode}): ${body.message ?? 'no token'}`);
  }
  cached = { token: body.token, expiresAt: Date.now() + NINE_DAYS_MS };
  logger.info('Shiprocket token refreshed');
  return body.token;
}

async function token(): Promise<string> {
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  return login();
}

async function call<T>(path: string, method: 'GET' | 'POST', payload?: unknown, retry = true): Promise<T> {
  const t = await token();
  const isGet = method === 'GET';
  const url = isGet && payload
    ? `${BASE}${path}?${new URLSearchParams(payload as Record<string, string>)}`
    : `${BASE}${path}`;

  const res = await request(url, {
    method,
    headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json' },
    body: isGet ? undefined : JSON.stringify(payload ?? {}),
  });

  if (res.statusCode === 401 && retry) {
    cached = null;                       // token died early; re-login once
    return call<T>(path, method, payload, false);
  }
  const body = await res.body.json();
  if (res.statusCode >= 400) {
    throw new Error(`Shiprocket ${path} failed (${res.statusCode}): ${JSON.stringify(body)}`);
  }
  return body as T;
}

export interface ServiceabilityResult {
  serviceable: boolean;
  cheapestCourierId?: number;
  estimatedDays?: string;
  rate?: number;
}

/**
 * Call this BEFORE creating the payment link. Taking money for a pincode no
 * courier will deliver to means a refund and an apology.
 */
export async function checkServiceability(opts: {
  pickupPostcode: string;
  deliveryPostcode: string;
  weightKg: number;
  cod: boolean;
}): Promise<ServiceabilityResult> {
  const data = await call<{ data?: { available_courier_companies?: Array<Record<string, any>> } }>(
    '/courier/serviceability/',
    'GET',
    {
      pickup_postcode: opts.pickupPostcode,
      delivery_postcode: opts.deliveryPostcode,
      weight: String(opts.weightKg),
      cod: opts.cod ? '1' : '0',
    },
  );

  const couriers = data.data?.available_courier_companies ?? [];
  if (couriers.length === 0) return { serviceable: false };

  const cheapest = couriers.reduce((a, b) => (a.rate <= b.rate ? a : b));
  return {
    serviceable: true,
    cheapestCourierId: cheapest.courier_company_id,
    estimatedDays: cheapest.etd,
    rate: cheapest.rate,
  };
}

export async function createOrder(payload: Record<string, unknown>) {
  return call<{ order_id: number; shipment_id: number; status: string }>(
    '/orders/create/adhoc', 'POST', payload,
  );
}

export async function assignAwb(shipmentId: number, courierId?: number) {
  return call<{ response: { data: { awb_code: string; courier_name: string } } }>(
    '/courier/assign/awb', 'POST',
    courierId ? { shipment_id: shipmentId, courier_id: courierId } : { shipment_id: shipmentId },
  );
}

export async function requestPickup(shipmentId: number) {
  return call<Record<string, unknown>>('/courier/generate/pickup', 'POST', {
    shipment_id: [shipmentId],
  });
}

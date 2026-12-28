import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.string().default('development'),
  PUBLIC_BASE_URL: z.string().url().optional(),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  MESSAGING_PROVIDER: z.enum(['cloud', 'bsp']).default('cloud'),

  META_APP_SECRET: z.string().default(''),
  META_SYSTEM_USER_TOKEN: z.string().default(''),
  WABA_ID: z.string().default(''),
  WABA_PHONE_NUMBER_ID: z.string().default(''),
  META_WEBHOOK_VERIFY_TOKEN: z.string().default(''),
  GRAPH_API_VERSION: z.string().default('v23.0'),

  BSP_BASE_URL: z.string().default(''),
  BSP_API_KEY: z.string().default(''),
  BSP_WEBHOOK_SECRET: z.string().default(''),

  RAZORPAY_KEY_ID: z.string().default(''),
  RAZORPAY_KEY_SECRET: z.string().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(''),

  SHIPROCKET_API_EMAIL: z.string().default(''),
  SHIPROCKET_API_PASSWORD: z.string().default(''),
  SHIPROCKET_PICKUP_LOCATION: z.string().default('Primary'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}
export const config = parsed.data;

/**
 * Integrations come online as their credentials arrive. Missing ones are
 * disabled rather than fatal, so the WhatsApp leg can be deployed and tested
 * before Razorpay and Shiprocket accounts exist.
 */
export const enabled = {
  razorpay: Boolean(config.RAZORPAY_KEY_ID && config.RAZORPAY_KEY_SECRET),
  razorpayWebhook: Boolean(config.RAZORPAY_WEBHOOK_SECRET),
  shiprocket: Boolean(config.SHIPROCKET_API_EMAIL && config.SHIPROCKET_API_PASSWORD),
  whatsapp:
    config.MESSAGING_PROVIDER === 'bsp'
      ? Boolean(config.BSP_BASE_URL && config.BSP_API_KEY)
      : Boolean(config.META_SYSTEM_USER_TOKEN && config.WABA_PHONE_NUMBER_ID),
};

for (const [name, on] of Object.entries(enabled)) {
  if (!on) console.warn(`[config] ${name} disabled - credentials not set`);
}

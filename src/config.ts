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

  RAZORPAY_KEY_ID: z.string().min(1),
  RAZORPAY_KEY_SECRET: z.string().min(1),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(1),

  SHIPROCKET_API_EMAIL: z.string().min(1),
  SHIPROCKET_API_PASSWORD: z.string().min(1),
  SHIPROCKET_PICKUP_LOCATION: z.string().default('Primary'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}
export const config = parsed.data;

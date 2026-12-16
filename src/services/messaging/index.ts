import { config } from '../../config.js';
import { CloudApiProvider } from './cloud-api.js';
import { BspProvider } from './bsp.js';
import type { MessagingProvider } from './types.js';

export const messaging: MessagingProvider =
  config.MESSAGING_PROVIDER === 'bsp' ? new BspProvider() : new CloudApiProvider();

export * from './types.js';

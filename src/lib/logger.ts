import pino from 'pino';
import { config } from '../config.js';

export const logger = pino({
  level: config.NODE_ENV === 'production' ? 'info' : 'debug',
  // Never let a token or signature reach the logs.
  redact: ['req.headers.authorization', '*.access_token', '*.token', '*.key_secret'],
});

import crypto from 'node:crypto';

/**
 * Timing-safe compare. Length mismatch returns false without throwing.
 */
function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

/**
 * Razorpay: HMAC-SHA256 of the RAW body, hex, compared to X-Razorpay-Signature.
 * The raw body matters - JSON.stringify(req.body) will not match.
 */
export function verifyRazorpaySignature(raw: Buffer, header: string | undefined, secret: string): boolean {
  if (!header) return false;
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  return safeEqual(expected, header);
}

/**
 * Meta: HMAC-SHA256 of the RAW body, hex, prefixed "sha256=", in X-Hub-Signature-256.
 */
export function verifyMetaSignature(raw: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(raw).digest('hex');
  return safeEqual(expected, header);
}

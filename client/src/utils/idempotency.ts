/**
 * A unique key for one payment attempt. The server records a payment once per key, so a double tap or a retry
 * after a timeout cannot record the same money twice.
 *
 * crypto.randomUUID only exists on HTTPS/localhost; when testing on a phone over the LAN (plain http) we fall
 * back to crypto.getRandomValues, which is available everywhere.
 */
export function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function' && window.isSecureContext) return `pay-${crypto.randomUUID()}`;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `pay-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

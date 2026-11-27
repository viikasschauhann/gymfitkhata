/**
 * Member phone numbers are Indian mobile numbers stored in one canonical form: "+91-XXXXXXXXXX".
 *
 * Accepted input (spaces, dashes, dots and brackets are ignored):
 *   9922545467 · 99225 45467 · 09922545467 · 919922545467 · +91 99225-45467 · +91-9922545467
 * The 10-digit number must start with 6, 7, 8 or 9 (the Indian mobile ranges). A "+" followed by any
 * country code other than 91 is rejected rather than silently re-interpreted.
 *
 * Keep in sync with client/src/utils/memberValidation.ts.
 */
export const indianMobilePattern = /^\+91-[6-9]\d{9}$/;

export function toIndianMobile(input: string): string | null {
  const compact = input.trim().replace(/[\s\-().]/g, '');
  const hasPlus = compact.startsWith('+');
  const digits = hasPlus ? compact.slice(1) : compact;
  if (!/^\d+$/.test(digits)) return null;

  let local: string;
  if (digits.length === 12 && digits.startsWith('91')) local = digits.slice(2);
  else if (hasPlus) return null;
  else if (digits.length === 11 && digits.startsWith('0')) local = digits.slice(1);
  else local = digits;

  return /^[6-9]\d{9}$/.test(local) ? `+91-${local}` : null;
}

/**
 * Reduce a free-text search to the digits that can appear in the 10-digit part of a stored number, so
 * "+91 99225", "099225" and "99225" all match "+91-9922545467". Returns "" when there is nothing to match.
 */
export function phoneSearchDigits(search: string): string {
  const compact = search.trim().replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(compact)) return '';
  let digits = compact.replace(/^\+/, '');
  if (compact.startsWith('+91') || (digits.length > 10 && digits.startsWith('91'))) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

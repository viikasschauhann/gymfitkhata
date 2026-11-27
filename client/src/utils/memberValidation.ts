/**
 * Mirrors server/src/modules/members/members.schemas.ts and phone.ts so the trainer sees field errors before
 * submitting. The server remains the source of truth and validates again.
 */
export const memberLimits = { fullName: 191, notes: 2_000 } as const;

export const phoneErrorMessage = 'Enter a valid 10-digit Indian mobile number.';

/**
 * Converts any common way of writing an Indian mobile number to the stored form "+91-XXXXXXXXXX".
 * Returns null when the input is not a 10-digit number starting with 6–9.
 */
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

/** The 10 local digits shown in the input next to the fixed "+91" prefix; legacy values are shown unchanged. */
export function phoneInputValue(stored: string): string {
  return /^\+91-[6-9]\d{9}$/.test(stored) ? stored.slice(4) : stored;
}

/** A dialable tel: link target ("+919922545467"). */
export function phoneHref(stored: string): string {
  return `tel:${stored.replace(/[^\d+]/g, '')}`;
}

export interface MemberFormValues {
  fullName: string;
  phone: string;
  notes: string;
}

export type MemberFormErrors = Partial<Record<keyof MemberFormValues, string>>;

/** @param initialPhone when editing, the phone as first shown; an untouched legacy value is not re-validated. */
export function validateMemberForm(values: MemberFormValues, initialPhone?: string): MemberFormErrors {
  const errors: MemberFormErrors = {};
  const fullName = values.fullName.trim();
  if (!fullName) errors.fullName = 'Enter the member’s full name.';
  else if (fullName.length > memberLimits.fullName) errors.fullName = `Name must be ${memberLimits.fullName} characters or fewer.`;

  const phoneUnchanged = initialPhone !== undefined && values.phone.trim() === initialPhone.trim();
  if (!values.phone.trim()) errors.phone = 'Enter a mobile number.';
  else if (!phoneUnchanged && !toIndianMobile(values.phone)) errors.phone = phoneErrorMessage;

  if (values.notes.trim().length > memberLimits.notes) errors.notes = `Notes must be ${memberLimits.notes} characters or fewer.`;
  return errors;
}

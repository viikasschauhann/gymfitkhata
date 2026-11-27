import type { PaymentListItem, PaymentMethod } from '../types/api';
import { formatCalendarDate } from './format';

export function methodLabel(method: PaymentMethod): string {
  return method === 'UPI' ? 'UPI' : 'Cash';
}

/** What a payment paid for, in words: "Three-month plan" or "For 7 Oct 2026, 7 Nov 2026". */
export function paymentPurpose(payment: Pick<PaymentListItem, 'membershipTerm' | 'allocations'>): string {
  if (payment.membershipTerm) return 'Three-month plan';
  if (payment.allocations.length === 0) return 'Monthly fee';
  return `For ${payment.allocations.map((allocation) => formatCalendarDate(allocation.billingPeriod.dueDate)).join(', ')}`;
}

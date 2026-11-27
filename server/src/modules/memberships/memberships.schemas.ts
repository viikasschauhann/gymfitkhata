import { z } from 'zod';
import { amountToPaise } from '../billing/money.js';

const amountSchema = z.string().regex(/^\d{1,6}(?:\.\d{1,2})?$/, 'Use a positive amount with at most two decimal places');
const paymentSchema = z.object({
  amount: amountSchema,
  method: z.enum(['CASH', 'UPI']),
  idempotencyKey: z.string().trim().min(8).max(191),
  receivedAt: z.iso.datetime().refine((value) => new Date(value).getTime() <= Date.now() + 5 * 60 * 1000, 'Received time cannot be in the future').optional(),
  reference: z.string().trim().max(191).optional(),
});

function validPlanPayment(value: { plan: 'MONTHLY' | 'THREE_MONTH'; payment?: z.infer<typeof paymentSchema> }): boolean {
  if (value.plan === 'THREE_MONTH') return value.payment?.amount === '2000' || value.payment?.amount === '2000.0' || value.payment?.amount === '2000.00';
  return !value.payment || (amountToPaise(value.payment.amount) > 0 && amountToPaise(value.payment.amount) <= 70_000);
}

export const startMembershipSchema = z.object({
  plan: z.enum(['MONTHLY', 'THREE_MONTH']),
  startDate: z.iso.date(),
  payment: paymentSchema.optional(),
}).refine(validPlanPayment, {
  path: ['payment'],
  message: 'Monthly payment cannot exceed ₹700; the three-month plan requires one full ₹2,000 payment',
}).refine((value) => value.plan !== 'THREE_MONTH' || Boolean(value.payment), {
  path: ['payment'],
  message: 'The three-month plan must be paid in full when it starts',
});

export const renewMembershipSchema = z.object({
  plan: z.enum(['MONTHLY', 'THREE_MONTH']),
  payment: paymentSchema.optional(),
}).refine(validPlanPayment, {
  path: ['payment'],
  message: 'Monthly payment cannot exceed ₹700; the three-month plan requires one full ₹2,000 payment',
}).refine((value) => value.plan !== 'THREE_MONTH' || Boolean(value.payment), {
  path: ['payment'],
  message: 'The three-month plan must be paid in full when it starts',
});

export const membershipIdSchema = z.string().trim().min(1).max(191);
export const terminateMembershipSchema = z.object({
  effectiveDate: z.iso.date(),
  policy: z.literal('NO_REFUND'),
});

export type StartMembershipInput = z.infer<typeof startMembershipSchema>;
export type RenewMembershipInput = z.infer<typeof renewMembershipSchema>;
export type PlanPaymentInput = z.infer<typeof paymentSchema>;

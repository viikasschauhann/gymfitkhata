import { z } from 'zod';
import { amountToPaise } from '../billing/money.js';

const amountMessage = 'Enter an amount in rupees, with at most two decimal places';
const amountSchema = z.string({ error: amountMessage }).regex(/^\d{1,8}(?:\.\d{1,2})?$/, amountMessage);

/** Allow a little clock drift between the phone and the server, but never a future-dated receipt. */
const futureToleranceMs = 5 * 60 * 1000;

export const recordPaymentSchema = z.object({
  memberId: z.string({ error: 'Select a member' }).trim().min(1, 'Select a member').max(191),
  amount: amountSchema,
  method: z.enum(['CASH', 'UPI'], { error: 'Choose cash or UPI' }),
  idempotencyKey: z.string().trim().min(8).max(191),
  receivedAt: z.iso
    .datetime({ error: 'Enter a valid date and time' })
    .refine((value) => new Date(value).getTime() <= Date.now() + futureToleranceMs, 'Received time cannot be in the future')
    .optional(),
  reference: z.string().trim().max(191, 'Reference must be 191 characters or fewer').optional(),
}).refine((value) => amountToPaise(value.amount) > 0, { path: ['amount'], message: 'Payment amount must be greater than zero' });

export const listPaymentsQuerySchema = z.object({
  memberId: z.string().trim().min(1).max(191).optional(),
  method: z.enum(['CASH', 'UPI']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const paymentIdSchema = z.string().trim().min(1).max(191);
export const correctPaymentSchema = z.object({
  reason: z.string({ error: 'Enter a reason of at least five characters' }).trim().min(5, 'Enter a reason of at least five characters').max(500, 'Reason must be 500 characters or fewer'),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;

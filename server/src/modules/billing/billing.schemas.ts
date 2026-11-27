import { z } from 'zod';

export const duePaymentsQuerySchema = z.object({
  window: z.enum(['OVERDUE', 'TODAY', 'UPCOMING', 'ALL']).default('OVERDUE'),
  /** Optional: only this member's billing periods (used by the record-payment screen). */
  memberId: z.string().trim().min(1).max(191).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export type DuePaymentsQuery = z.infer<typeof duePaymentsQuerySchema>;

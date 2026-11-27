import { z } from 'zod';
import { toIndianMobile } from './phone.js';

const phoneMessage = 'Enter a valid 10-digit Indian mobile number';

const phoneSchema = z
  .string({ error: phoneMessage })
  .max(32, phoneMessage)
  .refine((value) => toIndianMobile(value) !== null, phoneMessage)
  .transform((value) => toIndianMobile(value)!);

const memberFields = {
  fullName: z
    .string({ error: 'Enter the member’s full name' })
    .trim()
    .min(1, 'Enter the member’s full name')
    .max(191, 'Name must be 191 characters or fewer'),
  phone: phoneSchema,
  notes: z.string({ error: 'Notes must be text' }).trim().max(2_000, 'Notes must be 2,000 characters or fewer').nullable().optional(),
};

export const createMemberSchema = z.object(memberFields);
export const updateMemberSchema = z.object(memberFields).partial().refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update');
export const memberIdSchema = z.string().trim().min(1).max(191);
export const memberStatusSchema = z.object({ status: z.enum(['ACTIVE', 'INACTIVE']) });
export const listMembersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateMemberInput = z.infer<typeof createMemberSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type ListMembersQuery = z.infer<typeof listMembersQuerySchema>;

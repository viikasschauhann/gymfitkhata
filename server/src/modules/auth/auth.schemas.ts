import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(191).pipe(z.email()),
  password: z.string().min(1).max(128).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password is too long'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().max(191).pipe(z.email()),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(40).max(100),
  password: z.string().min(10).max(128).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must not exceed 72 UTF-8 bytes'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

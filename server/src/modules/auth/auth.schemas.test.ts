import { describe, expect, it } from 'vitest';
import { forgotPasswordSchema, loginSchema, resetPasswordSchema } from './auth.schemas.js';

describe('loginSchema', () => {
  it('normalizes email for consistent account lookup', () => {
    expect(loginSchema.parse({ email: '  TRAINER@example.com ', password: 'valid-password' }).email).toBe('trainer@example.com');
  });

  it('rejects malformed email and empty or oversized passwords', () => {
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'secret' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'trainer@example.com', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'trainer@example.com', password: 'x'.repeat(129) }).success).toBe(false);
  });
});

describe('password reset schemas', () => {
  it('normalizes forgot-password email addresses', () => {
    expect(forgotPasswordSchema.parse({ email: ' ADMIN@EXAMPLE.COM ' }).email).toBe('admin@example.com');
  });

  it('requires a bounded reset token and a password of at least 12 characters', () => {
    expect(resetPasswordSchema.safeParse({ token: 'a'.repeat(43), password: 'long-enough-password' }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ token: 'short', password: 'long-enough-password' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ token: 'a'.repeat(43), password: 'short' }).success).toBe(false);
  });
});

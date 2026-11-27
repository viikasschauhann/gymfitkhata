import { describe, expect, it } from 'vitest';
import { correctPaymentSchema, recordPaymentSchema } from './payments.schemas.js';

const valid = { memberId: 'member-1', amount: '700', method: 'CASH', idempotencyKey: 'pay-key-12345' } as const;

describe('recordPaymentSchema', () => {
  it('accepts whole and two-decimal rupee amounts', () => {
    expect(recordPaymentSchema.safeParse(valid).success).toBe(true);
    expect(recordPaymentSchema.safeParse({ ...valid, amount: '450.50' }).success).toBe(true);
  });

  it('rejects zero, negative, comma-formatted and over-precise amounts on the amount field', () => {
    for (const amount of ['0', '0.00', '-100', '1,000', '10.555', '']) {
      const result = recordPaymentSchema.safeParse({ ...valid, amount });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['amount']);
    }
  });

  it('accepts a past received time but rejects a future one', () => {
    const past = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const future = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    expect(recordPaymentSchema.safeParse({ ...valid, receivedAt: past }).success).toBe(true);
    const result = recordPaymentSchema.safeParse({ ...valid, receivedAt: future });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Received time cannot be in the future');
  });
});

describe('correctPaymentSchema', () => {
  it('requires a meaningful reason', () => {
    expect(correctPaymentSchema.safeParse({ reason: 'oops' }).success).toBe(false);
    expect(correctPaymentSchema.safeParse({ reason: 'Entered ₹700 instead of ₹500' }).success).toBe(true);
  });
});

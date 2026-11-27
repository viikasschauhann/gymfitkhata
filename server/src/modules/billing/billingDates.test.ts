import { describe, expect, it } from 'vitest';
import { billingDateForMonth, billingPeriodForMonth } from './billingDates.js';

describe('billingDateForMonth', () => {
  it('keeps the original anchor after clamping in February', () => {
    const anchor = new Date('2026-01-31T00:00:00.000Z');
    expect(billingDateForMonth(anchor, 1).toISOString()).toBe('2026-02-28T00:00:00.000Z');
    expect(billingDateForMonth(anchor, 2).toISOString()).toBe('2026-03-31T00:00:00.000Z');
    expect(billingDateForMonth(anchor, 3).toISOString()).toBe('2026-04-30T00:00:00.000Z');
  });

  it('handles leap years and year boundaries using calendar months', () => {
    const anchor = new Date('2024-01-31T00:00:00.000Z');
    expect(billingDateForMonth(anchor, 1).toISOString()).toBe('2024-02-29T00:00:00.000Z');
    expect(billingDateForMonth(anchor, 11).toISOString()).toBe('2024-12-31T00:00:00.000Z');
    expect(billingDateForMonth(anchor, 12).toISOString()).toBe('2025-01-31T00:00:00.000Z');
  });

  it('sets a billing period end on the day before the next anchored start', () => {
    const { start, end } = billingPeriodForMonth(new Date('2026-01-31T00:00:00.000Z'), 1);
    expect(start.toISOString()).toBe('2026-02-28T00:00:00.000Z');
    expect(end.toISOString()).toBe('2026-03-30T00:00:00.000Z');
  });

  it('rejects fractional month offsets', () => {
    expect(() => billingDateForMonth(new Date('2026-01-31T00:00:00.000Z'), 0.5)).toThrow(RangeError);
  });
});

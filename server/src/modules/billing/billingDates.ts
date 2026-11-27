/** Build a UTC calendar date while retaining the original day-of-month billing anchor. */
export function billingDateForMonth(anchorDate: Date, monthOffset: number): Date {
  if (!Number.isInteger(monthOffset)) throw new RangeError('monthOffset must be an integer');
  const year = anchorDate.getUTCFullYear();
  const month = anchorDate.getUTCMonth() + monthOffset;
  const targetMonthEnd = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(anchorDate.getUTCDate(), targetMonthEnd);
  return new Date(Date.UTC(year, month, day));
}

export function billingPeriodForMonth(anchorDate: Date, monthOffset: number): { start: Date; end: Date } {
  const start = billingDateForMonth(anchorDate, monthOffset);
  const nextStart = billingDateForMonth(anchorDate, monthOffset + 1);
  const end = new Date(nextStart.getTime() - 86_400_000);
  return { start, end };
}

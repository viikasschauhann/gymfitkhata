/** Convert an exact decimal currency string to integer paise without floating-point arithmetic. */
export function amountToPaise(amount: string): number {
  const [rupees, paise = ''] = amount.split('.');
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0'));
}

export function paiseToAmount(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) throw new RangeError('Amount must be a nonnegative integer number of paise');
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;
}

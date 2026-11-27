/**
 * Exact rupee arithmetic using integer paise. Amounts travel as decimal strings ("700", "450.50");
 * never use parseFloat on money.
 */

export function amountToPaise(amount: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (!match) return Number.NaN;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function paiseToAmount(paise: number): string {
  const whole = Math.floor(paise / 100);
  const rest = paise % 100;
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, '0')}`;
}

export function sumAmounts(amounts: string[]): number {
  return amounts.reduce((total, amount) => total + (amountToPaise(amount) || 0), 0);
}

/**
 * Cleans what the trainer typed ("₹1,000", " 450.5 ") into the API's amount format, or null if it isn't a
 * positive rupee amount with at most two decimal places.
 */
export function parseAmountInput(input: string): string | null {
  const cleaned = input.replace(/[₹,\s]/g, '');
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(cleaned)) return null;
  return amountToPaise(cleaned) > 0 ? cleaned : null;
}

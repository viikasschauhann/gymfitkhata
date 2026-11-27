const businessTimeZone = 'Asia/Kolkata';

const rupeeFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const calendarDateFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const timestampFormatter = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: businessTimeZone });
const todayFormatter = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: businessTimeZone });

/** Formats an exact decimal string ("700", "700.5", "700.50") as rupees without floating-point arithmetic on paise. */
export function formatRupees(amount: string): string {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (!match) return `₹${amount}`;
  const rupees = rupeeFormatter.format(Number(match[1]));
  const paise = (match[2] ?? '').padEnd(2, '0');
  return paise === '00' ? rupees : `${rupees}.${paise}`;
}

/** Formats a billing/calendar date. Only the YYYY-MM-DD part is used, so the viewer's time zone cannot shift the day. */
export function formatCalendarDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return value;
  return calendarDateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

/** Formats a real instant (e.g. when a payment was received) in the gym's local time. */
export function formatTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : timestampFormatter.format(date);
}

export function formatToday(): string {
  return todayFormatter.format(new Date());
}

export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0]![0]}${parts[parts.length - 1]![0]}` : (parts[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

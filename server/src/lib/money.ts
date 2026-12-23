/** Money the way the app shows it, for sentences written on the server. */
export function money(amount: number, currency = 'EUR', decimals?: 0 | 2): string {
  const cents = Math.round(amount * 100);
  // Yen and won have no cents.
  const wholeOnly = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits === 0;
  const digits = wholeOnly ? 0 : (decimals ?? (cents % 100 === 0 ? 0 : 2));
  // Rounded first, so -0.001 doesn't come out as "-€0".
  const value = (digits === 0 ? Math.round(cents / 100) : cents / 100) || 0;
  return new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/** Money the way the app shows it, for sentences written on the server. */
export function money(amount: number, currency = 'EUR', decimals?: 0 | 2): string {
  const digits = decimals ?? (Math.round(amount * 100) % 100 === 0 ? 0 : 2);
  return new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
}

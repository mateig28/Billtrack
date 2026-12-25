// Money and dates as the web app writes them (client/src/lib/format.ts).
export function formatMoney(amount: number, currency: string, opts: { decimals?: 0 } = {}): string {
  const natural = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const decimals = opts.decimals === 0 ? 0 : Math.min(2, natural);
  const scale = 10 ** decimals;
  return new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(
    Math.round((Number.isFinite(amount) ? amount : 0) * scale) / scale || 0,
  );
}

export const monthName = (month: number, style: 'long' | 'short' = 'long') => new Intl.DateTimeFormat('en', { month: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2000, month - 1, 1)));

/** "2026-12-03" → "3 Dec" */
export const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${monthName(m, 'short')}`;
};

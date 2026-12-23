/** The largest amount the API accepts. High on purpose: rent in some currencies runs into the millions. */
export const MAX_AMOUNT = 1_000_000_000_000;

/**
 * Reads an amount the way people type it: "12,50", "1,234.50", "1.234,50", "1 234". NaN when it isn't one.
 * The last separator is the decimal point, unless exactly three digits follow it: money has two decimals,
 * so "1,234" can only mean thousands.
 */
export function parseAmount(raw: string): number {
  const clean = raw.replace(/[\s'’]/g, '');
  if (/^\d+$/.test(clean)) return Number(clean);
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d{0,2})?$/.test(clean)) return Number(clean.replace(/,/g, ''));
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d{0,2})?$/.test(clean)) return Number(clean.replace(/\./g, '').replace(',', '.'));
  if (/^(\d+[.,]\d{0,2}|[.,]\d{1,2})$/.test(clean)) return Number(clean.replace(',', '.'));
  return NaN;
}

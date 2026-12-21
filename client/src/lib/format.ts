// Shared formatting helpers. Always format money and dates through these.

export const DEFAULT_CURRENCY = 'EUR';

// The signed-in user's currency. AuthContext keeps it in sync, so formatMoney(amount) "just works" everywhere.
let currentCurrency = DEFAULT_CURRENCY;
export function setCurrentCurrency(currency: string | null | undefined) {
  currentCurrency = currency || DEFAULT_CURRENCY;
}
export function getCurrentCurrency(): string {
  return currentCurrency;
}

/** Symbol for the current currency, e.g. "€" — for input adornments. */
export function currencySymbol(currency: string = currentCurrency): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
    .formatToParts(0)
    .find((p) => p.type === 'currency')?.value ?? currency;
}

const moneyFormatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(
  amount: number,
  currency: string = currentCurrency,
  opts: { decimals?: 0 | 2; signed?: boolean } = {},
): string {
  const decimals = opts.decimals ?? 2;
  const key = `${currency}|${decimals}|${opts.signed ? 1 : 0}`;
  let fmt = moneyFormatters.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      signDisplay: opts.signed ? 'exceptZero' : 'auto',
    });
    moneyFormatters.set(key, fmt);
  }
  const rounded = Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100;
  return fmt.format(rounded);
}

/** Compact amount for chart axes: €1.2K */
export function formatMoneyCompact(amount: number, currency: string = currentCurrency): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(amount);
}

export function formatDate(date: string | Date, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  return new Intl.DateTimeFormat('en', opts).format(new Date(date));
}

export function formatMonth(month: number, year: number, style: 'long' | 'short' = 'long'): string {
  return new Intl.DateTimeFormat('en', { month: style, year: 'numeric' }).format(new Date(year, month - 1, 1));
}

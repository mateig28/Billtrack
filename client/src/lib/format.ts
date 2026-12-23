// Shared formatting helpers. Always format money and dates through these.

const DEFAULT_CURRENCY = 'EUR';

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

const minorUnitsCache = new Map<string, number>();
function minorUnits(currency: string): number {
  let n = minorUnitsCache.get(currency);
  if (n === undefined) {
    n = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
    minorUnitsCache.set(currency, n);
  }
  return n;
}

const moneyFormatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(
  amount: number,
  currency: string = currentCurrency,
  opts: { decimals?: 0 | 2; signed?: boolean } = {},
): string {
  // Yen and won have no cents, so they never show any.
  const decimals = opts.decimals === 0 ? 0 : Math.min(2, minorUnits(currency));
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
  const scale = 10 ** decimals;
  // Rounded first, so -0.001 doesn't come out as "-€0".
  return fmt.format(Math.round((Number.isFinite(amount) ? amount : 0) * scale) / scale || 0);
}

/** A delay in the unit people think in: "12 days", "4 months", "3 years". */
export function formatDelay(days: number): string {
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (days < 60) return unit(days, 'day');
  if (days < 730) return unit(Math.round(days / 30.4), 'month');
  if (days < 3650) return unit(Math.round(days / 365), 'year');
  return 'more than 10 years';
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

import { formatMoney } from '@/lib/format';

/** Whole amounts for projections: cents are noise ten years out. */
export const whole = (amount: number) => formatMoney(amount, undefined, { decimals: 0 });

/** Cents only when there are some. */
export const exact = (amount: number) => formatMoney(amount, undefined, { decimals: Number.isInteger(amount) ? 0 : 2 });

const counter = new Intl.NumberFormat('en');

/** A friendly round count: 1,937 → "1,900". */
export function roughCount(n: number): string {
  const unit = n >= 1000 ? 100 : n >= 100 ? 10 : 1;
  return counter.format(Math.floor(n / unit) * unit);
}

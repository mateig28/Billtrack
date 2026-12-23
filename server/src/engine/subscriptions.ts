// Finds repeating charges the user isn't tracking yet. Pure functions, no database.
import { median } from './forecast';
import { round2 } from './math';

export interface Charge {
  id: string;
  /** Normalized merchant, the grouping key. */
  key: string;
  name: string;
  amount: number;
  date: Date;
  categoryId: string;
  category: string;
}

export type Cadence = 'weekly' | 'monthly' | 'yearly';

const CADENCES: { name: Cadence; days: number; slack: number; perYear: number }[] = [
  { name: 'weekly', days: 7, slack: 2, perYear: 52 },
  { name: 'monthly', days: 30, slack: 4, perYear: 12 },
  { name: 'yearly', days: 365, slack: 10, perYear: 1 },
];

// Rent is a fixed cost, and a weekly shop or a Friday coffee is a habit: neither is a subscription.
const NOT_SUBSCRIPTIONS = ['Rent & Bills', 'Groceries', 'Eating Out', 'Food Delivery', 'Transport'];

export interface Detected {
  key: string;
  name: string;
  amount: number;
  frequency: Cadence;
  count: number;
  lastDate: Date;
  yearly: number;
  categoryId: string;
  category: string;
  chargeIds: string[];
  /** Set when the price went up along the way. */
  was: number | null;
}

/** The charges since the last price change, when the price moved exactly once and was fixed before and after. */
function sincePriceChange(list: Charge[]): Charge[] {
  const at = list.findIndex((c, i) => i > 0 && c.amount !== list[i - 1].amount);
  if (at < 1) return list;
  const [before, after] = [list.slice(0, at), list.slice(at)];
  const ratio = after[0].amount / before[0].amount;
  return after.every((c) => c.amount === after[0].amount) && ratio > 0.65 && ratio < 1.5 ? after : list;
}

/** At least 3 charges, a steady rhythm, a steady amount (±10%, or one price change) and still recent. */
export function detectSubscriptions(charges: Charge[], exclude: Set<string>, now = new Date()): Detected[] {
  const groups = new Map<string, Charge[]>();
  for (const c of charges) {
    if (!c.key || exclude.has(c.key) || NOT_SUBSCRIPTIONS.includes(c.category)) continue;
    groups.set(c.key, [...(groups.get(c.key) ?? []), c]);
  }
  const found: Detected[] = [];
  for (const [key, list] of groups) {
    if (list.length < 3) continue;
    list.sort((a, b) => a.date.getTime() - b.date.getTime());
    const gaps = list.slice(1).map((c, i) => (c.date.getTime() - list[i].date.getTime()) / 86_400_000);
    const cadence = CADENCES.find((c) => gaps.every((g) => Math.abs(g - c.days) <= c.slack));
    if (!cadence) continue;
    const steady = sincePriceChange(list);
    const typical = median(steady.map((c) => c.amount));
    if (steady.some((c) => Math.abs(c.amount - typical) > typical * 0.1)) continue;
    const last = list[list.length - 1];
    if ((now.getTime() - last.date.getTime()) / 86_400_000 > cadence.days * 1.5) continue; // stopped
    found.push({
      key,
      name: last.name,
      amount: last.amount,
      frequency: cadence.name,
      count: list.length,
      lastDate: last.date,
      yearly: round2(last.amount * cadence.perYear),
      categoryId: last.categoryId,
      category: last.category,
      chargeIds: list.map((c) => c.id),
      was: last.amount > list[0].amount * 1.05 ? list[0].amount : null,
    });
  }
  return found.sort((a, b) => b.yearly - a.yearly);
}

/** Latest charge more than 5% above the one before. */
export function priceIncrease(amounts: number[]): { from: number; to: number } | null {
  if (amounts.length < 2) return null;
  const [from, to] = amounts.slice(-2);
  return to > from * 1.05 ? { from, to } : null;
}

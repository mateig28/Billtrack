import { categoryColor } from '@/lib/categories';
import type { Transaction } from '@/types';
import { isMoneyIn } from '@/lib/money-direction';

/** Transactions as the API returns them now (newer fields are optional so older rows still type-check). */
export type ActivityTransaction = Transaction & {
  merchant?: string | null;
  source?: string | null;
  recurringRuleId?: string | null;
  importBatchId?: string | null;
};

export const SOURCE_LABELS: Record<string, string> = {
  manual: 'Added by hand',
  csv: 'Imported',
  snap: 'Snapped',
  recurring: 'Repeating',
  demo: 'Demo data',
};

export function sourceLabel(source?: string | null): string {
  return SOURCE_LABELS[source ?? 'manual'] ?? 'Added by hand';
}

export function paymentLabel(method?: string | null): string | null {
  if (method === 'card') return 'Card';
  if (method === 'cash') return 'Cash';
  return null;
}

/** Best one-line title for a transaction: merchant, else note, else the category name. */
export function transactionTitle(t: ActivityTransaction): string {
  return t.merchant?.trim() || t.note?.trim() || t.category.name;
}

/** Signed amount for totals: income +, expense/savings −. */
export function signedAmount(t: Pick<Transaction, 'type' | 'amount'>): number {
  return isMoneyIn(t.type) ? t.amount : -t.amount;
}

/** Local YYYY-MM-DD for a date (no UTC shift). */
export function toDateInput(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Day key for grouping (local date). */
export function dayKey(iso: string): string {
  return toDateInput(new Date(iso));
}

/** Category icon color, pulled toward the text color so pale chart tokens stay readable in both themes. */
export function iconColor(color?: string | null): string {
  return `color-mix(in srgb, ${categoryColor(color)} 65%, var(--text))`;
}

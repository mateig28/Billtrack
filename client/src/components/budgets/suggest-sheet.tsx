import { useEffect, useMemo, useState } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';
import { formatMoney, formatMonth } from '@/lib/format';
import api, { apiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { Category } from '@/types';
import { parseAmount } from '@/lib/amount';
import { MoneyInput } from './money-input';

// Shares of monthly income per category (~70% spent, the rest left for saving)
const SUGGESTED_SHARES: Record<string, number> = {
  Groceries: 0.15,
  'Eating Out': 0.08,
  'Food Delivery': 0.05,
  Transport: 0.08,
  Shopping: 0.07,
  'Clothes & Sneakers': 0.06,
  'Tech & Gaming': 0.05,
  Subscriptions: 0.04,
  Entertainment: 0.06,
  'Health & Fitness': 0.03,
  'Personal Care': 0.03,
};

interface SuggestSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Expense categories without a budget this month. */
  available: Category[];
  /** Income logged this month, or the profile's monthly income as a fallback. */
  income: number;
  incomeSource: 'month' | 'profile';
  month: number;
  year: number;
  onSaved: () => void;
}

/** "Suggest budgets from my income": splits income into sensible limits for every unbudgeted category. */
export function SuggestSheet({ open, onOpenChange, available, income, incomeSource, month, year, onSaved }: SuggestSheetProps) {
  const { showToast } = useToast();
  const suggestable = useMemo(() => available.filter((c) => SUGGESTED_SHARES[c.name]), [available]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!open) return;
    setError(undefined);
    const init: Record<string, string> = {};
    suggestable.forEach((c) => {
      init[c.id] = String(Math.max(1, Math.round(income * SUGGESTED_SHARES[c.name])));
    });
    setValues(init);
  }, [open, suggestable, income]);

  const total = suggestable.reduce((s, c) => {
    const v = parseAmount(values[c.id] ?? '');
    return s + (Number.isFinite(v) ? v : 0);
  }, 0);

  const apply = async () => {
    const rows = suggestable
      .map((c) => ({ c, v: parseAmount(values[c.id] ?? '') }))
      .filter((r) => Number.isFinite(r.v) && r.v > 0);
    if (rows.length === 0) {
      setError('Fill in at least one limit above zero.');
      return;
    }
    setSaving(true);
    try {
      await Promise.all(
        rows.map((r) => api.post('/finance/budgets', { categoryId: r.c.id, amount: r.v, month, year })),
      );
      showToast(`${rows.length} budget${rows.length === 1 ? '' : 's'} set. Tweak any of them anytime.`);
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(apiErrorMessage(err, 'Couldn’t save those budgets. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const noIncome = income <= 0;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Suggested budgets"
      description={
        noIncome
          ? 'We need an income to split. Log some income this month or add it in Settings.'
          : `About 70% of ${formatMoney(income, undefined, { decimals: 0 })} ${
              incomeSource === 'month' ? `income in ${formatMonth(month, year)}` : 'monthly income'
            }, leaving the rest for saving. Edit anything.`
      }
      footer={
        <>
          <Button variant="secondary" className="flex-1" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button className="flex-1" onClick={apply} loading={saving} disabled={noIncome || suggestable.length === 0}>
            Apply {suggestable.length > 0 ? suggestable.length : ''} budgets
          </Button>
        </>
      }
    >
      {noIncome ? null : suggestable.length === 0 ? (
        <p className="rounded-md bg-surface-2 p-3 text-sm text-text-2">
          Your main categories already have budgets. Nothing left to suggest.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {suggestable.map((c) => (
            <div key={c.id} className="flex items-center gap-3">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-full"
                style={{ background: categoryTint(c.color, 18), color: categoryColor(c.color) }}
              >
                <CategoryIcon icon={c.icon} size={17} />
              </span>
              <label htmlFor={`suggest-${c.id}`} className="min-w-0 flex-1 truncate text-sm text-text">
                {c.name}
              </label>
              <div className="w-28 shrink-0">
                <MoneyInput
                  id={`suggest-${c.id}`}
                  value={values[c.id] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [c.id]: e.target.value }))}
                  className="h-11 text-right"
                />
              </div>
            </div>
          ))}
          <div className="mt-2 flex items-center justify-between border-t border-border pt-3 text-sm">
            <span className="text-text-2">Total</span>
            <span className="tabular font-semibold text-text">{formatMoney(total)}</span>
          </div>
          {error && (
            <p className="text-caption text-negative" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}

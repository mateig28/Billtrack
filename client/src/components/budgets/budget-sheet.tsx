import { useEffect, useState, type FormEvent } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/input';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';
import { formatMoney, formatMonth } from '@/lib/format';
import api, { apiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';
import type { BudgetEntry, Category } from '@/types';
import { MAX_AMOUNT, parseAmount } from '@/lib/amount';
import { MoneyInput } from './money-input';

export type BudgetSheetMode = { kind: 'add'; categoryId?: string } | { kind: 'edit'; budget: BudgetEntry };

interface BudgetSheetProps {
  mode: BudgetSheetMode | null;
  onClose: () => void;
  /** Expense categories that don't have a budget this month yet. */
  available: Category[];
  month: number;
  year: number;
  /** Spent so far this month, per category id. */
  spentByCategory: Record<string, number>;
  onSaved: () => void;
}

export function BudgetSheet({ mode, onClose, available, month, year, spentByCategory, onSaved }: BudgetSheetProps) {
  const { showToast } = useToast();
  const [categoryId, setCategoryId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  // Reset the form every time the sheet opens
  useEffect(() => {
    if (!mode) return;
    setError(undefined);
    if (mode.kind === 'edit') {
      setCategoryId(mode.budget.categoryId);
      setAmount(String(mode.budget.amount));
    } else {
      setCategoryId(mode.categoryId ?? '');
      setAmount('');
    }
  }, [mode]);

  const editing = mode?.kind === 'edit' ? mode.budget : null;
  const spent = categoryId ? spentByCategory[categoryId] ?? 0 : 0;
  const selectedName = editing?.category.name ?? available.find((c) => c.id === categoryId)?.name;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing && !categoryId) {
      setError('Pick a category first.');
      return;
    }
    const value = parseAmount(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter a limit above zero.');
      return;
    }
    if (value > MAX_AMOUNT) {
      setError('That amount is too large.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/finance/budgets/${editing.id}`, { amount: value });
        showToast(`${editing.category.name} limit updated`);
      } else {
        await api.post('/finance/budgets', { categoryId, amount: value, month, year });
        showToast(`${selectedName ?? 'Budget'} budget set`);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err, 'Couldn’t save that budget. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={!!mode}
      onOpenChange={(o) => !o && onClose()}
      title={editing ? `Edit ${editing.category.name}` : 'New budget'}
      description={editing ? `Monthly limit for ${formatMonth(month, year)}.` : `Pick a category and a limit for ${formatMonth(month, year)}.`}
    >
      <form id="budget-form" onSubmit={submit} className="flex flex-col gap-5" noValidate>
        {!editing && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-caption font-medium text-text-2">Category</legend>
            {available.length === 0 ? (
              <p className="rounded-md bg-surface-2 p-3 text-sm text-text-2">
                Every spending category already has a budget this month. Overachiever.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {available.map((c) => {
                  const selected = c.id === categoryId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setCategoryId(c.id);
                        setError(undefined);
                      }}
                      className={cn(
                        'flex min-h-12 items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm font-medium outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
                        selected
                          ? 'border-brand-soft/60 bg-brand-tint text-text'
                          : 'border-border bg-surface-2 text-text-2 hover:border-border-strong hover:text-text',
                      )}
                    >
                      <span
                        className="grid size-7 shrink-0 place-items-center rounded-full"
                        style={{ background: categoryTint(c.color, 18), color: categoryColor(c.color) }}
                      >
                        <CategoryIcon icon={c.icon} size={15} />
                      </span>
                      <span className="line-clamp-2">{c.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
        )}

        <Field
          label="Monthly limit"
          htmlFor="budget-amount"
          error={error}
          hint={categoryId ? `You've spent ${formatMoney(spent)} here in ${formatMonth(month, year)}.` : undefined}
        >
          <MoneyInput
            id="budget-amount"
            large
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError(undefined);
            }}
            aria-invalid={!!error || undefined}
          />
        </Field>

        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" loading={saving} disabled={!editing && available.length === 0}>
            {editing ? 'Save limit' : 'Set budget'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

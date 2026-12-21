import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress';
import { Money } from '@/components/ui/money';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BudgetEntry } from '@/types';

export type BudgetTone = 'brand' | 'caution' | 'negative';

export interface BudgetStatus {
  pct: number;
  tone: BudgetTone;
  label: string;
}

/** ok → brand, ≥80% → caution, >100% → negative (expense). */
export function budgetStatus(spent: number, limit: number, daysLeft?: number): BudgetStatus {
  const pct = limit > 0 ? (spent / limit) * 100 : 0;
  if (spent > limit) {
    return { pct, tone: 'negative', label: `Over by ${formatMoney(spent - limit)}` };
  }
  if (pct >= 80) {
    return { pct, tone: 'caution', label: pct >= 99.5 ? 'Maxed out — that’s the limit' : `Careful — ${Math.round(pct)}% used` };
  }
  const left = limit - spent;
  if (daysLeft && daysLeft > 1 && left > 0) {
    return { pct, tone: 'brand', label: `On track · ${formatMoney(left / daysLeft)}/day for ${daysLeft} days` };
  }
  return { pct, tone: 'brand', label: 'On track' };
}

interface BudgetCardProps {
  budget: BudgetEntry;
  daysLeft?: number;
  onEdit: () => void;
  onDelete: () => void;
}

export function BudgetCard({ budget, daysLeft, onEdit, onDelete }: BudgetCardProps) {
  const { pct, tone, label } = budgetStatus(budget.spent, budget.amount, daysLeft);
  const over = budget.spent > budget.amount;

  return (
    <article
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
      aria-label={`${budget.category.name} budget`}
    >
      <div className="flex items-center gap-3">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-full"
          style={{ background: categoryTint(budget.category.color, 18), color: categoryColor(budget.category.color) }}
        >
          <CategoryIcon icon={budget.category.icon} size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-text">{budget.category.name}</h3>
          <p className="text-caption text-text-3">
            <Money amount={budget.spent} className="text-text-2" /> of <Money amount={budget.amount} decimals={0} />
          </p>
        </div>
        <div className="flex shrink-0 items-center">
          <Button variant="ghost" size="icon-sm" className="size-10" aria-label={`Edit ${budget.category.name} budget`} onClick={onEdit}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-sm" className="size-10" aria-label={`Delete ${budget.category.name} budget`} onClick={onDelete}>
            <Trash2 />
          </Button>
        </div>
      </div>

      <ProgressBar value={pct} tone={tone} className="h-2" aria-label={`${Math.round(pct)}% of the ${budget.category.name} budget used`} />

      <div className="flex items-center justify-between gap-3 text-caption">
        <span
          className={cn(
            'font-medium',
            tone === 'negative' && 'text-negative',
            tone === 'caution' && 'text-caution',
            tone === 'brand' && 'text-text-2',
          )}
        >
          {label}
        </span>
        <span className="shrink-0 text-text-3">
          {over ? (
            <span className="tabular">{Math.round(pct)}%</span>
          ) : (
            <>
              <Money amount={budget.remaining} className="text-text" /> left
            </>
          )}
        </span>
      </div>
    </article>
  );
}

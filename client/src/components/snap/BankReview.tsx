import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Category } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CategoryPicker } from './CategoryPicker';
import type { BankRow, CommitPayload, SnapDone } from './types';

interface Props {
  rows: BankRow[];
  categories: Category[];
  saving: boolean;
  onSave: (payload: CommitPayload, done: SnapDone) => void;
  onRetake: () => void;
}

interface RowDraft extends BankRow {
  include: boolean;
  categoryId: string;
}

/** Step 3 for a banking screenshot: a list of transactions to include, each with a category. */
export function BankReview({ rows, categories, saving, onSave, onRetake }: Props) {
  const firstOf = useMemo(() => {
    const pick = (type: 'income' | 'expense') => {
      const list = categories.filter((c) => c.type === type);
      return (list.find((c) => c.name === (type === 'income' ? 'Other Income' : 'Other')) ?? list[0])?.id ?? '';
    };
    return { income: pick('income'), expense: pick('expense') };
  }, [categories]);

  const [drafts, setDrafts] = useState<RowDraft[]>(() =>
    rows.map((r) => {
      const valid = r.suggestion && categories.some((c) => c.id === r.suggestion!.categoryId && c.type === r.type);
      return { ...r, include: !r.duplicate, categoryId: valid ? r.suggestion!.categoryId : firstOf[r.type] };
    }),
  );

  const update = (i: number, patch: Partial<RowDraft>) => setDrafts((l) => l.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const chosen = drafts.filter((r) => r.include);
  const out = chosen.filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount, 0);
  const inn = chosen.filter((r) => r.type === 'income').reduce((s, r) => s + r.amount, 0);
  const dupCount = drafts.filter((r) => r.duplicate).length;

  const submit = () => {
    if (!chosen.length) return;
    const remember = new Map<string, string>();
    for (const r of chosen) {
      if (r.suggestion && r.categoryId !== r.suggestion.categoryId && r.merchantKey) remember.set(r.merchantKey, r.categoryId);
    }
    onSave(
      {
        source: 'snap',
        label: 'Bank screenshot',
        rowCount: drafts.length,
        duplicateCount: dupCount,
        rows: chosen.map((r) => ({
          date: r.date,
          description: r.description.slice(0, 200),
          merchant: (r.suggestion?.cleanName || r.cleanName || '').slice(0, 80) || null,
          merchantKey: r.merchantKey,
          amount: r.amount,
          type: r.type,
          categoryId: r.categoryId,
          importHash: r.importHash,
          aiCategorized: r.suggestion?.via === 'ai' && r.categoryId === r.suggestion.categoryId,
        })),
        remember: [...remember.entries()].map(([merchantKey, categoryId]) => ({ merchantKey, categoryId })),
      },
      { count: chosen.length, total: Math.round((out - inn) * 100) / 100, merchant: null },
    );
  };

  return (
    <div className="flex flex-col gap-4" data-testid="snap-bank-review">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-text-2">
          We found <span className="font-semibold text-text">{drafts.length}</span> transaction{drafts.length === 1 ? '' : 's'}.
          {dupCount > 0 && ` ${dupCount} already in Vireo, so we left ${dupCount === 1 ? 'it' : 'them'} out.`}
        </p>
      </div>

      <ul className="flex flex-col gap-2">
        {drafts.map((r, i) => {
          const name = r.suggestion?.cleanName || r.cleanName || r.description;
          return (
            <li
              key={`${r.importHash}-${i}`}
              className={cn(
                'flex flex-col gap-2.5 rounded-lg border p-3 transition-colors duration-(--dur-fast) ease-vireo',
                r.include ? 'border-border bg-surface' : 'border-border/60 bg-surface-2/60',
              )}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={r.include}
                  aria-label={`Include ${name}`}
                  onClick={() => update(i, { include: !r.include })}
                  className="-m-1.5 grid size-11 shrink-0 place-items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    className={cn(
                      'grid size-5.5 place-items-center rounded-sm border transition-colors duration-(--dur-fast) ease-vireo',
                      r.include ? 'border-brand bg-brand text-on-brand' : 'border-border-strong bg-surface-3',
                    )}
                  >
                    {r.include && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                  </span>
                </button>
                <div className={cn('flex min-w-0 flex-1 flex-col', !r.include && 'opacity-60')}>
                  <span className="truncate text-sm font-medium text-text">{name}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-caption text-text-3">
                    {formatDate(r.date)}
                    {name !== r.description && <span className="truncate">· {r.description}</span>}
                  </span>
                </div>
                <Money amount={r.amount} kind={r.type} className={cn('text-sm font-semibold', !r.include && 'opacity-60')} />
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-8">
                <CategoryPicker
                  size="sm"
                  categories={categories}
                  type={r.type}
                  value={r.categoryId}
                  onChange={(id) => update(i, { categoryId: id })}
                  suggested={!!r.suggestion && r.categoryId === r.suggestion.categoryId}
                  forLabel={name}
                  disabled={!r.include}
                />
                {r.duplicate && (
                  <Badge tone="outline">
                    <Copy className="size-3" aria-hidden="true" />
                    Already in Vireo
                  </Badge>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+0.5rem)] z-10 flex flex-col gap-3 rounded-xl border border-border bg-surface p-3 shadow-float sm:flex-row sm:items-center sm:justify-between lg:bottom-4">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-text-2">
          <span>
            Money out <Money amount={out} kind="expense" className="font-semibold" />
          </span>
          {inn > 0 && (
            <span>
              Money in <Money amount={inn} kind="income" className="font-semibold" />
            </span>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="ghost" onClick={onRetake} disabled={saving}>
            Retake
          </Button>
          <Button onClick={submit} loading={saving} disabled={!chosen.length} data-testid="snap-save">
            <Check aria-hidden="true" />
            Add {chosen.length} transaction{chosen.length === 1 ? '' : 's'}
          </Button>
        </div>
      </div>
    </div>
  );
}

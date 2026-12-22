import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Radar, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Money } from '@/components/ui/money';
import { CategoryBubble } from '@/components/activity/TransactionRow';
import { ConfirmSheet } from '@/components/budgets/confirm-sheet';
import type { CommitResult, ImportCategory } from './types';

interface SuccessStepProps {
  result: CommitResult;
  categories: ImportCategory[];
  activityHref: string;
  undoing: boolean;
  onUndo: () => void;
  onAnother: () => void;
}

export function SuccessStep({ result, categories, activityHref, undoing, onUndo, onAnother }: SuccessStepProps) {
  const [confirm, setConfirm] = useState(false);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const top = result.topCategories;
  const max = Math.max(1, ...top.map((t) => t.total));

  return (
    <div className="flex flex-col gap-4">
      <Card className="items-center gap-4 py-8 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-brand-tint text-brand-soft">
          <CheckCircle2 className="size-7" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display-tight text-2xl text-text">
            {result.imported === 0 ? 'Nothing new to add' : `${result.imported} ${result.imported === 1 ? 'transaction' : 'transactions'} imported`}
          </h2>
          <p className="text-sm text-text-2">
            {result.imported === 0
              ? 'Everything you picked was already in Vireo. No double counting.'
              : result.skippedDuplicates > 0
                ? `Done. We skipped ${result.skippedDuplicates} that ${result.skippedDuplicates === 1 ? 'was' : 'were'} already there.`
                : 'Done. That’s a lot of typing you didn’t have to do.'}
          </p>
        </div>
        <div className="grid w-full max-w-sm grid-cols-2 gap-3">
          <div className="flex flex-col gap-1 rounded-md border border-border bg-surface-2 px-3 py-3">
            <span className="label-caps">Money in</span>
            <Money amount={result.moneyIn} kind="income" display className="text-xl" />
          </div>
          <div className="flex flex-col gap-1 rounded-md border border-border bg-surface-2 px-3 py-3">
            <span className="label-caps">Money out</span>
            <Money amount={result.moneyOut} kind="expense" display className="text-xl" />
          </div>
        </div>
      </Card>

      {top.length > 0 && (
        <Card className="gap-3">
          <h3 className="label-caps">Where it went</h3>
          <ul className="flex flex-col gap-3">
            {top.map((t) => {
              const c = catById.get(t.id);
              return (
                <li key={t.id} className="flex items-center gap-3">
                  <CategoryBubble icon={c?.icon ?? null} color={c?.color ?? null} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-medium text-text">{t.name}</span>
                      <Money amount={t.total} className="text-sm font-semibold" />
                    </div>
                    <span className="h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                      <span className="block h-full rounded-full bg-brand-soft" style={{ width: `${(t.total / max) * 100}%` }} />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <p className="inline-flex items-center gap-2 px-1 text-caption text-text-3">
        <Radar className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        Soon Vireo will spot subscriptions hiding in your imports.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row-reverse sm:justify-between">
        <Button asChild>
          <Link to={activityHref}>
            See in Activity
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        <div className="flex flex-col gap-2 sm:flex-row">
          {result.imported > 0 && (
            <Button variant="secondary" onClick={() => setConfirm(true)} loading={undoing}>
              <Undo2 aria-hidden="true" />
              Undo import
            </Button>
          )}
          <Button variant="ghost" onClick={onAnother} disabled={undoing}>
            Import another file
          </Button>
        </div>
      </div>

      <ConfirmSheet
        open={confirm}
        onOpenChange={setConfirm}
        title="Undo this import?"
        description={`We’ll remove the ${result.imported} ${result.imported === 1 ? 'transaction' : 'transactions'} it added. Nothing else changes.`}
        confirmLabel="Undo import"
        loading={undoing}
        onConfirm={() => {
          onUndo();
          setConfirm(false);
        }}
      />
    </div>
  );
}

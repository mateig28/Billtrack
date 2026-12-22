import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Radar, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Money } from '@/components/ui/money';
import { CategoryBubble } from '@/components/activity/TransactionRow';
import { ConfirmSheet } from '@/components/budgets/confirm-sheet';
import api from '@/lib/api';
import type { CommitResult, ImportCategory } from './types';

interface SuccessStepProps {
  result: CommitResult;
  categories: ImportCategory[];
  activityHref: string;
  undoing: boolean;
  onUndo: () => void;
  onAnother: () => void;
}

/** "We spotted N possible subscriptions": says nothing when there are none or the check fails. */
function SpottedSubscriptions() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let live = true;
    api
      .get<{ suggestions: unknown[] }>('/subscriptions')
      .then(({ data }) => live && setCount(data.suggestions?.length ?? 0))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (count === 0) return null;
  return (
    <Link
      to="/activity?tab=subscriptions"
      className="flex min-h-11 items-center gap-3 rounded-lg border border-brand-soft/30 bg-surface px-4 py-3 text-sm text-text outline-none transition-colors duration-(--dur-fast) ease-vireo hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Radar className="size-4.5 shrink-0 text-brand-soft" strokeWidth={1.75} aria-hidden="true" />
      <span className="flex-1">
        We spotted {count} possible {count === 1 ? 'subscription' : 'subscriptions'}
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand-soft">
        Review
        <ArrowRight className="size-4" aria-hidden="true" />
      </span>
    </Link>
  );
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

      <SpottedSubscriptions />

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

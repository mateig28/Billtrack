import { ArrowRight, Camera, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/format';
import { Money } from '@/components/ui/money';
import type { SnapDone } from './types';

interface Props {
  done: SnapDone;
  onAgain: () => void;
  onActivity: () => void;
}

export function snapHeadline(d: SnapDone): string {
  if (d.merchant) return `Snapped! ${formatMoney(d.total)} at ${d.merchant} added`;
  return `Snapped! ${d.count} transaction${d.count === 1 ? '' : 's'} added`;
}

/** Step 4: saved. */
export function SnapSuccess({ done, onAgain, onActivity }: Props) {
  return (
    <div className="flex flex-col items-center gap-5 rounded-xl border border-border bg-surface px-5 py-10 text-center" data-testid="snap-success">
      <span className="grid size-16 place-items-center rounded-full bg-brand text-on-brand shadow-float motion-safe:animate-in motion-safe:zoom-in-50 motion-safe:duration-300">
        <Check className="size-8" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <div className="flex max-w-sm flex-col gap-1.5">
        <h2 className="font-display-tight text-2xl text-text">
          {done.merchant ? (
            <>
              Snapped! <Money amount={done.total} className="font-semibold" /> at {done.merchant} added
            </>
          ) : (
            snapHeadline(done)
          )}
        </h2>
        <p className="text-sm text-text-2">
          {done.count > 1 && done.merchant
            ? `Split into ${done.count} expenses, each in its own category.`
            : 'It’s in your Activity with a little “Snapped” tag. Budgets already know.'}
        </p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-2 sm:flex-row">
        <Button size="lg" className="sm:flex-1" onClick={onAgain} data-testid="snap-again">
          <Camera aria-hidden="true" />
          Snap another
        </Button>
        <Button size="lg" variant="secondary" className="sm:flex-1" onClick={onActivity}>
          See in Activity
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

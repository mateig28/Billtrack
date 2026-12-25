import { CheckCircle2 } from 'lucide-react';
import { Money } from '@/components/ui/money';
import { formatDate } from '@/lib/format';
import type { Goal } from './types';

/** ", in 4 months": how long the goal took, when that's known. */
function timeTaken(from: string | undefined, to: string): string {
  const days = from ? (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000 : 0;
  if (days < 7) return '';
  const months = Math.round(days / 30.44);
  return months >= 1 ? `, in ${months} ${months === 1 ? 'month' : 'months'}` : `, in ${Math.round(days / 7)} weeks`;
}

/** The trophy cabinet: every goal that was reached. */
export function CompletedGoals({ goals }: { goals: Goal[] }) {
  if (!goals.length) return null;
  return (
    <section aria-labelledby="completed-heading" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="completed-heading" className="label-caps">
          Completed
        </h2>
        <span className="text-caption text-text-3">
          {goals.length} {goals.length === 1 ? 'goal' : 'goals'}, <Money amount={goals.reduce((s, g) => s + g.targetAmount, 0)} decimals={0} /> reached
        </span>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {goals.map((g) => (
          <li key={g.id} className="flex items-center gap-3.5 rounded-lg border border-border bg-surface p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-tint text-positive">
              <CheckCircle2 className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium text-text">{g.name}</span>
              {g.completedAt && (
                <span className="text-caption text-text-3">
                  Reached {formatDate(g.completedAt)}
                  {timeTaken(g.createdAt, g.completedAt)}
                </span>
              )}
            </div>
            <Money amount={g.targetAmount} decimals={0} className="text-sm font-semibold text-text" />
          </li>
        ))}
      </ul>
    </section>
  );
}

import { Link } from 'react-router-dom';
import { Target } from 'lucide-react';
import { Money } from '@/components/ui/money';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Skeleton } from '@/components/ui/skeleton';
import type { SavingGoal } from '@/types';
import { HomeCard, SectionError } from './HomeCard';
import type { Section } from './useHomeData';

/** Active goals as progress rings: name, saved / target. */
export function GoalsCard({ goals, onRetry }: { goals: Section<SavingGoal[]>; onRetry: () => void }) {
  const active =
    goals.status === 'ok' ? goals.data.filter((g) => !g.isCompleted).sort((a, b) => a.priority - b.priority).slice(0, 3) : [];
  const completed = goals.status === 'ok' ? goals.data.filter((g) => g.isCompleted).length : 0;

  return (
    <HomeCard title="Goals" link={{ to: '/goals', label: 'All goals' }}>
      {goals.status === 'loading' ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          {[0, 1].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-14 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-36" />
              </div>
            </div>
          ))}
        </div>
      ) : goals.status === 'error' ? (
        <SectionError message={goals.message} onRetry={onRetry} />
      ) : active.length === 0 ? (
        <Link
          to="/goals"
          className="flex items-center gap-3 rounded-md bg-surface-2 p-4 outline-none transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
            <Target className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-medium text-text">
              {completed > 0 ? `${completed} goal${completed === 1 ? '' : 's'} done. What's next?` : 'Nothing to save for yet?'}
            </span>
            <span className="text-caption text-text-3">Pick a thing you want. Vireo tracks the climb.</span>
          </span>
        </Link>
      ) : (
        <ul className="flex flex-col gap-1">
          {active.map((g) => {
            const pct = Math.round(g.progressPercent);
            return (
              <li key={g.id}>
                <Link
                  to="/goals"
                  className="flex items-center gap-3.5 rounded-md p-2 -mx-2 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ProgressRing value={pct} size={56} thickness={5} tone={pct >= 100 ? 'positive' : 'brand'} label={`${g.name}: ${pct}% saved`}>
                    <span className="tabular text-xs font-semibold text-text">{pct}%</span>
                  </ProgressRing>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium text-text">{g.name}</span>
                    <span className="text-caption text-text-3">
                      <Money amount={g.currentAmount} decimals={0} className="text-text-2" /> of{' '}
                      <Money amount={g.targetAmount} decimals={0} />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </HomeCard>
  );
}

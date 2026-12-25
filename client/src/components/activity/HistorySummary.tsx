import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';

const linkClass = "relative rounded-sm underline-offset-4 outline-none after:absolute after:-inset-3 after:content-[''] hover:underline focus-visible:ring-2 focus-visible:ring-ring";

interface Props {
  totals: { income: number; out: number; net: number };
  loading: boolean;
  /** Set while looking through everything instead of one month. */
  history: { title: string; count: string; onByMonth: () => void } | null;
  month: { label: string; isCurrent: boolean; canPrev: boolean; canNext: boolean; onShift: (by: 1 | -1) => void; onToday: () => void; onAll: () => void };
}

/** Which stretch of time is on screen, and what came in and went out in it. */
export function HistorySummary({ totals, loading, history, month }: Props) {
  return (
    <section aria-label="Period" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:p-4">
      {history ? (
        <div className="flex min-h-11 items-center justify-between gap-3 px-1">
          <div className="flex min-w-0 flex-col">
            <h2 className="font-display-tight text-xl text-text">{history.title}</h2>
            <p className="text-caption text-text-3" aria-live="polite" data-testid="history-count">
              {history.count}
            </p>
          </div>
          <Button variant="secondary" size="sm" className="h-11" onClick={history.onByMonth}>
            <CalendarDays aria-hidden="true" /> By month
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => month.onShift(-1)} disabled={!month.canPrev}>
            <ChevronLeft />
          </Button>
          <div className="flex flex-col items-center">
            <h2 className="font-display-tight text-xl text-text" aria-live="polite">
              {month.label}
            </h2>
            <span className="flex gap-5 text-caption text-brand-soft">
              {!month.isCurrent && (
                <button type="button" onClick={month.onToday} className={linkClass}>
                  This month
                </button>
              )}
              <button type="button" onClick={month.onAll} className={linkClass}>
                All history
              </button>
            </span>
          </div>
          <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => month.onShift(1)} disabled={!month.canNext}>
            <ChevronRight />
          </Button>
        </div>
      )}
      <dl className="grid grid-cols-3 divide-x divide-border border-t border-border pt-3 text-center">
        {[
          { label: 'In', node: <Money amount={totals.income} kind="income" /> },
          { label: 'Out', node: <Money amount={totals.out} kind="expense" /> },
          { label: 'Net', node: <Money amount={totals.net} kind={totals.net >= 0 ? 'income' : 'expense'} /> },
        ].map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col gap-0.5 px-1">
            <dt className="label-caps text-text-3">{s.label}</dt>
            <dd className="truncate text-sm font-semibold sm:text-base">{loading ? <Skeleton className="mx-auto h-5 w-16" /> : s.node}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

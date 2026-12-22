import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, CalendarDays, Pause, Plus, Repeat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { CategoryBubble } from '@/components/activity/TransactionRow';
import { cn } from '@/lib/utils';
import { RuleSheet, type RuleSheetMode } from './RuleSheet';
import { useRecurring } from './useRecurring';
import {
  GROUP_LABELS, daysUntil, frequencyLabel, relativeDay, ruleDate, ruleGroup, type RecurringRule, type RuleGroup, type UpcomingList,
} from './shared';

export function RecurringSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading repeating payments">
      <Skeleton className="h-20 w-full rounded-lg" />
      {[0, 1, 2].map((r) => (
        <div key={r} className="flex items-center gap-3 px-2">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

export function RuleRow({ rule, onOpen, right, subtitle }: { rule: RecurringRule; onOpen: () => void; right?: ReactNode; subtitle?: string }) {
  const merchant = rule.merchant && rule.merchant !== rule.name ? rule.merchant : null;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-16 w-full items-center gap-3 rounded-md px-2 py-2 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn(!rule.active && 'opacity-50 grayscale')}>
          <CategoryBubble icon={rule.category.icon} color={rule.category.color} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className={cn('truncate text-sm font-medium', rule.active ? 'text-text' : 'text-text-2')}>{rule.name}</span>
            {!rule.active && (
              <Badge tone="caution" className="shrink-0">
                <Pause aria-hidden="true" /> Paused
              </Badge>
            )}
          </span>
          <span className="truncate text-caption text-text-3">
            {subtitle ?? frequencyLabel(rule)}
            {merchant && <span className="hidden sm:inline"> · {merchant}</span>}
          </span>
        </span>
        {right ?? (
          <span className="flex shrink-0 flex-col items-end gap-0.5">
            <Money
              amount={rule.amount}
              kind={rule.type === 'income' ? 'income' : 'expense'}
              className={cn('text-sm font-semibold', !rule.active && 'text-text-3')}
            />
            <span className="text-caption text-text-3">{rule.active ? relativeDay(rule.nextDate) : 'On hold'}</span>
          </span>
        )}
      </button>
    </li>
  );
}

/** The "Next 30 days" timeline, grouped by date. */
export function UpcomingTimeline({ upcoming }: { upcoming: UpcomingList | null }) {
  const groups = useMemo(() => {
    const out: { key: string; items: UpcomingList['items']; net: number }[] = [];
    for (const item of upcoming?.items ?? []) {
      const key = item.date.slice(0, 10);
      let g = out[out.length - 1];
      if (!g || g.key !== key) {
        g = { key, items: [], net: 0 };
        out.push(g);
      }
      g.items.push(item);
      g.net += item.type === 'income' ? item.amount : -item.amount;
    }
    return out;
  }, [upcoming]);

  return (
    <section aria-labelledby="next30-heading" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
        <h2 id="next30-heading" className="flex items-center gap-2 text-base font-semibold text-text">
          <CalendarDays className="size-4.5 text-brand-soft" strokeWidth={1.75} aria-hidden="true" />
          Next 30 days
        </h2>
        {upcoming && upcoming.items.length > 0 && (
          <p className="text-caption text-text-3">
            In <Money amount={upcoming.totalIn} kind="income" className="font-semibold" /> · Out{' '}
            <Money amount={upcoming.totalOut} kind="expense" className="font-semibold" />
          </p>
        )}
      </header>
      {!upcoming ? (
        <p className="rounded-md bg-surface-2 p-3 text-sm text-text-2">The timeline didn’t load. Your list above is still accurate.</p>
      ) : groups.length === 0 ? (
        <p className="rounded-md bg-surface-2 p-3 text-sm text-text-2">Nothing due in the next 30 days. Enjoy the quiet.</p>
      ) : (
        <ol className="flex flex-col">
          {groups.map((g) => (
            <li key={g.key} className="relative flex gap-3 pb-3 last:pb-0">
              <span className="flex w-12 shrink-0 flex-col items-center pt-1 text-center">
                <span className="label-caps text-text-3">{ruleDate(g.items[0].date, { month: 'short' })}</span>
                <span className="font-numeric text-lg leading-tight font-semibold text-text tabular">
                  {Number(g.key.slice(8, 10))}
                </span>
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1 border-l border-border pl-3">
                <span className="text-caption text-text-3">
                  {daysUntil(g.items[0].date) <= 6 ? `${relativeDay(g.items[0].date)} · ` : ''}
                  {ruleDate(g.items[0].date, { weekday: 'long' })}
                </span>
                <ul className="flex flex-col gap-1">
                  {g.items.map((item, i) => (
                    <li key={`${item.ruleId}-${i}`} className="flex min-h-10 items-center gap-2.5">
                      <CategoryBubble icon={item.category.icon} color={item.category.color} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium text-text">{item.name}</span>
                        {item.category.name !== item.name && <span className="truncate text-caption text-text-3">{item.category.name}</span>}
                      </span>
                      <Money amount={item.amount} kind={item.type === 'income' ? 'income' : 'expense'} className="text-sm font-semibold" />
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

const GROUP_ORDER: RuleGroup[] = ['income', 'bills', 'other'];

/** Activity → Recurring: monthly totals, rules grouped, and the next 30 days. */
export function RecurringTab() {
  const { state, reload } = useRecurring();
  const [sheet, setSheet] = useState<RuleSheetMode>(null);

  const groups = useMemo(() => {
    if (state.status !== 'ready') return [];
    return GROUP_ORDER.map((g) => ({ key: g, rules: state.list.rules.filter((r) => ruleGroup(r) === g) })).filter((g) => g.rules.length > 0);
  }, [state]);

  const newButton = (
    <Button onClick={() => setSheet({ kind: 'new' })}>
      <Plus aria-hidden="true" /> New repeating payment
    </Button>
  );

  let body: ReactNode;
  if (state.status === 'loading') body = <RecurringSkeleton />;
  else if (state.status === 'error')
    body = (
      <EmptyState
        icon={AlertTriangle}
        title="That didn’t load"
        description={state.message}
        action={<Button variant="secondary" onClick={() => reload()}>Try again</Button>}
      />
    );
  else if (state.list.rules.length === 0)
    body = (
      <EmptyState
        icon={Repeat}
        title="Nothing on repeat yet"
        description="Allowance, rent, the gym, that streaming thing. Set them once and Vireo adds them on the day."
        action={newButton}
      />
    );
  else {
    const { monthlyIn, monthlyOut, rules } = state.list;
    const pausedCount = rules.filter((r) => !r.active).length;
    body = (
      <div className="flex flex-col gap-4">
        <section aria-label="Per month" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="flex flex-col gap-1 px-1">
            <span className="label-caps text-text-3">Per month, on repeat</span>
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-base">
              <span className="text-text-2">
                in <Money amount={monthlyIn} kind="income" className="text-lg font-semibold" />
              </span>
              <span className="text-text-3" aria-hidden="true">·</span>
              <span className="text-text-2">
                out <Money amount={monthlyOut} kind="expense" className="text-lg font-semibold" />
              </span>
            </p>
            <span className="text-caption text-text-3">
              {rules.length} repeating payment{rules.length === 1 ? '' : 's'}
              {pausedCount > 0 ? ` · ${pausedCount} paused` : ''}
            </span>
          </div>
          <Button onClick={() => setSheet({ kind: 'new' })} className="w-full sm:w-auto">
            <Plus aria-hidden="true" /> New repeating payment
          </Button>
        </section>

        {groups.map((g) => (
          <section key={g.key} aria-labelledby={`rec-${g.key}`} className="flex flex-col gap-1">
            <h2 id={`rec-${g.key}`} className="label-caps px-2 text-text-3">
              {GROUP_LABELS[g.key]}
            </h2>
            <ul className="flex flex-col">
              {g.rules.map((r) => (
                <RuleRow key={r.id} rule={r} onOpen={() => setSheet({ kind: 'edit', rule: r })} />
              ))}
            </ul>
          </section>
        ))}

        <UpcomingTimeline upcoming={state.upcoming} />
      </div>
    );
  }

  return (
    <>
      {body}
      <RuleSheet mode={sheet} onClose={() => setSheet(null)} onChanged={() => reload(true)} />
    </>
  );
}

import { useMemo, useState } from 'react';
import { AlertTriangle, CreditCard, Plus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';
import { RuleSheet, type RuleSheetMode } from './RuleSheet';
import { RecurringSkeleton, RuleRow } from './RecurringTab';
import { useRecurring } from './useRecurring';
import { relativeDay, yearlyAmount } from './shared';

function Teaser() {
  return (
    <p className="flex items-center gap-2 rounded-md border border-dashed border-border-strong px-3 py-2.5 text-caption text-text-3">
      <Sparkles className="size-4 shrink-0 text-brand-soft" strokeWidth={1.75} aria-hidden="true" />
      Soon: Vireo will spot subscriptions you forgot about, straight from your history.
    </p>
  );
}

/** Activity → Subscriptions: repeating payments marked as subscriptions, with monthly and yearly cost. */
export function SubscriptionsTab() {
  const { state, reload } = useRecurring({ withUpcoming: false });
  const [sheet, setSheet] = useState<RuleSheetMode>(null);

  const subs = useMemo(
    () =>
      state.status === 'ready'
        ? state.list.rules
            .filter((r) => r.isSubscription && r.type === 'expense')
            .sort((a, b) => Number(b.active) - Number(a.active) || b.monthlyAmount - a.monthlyAmount)
        : [],
    [state],
  );
  const monthly = subs.filter((s) => s.active).reduce((sum, s) => sum + s.monthlyAmount, 0);

  let body;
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
  else if (subs.length === 0)
    body = (
      <div className="flex flex-col gap-3">
        <EmptyState
          icon={CreditCard}
          title="No subscriptions tracked"
          description="Streaming, music, cloud storage, the gym. Add one and flip on “It’s a subscription” to see what it really costs per year."
          action={
            <Button onClick={() => setSheet({ kind: 'new', subscription: true })}>
              <Plus aria-hidden="true" /> Add a subscription
            </Button>
          }
        />
        <Teaser />
      </div>
    );
  else
    body = (
      <div className="flex flex-col gap-4">
        <section aria-label="Subscription totals" className="grid grid-cols-2 divide-x divide-border rounded-lg border border-border bg-surface p-3 text-center sm:p-4">
          <div className="flex flex-col gap-1 px-2">
            <span className="label-caps text-text-3">Per month</span>
            <Money amount={monthly} display className="text-2xl text-text sm:text-3xl" />
          </div>
          <div className="flex flex-col gap-1 px-2">
            <span className="label-caps text-text-3">Per year</span>
            <Money amount={monthly * 12} display className="text-2xl text-text sm:text-3xl" />
          </div>
        </section>
        <p className="px-1 text-sm text-text-2">
          {subs.filter((s) => s.active).length} active. Worth asking: which ones did you actually use this month?
        </p>

        <ul className="flex flex-col">
          {subs.map((r) => (
            <RuleRow
              key={r.id}
              rule={r}
              onOpen={() => setSheet({ kind: 'edit', rule: r })}
              subtitle={r.active ? `Next charge ${relativeDay(r.nextDate, true)}` : undefined}
              right={
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className={cn('text-sm font-semibold', r.active ? 'text-text' : 'text-text-3')}>
                    <Money amount={r.monthlyAmount} />
                    <span className="text-caption font-normal text-text-3">/mo</span>
                  </span>
                  <span className="text-caption text-text-3">
                    <Money amount={yearlyAmount(r)} decimals={0} />
                    /yr
                  </span>
                </span>
              }
            />
          ))}
        </ul>

        <Button variant="secondary" className="self-start" onClick={() => setSheet({ kind: 'new', subscription: true })}>
          <Plus aria-hidden="true" /> Add a subscription
        </Button>
        <Teaser />
      </div>
    );

  return (
    <>
      {body}
      <RuleSheet mode={sheet} onClose={() => setSheet(null)} onChanged={() => reload(true)} />
    </>
  );
}

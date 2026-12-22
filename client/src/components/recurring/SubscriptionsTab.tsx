import { useMemo, useState } from 'react';
import { AlertTriangle, CreditCard, Plus, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { EmptyState } from '@/components/ui/empty-state';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RuleSheet, type RuleSheetMode } from './RuleSheet';
import { RecurringSkeleton, RuleRow } from './RecurringTab';
import { useRecurring } from './useRecurring';
import { relativeDay, yearlyAmount } from './shared';
import { useDetected } from './SuggestedData';
import { SuggestedSubscriptions } from './SuggestedSubscriptions';

/** Activity → Subscriptions: repeating payments marked as subscriptions, with monthly and yearly cost. */
export function SubscriptionsTab() {
  const { state, reload } = useRecurring({ withUpcoming: false });
  const [sheet, setSheet] = useState<RuleSheetMode>(null);
  const detected = useDetected();
  const increases = detected.state.status === 'ready' ? detected.state.data.priceIncreases : [];
  const hasSuggestions = detected.state.status === 'ready' && detected.state.data.suggestions.length > 0;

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

  const suggested = (
    <SuggestedSubscriptions
      state={detected.state}
      onRetry={() => void detected.reload()}
      onSorted={(key, action) => {
        detected.remove(key);
        if (action === 'track') void reload(true);
        void detected.reload(true);
      }}
    />
  );

  let body;
  // Wait for the suggestions too: they sit above the list and would push it down if they arrived late.
  if (state.status === 'loading' || detected.state.status === 'loading') body = <RecurringSkeleton />;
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
      <div className="flex flex-col gap-4">
        {suggested}
        {hasSuggestions ? (
          <Button variant="secondary" className="self-start" onClick={() => setSheet({ kind: 'new', subscription: true })}>
            <Plus aria-hidden="true" /> Add one by hand
          </Button>
        ) : (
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
        )}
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

        {suggested}

        <ul className="flex flex-col">
          {subs.map((r) => {
            const rise = increases.find((i) => i.ruleId === r.id);
            return (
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
                    {rise && (
                      <Badge tone="caution" title={`Price went from ${formatMoney(rise.from)} to ${formatMoney(rise.to)}`}>
                        <TrendingUp aria-hidden="true" /> Now {formatMoney(rise.to)}
                      </Badge>
                    )}
                  </span>
                }
              />
            );
          })}
        </ul>

        <Button variant="secondary" className="self-start" onClick={() => setSheet({ kind: 'new', subscription: true })}>
          <Plus aria-hidden="true" /> Add a subscription
        </Button>
      </div>
    );

  return (
    <>
      {body}
      <RuleSheet mode={sheet} onClose={() => setSheet(null)} onChanged={() => reload(true)} />
    </>
  );
}

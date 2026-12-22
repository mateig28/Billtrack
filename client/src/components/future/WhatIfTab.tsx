import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Target } from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { goalEta, projectSavings } from '@/lib/engine';
import { currencySymbol, formatDate } from '@/lib/format';
import { exact, whole } from './format';
import { RangeField } from './RangeField';
import type { FutureOverview } from './types';

const GrowthChart = lazy(() => import('./GrowthChart'));

/** The user's choices on this tab. null = not touched yet, so use the default from their numbers. */
export interface WhatIfState {
  monthly: number | null;
  start: number | null;
  years: number;
  returnPercent: number;
  preset: string | null;
}

export const INITIAL_WHAT_IF: WhatIfState = { monthly: null, start: null, years: 5, returnPercent: 5, preset: null };

interface Props {
  overview: FutureOverview;
  state: WhatIfState;
  onChange: (patch: Partial<WhatIfState>) => void;
  onGoalPlanned: (goalId: string, deadline: string) => void;
}

const roundUp = (n: number, unit: number) => Math.ceil(n / unit) * unit;

export function WhatIfTab({ overview, state, onChange, onGoalPlanned }: Props) {
  const { showToast } = useToast();
  const [saving, setSaving] = useState<string | null>(null);

  const defaultMonthly = overview.monthlyNet >= 5 ? Math.round(overview.monthlyNet / 5) * 5 : 50;
  const defaultStart = Math.round(Math.max(0, overview.startBalance) / 10) * 10;
  const monthly = state.monthly ?? defaultMonthly;
  const start = state.start ?? defaultStart;
  const monthlyMax = roundUp(Math.max(1000, defaultMonthly * 3, overview.monthlyIncome * 1.5), 100);
  const startMax = roundUp(Math.max(10_000, defaultStart * 2), 1000);

  const series = projectSavings({ monthly, years: state.years, annualReturn: state.returnPercent / 100, startBalance: start });
  const end = series[series.length - 1];
  const preset = overview.presets.find((p) => p.id === state.preset);

  const pickPreset = (id: string, amount: number) =>
    // A preset shows what that one habit grows into, so it starts from zero. Tapping it again goes back.
    onChange(state.preset === id ? { preset: null, monthly: null, start: null } : { preset: id, monthly: amount, start: 0 });

  // Applying a pace moves the goal's target date to match it; Goals then shows what to set aside each month.
  const apply = async (goalId: string, name: string, date: Date) => {
    setSaving(goalId);
    try {
      const deadline = date.toISOString();
      await api.put(`/finance/goals/${goalId}`, { deadline });
      onGoalPlanned(goalId, deadline);
      showToast(`${name} is now set for ${formatDate(date, { month: 'long', year: 'numeric' })}`);
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t save that plan.'), 'error');
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <section className="flex flex-col gap-1">
        <h2 className="font-display-tight text-3xl leading-tight text-text lg:text-4xl">What if…</h2>
        <p className="text-sm text-text-2">Move things around. See what your money does with a bit of time.</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card>
          {overview.presets.length > 0 && (
            <div className="flex flex-col gap-2">
              <CardTitle>Try one of yours</CardTitle>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Scenarios from your own numbers">
                {overview.presets.map((p) => (
                  <Chip
                    key={p.id}
                    selected={state.preset === p.id}
                    onClick={() => pickPreset(p.id, p.monthly)}
                    className="h-auto min-h-10 py-1.5 text-left whitespace-normal"
                  >
                    {p.label} <span className="tabular opacity-80">{whole(p.monthly)}/mo</span>
                  </Chip>
                ))}
              </div>
              {preset && <p className="text-caption text-text-3">{preset.detail}. Just this habit, starting from zero.</p>}
            </div>
          )}

          <RangeField
            label="Every month"
            display={exact(monthly)}
            value={monthly}
            min={0}
            max={monthlyMax}
            step={5}
            onChange={(v) => onChange({ monthly: v, preset: null })}
          />
          <RangeField
            label="For"
            display={`${state.years} ${state.years === 1 ? 'year' : 'years'}`}
            value={state.years}
            min={1}
            max={30}
            step={1}
            onChange={(v) => onChange({ years: v })}
          />
          <RangeField
            label="Yearly return"
            display={`${state.returnPercent}%`}
            value={state.returnPercent}
            min={0}
            max={8}
            step={0.5}
            onChange={(v) => onChange({ returnPercent: v })}
            hint="Assumed, not guaranteed."
          />
          <RangeField
            label={`Start with (${currencySymbol()})`}
            display={whole(start)}
            value={start}
            min={0}
            max={startMax}
            step={10}
            onChange={(v) => onChange({ start: v })}
          />
        </Card>

        <Card>
          <div className="flex flex-col gap-1" aria-live="polite">
            <p className="label-caps">
              After {state.years} {state.years === 1 ? 'year' : 'years'}
            </p>
            <Money amount={end.total} decimals={0} display className="text-4xl text-brand-soft" />
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-md bg-surface-2 px-3 py-2">
              <dt className="text-caption text-text-3">You put in</dt>
              <dd>
                <Money amount={end.contributed} decimals={0} className="text-lg font-semibold text-text" />
              </dd>
            </div>
            <div className="rounded-md bg-surface-2 px-3 py-2">
              <dt className="text-caption text-text-3">Growth adds</dt>
              <dd>
                <Money amount={end.growth} decimals={0} className="text-lg font-semibold text-positive" />
              </dd>
            </div>
          </dl>
          <Suspense fallback={<Skeleton className="h-60 w-full" />}>
            <GrowthChart data={series} />
          </Suspense>
        </Card>
      </div>

      <section aria-labelledby="eta-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3 id="eta-heading" className="label-caps">
            Time to your goals
          </h3>
          {overview.goals.length > 0 && (
            <p className="text-caption text-text-3">If all {exact(monthly)} a month went to that one goal.</p>
          )}
        </div>
        {overview.goals.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No goals to race to"
            description="Name one thing you want and we’ll tell you when you can have it."
            action={
              <Button asChild variant="secondary">
                <Link to="/goals">Create a goal</Link>
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {overview.goals.map((goal) => {
              const funded = goal.saved >= goal.targetAmount;
              const eta = goalEta(goal, monthly);
              const planned = !!eta && !!goal.deadline && goal.deadline.slice(0, 7) === eta.date.toISOString().slice(0, 7);
              const late = !funded && eta && goal.deadline ? eta.date > new Date(goal.deadline) : false;
              return (
                <li key={goal.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-text">{goal.name}</p>
                      <p className="text-caption text-text-3">
                        <Money amount={goal.saved} decimals={0} /> of <Money amount={goal.targetAmount} decimals={0} />
                      </p>
                    </div>
                    <p className="tabular shrink-0 text-right text-base font-semibold text-text">
                      {funded ? 'Ready now' : !eta ? 'Not yet' : eta.months === 1 ? '1 month' : `${eta.months} months`}
                    </p>
                  </div>
                  <p className={late ? 'text-caption text-caution' : 'text-caption text-text-2'}>
                    {funded
                      ? 'You’ve already got the money for this one.'
                      : !eta
                        ? 'Slide “Every month” up to get a date.'
                        : `There by ${formatDate(eta.date, { month: 'long', year: 'numeric' })}${late ? ', after your deadline' : ''}.`}
                  </p>
                  {goal.deadline && !planned && !funded && (
                    <p className="text-caption text-text-3">Target now: {formatDate(goal.deadline, { month: 'long', year: 'numeric' })}</p>
                  )}
                  {!funded && (
                    <Button
                      variant="secondary"
                      className="mt-auto"
                      loading={saving === goal.id}
                      disabled={planned || !eta || saving !== null}
                      onClick={() => eta && apply(goal.id, goal.name, eta.date)}
                      aria-label={planned ? `Goal date set for ${goal.name}` : `Apply to goal ${goal.name}: ${exact(monthly)} a month`}
                    >
                      {planned ? (
                        <>
                          <Check /> Goal date set
                        </>
                      ) : (
                        'Apply to goal'
                      )}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

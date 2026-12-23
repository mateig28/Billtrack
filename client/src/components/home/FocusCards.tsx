import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, CreditCard, PiggyBank, ShieldCheck, Wallet, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { ProgressBar } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { budgetStatus } from '@/components/budgets/budget-card';
import type { Forecast } from '@/components/future/forecast/types';
import type { RecurringList } from '@/components/recurring/shared';
import type { Wishlist } from '@/components/wishlist/types';
import api, { apiErrorMessage } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { LOG_WAYS } from '@/lib/logging';
import { loggingOrder, suggestBudgets, type Logging, type Struggle } from '@/lib/personalize';
import type { BudgetEntry } from '@/types';
import { DATA_CHANGED_EVENT } from '@/components/shell/AddSheet';
import { HomeCard, SectionError } from './HomeCard';
import type { Section } from './useHomeData';

/** One card, one request. Refreshes when something was added. */
function useCard<T>(url: string) {
  const [state, setState] = useState<Section<T>>({ status: 'loading' });
  const load = useCallback(() => {
    api
      .get<T>(url)
      .then((res) => setState({ status: 'ok', data: res.data }))
      .catch((err) => setState((s) => (s.status === 'ok' ? s : { status: 'error', message: apiErrorMessage(err) })));
  }, [url]);
  useEffect(() => {
    load();
    window.addEventListener(DATA_CHANGED_EVENT, load);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, load);
  }, [load]);
  return { state, retry: load };
}

function CardSkeleton() {
  return (
    <div className="flex flex-col gap-2.5" aria-busy="true">
      <Skeleton className="h-9 w-32" />
      <Skeleton className="h-4 w-48" />
    </div>
  );
}

function Prompt({ icon: Icon, title, hint, to }: { icon: LucideIcon; title: string; hint: string; to: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-md bg-surface-2 p-4 outline-none transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
        <Icon className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium text-text">{title}</span>
        <span className="text-caption text-text-3">{hint}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />
    </Link>
  );
}

/** Three ways to log money, the favourite first. */
export function LogCard({ logging, onAdd }: { logging: Logging | null; onAdd: () => void }) {
  return (
    <HomeCard title="Log it in seconds">
      <div className="grid grid-cols-3 gap-2">
        {loggingOrder(logging).map((way, i) => {
          const { icon: Icon, short, label, to } = LOG_WAYS[way];
          const variant = i === 0 ? 'primary' : 'secondary';
          return to ? (
            <Button key={way} asChild variant={variant} block>
              <Link to={to} aria-label={label}>
                <Icon /> {short}
              </Link>
            </Button>
          ) : (
            <Button key={way} variant={variant} block onClick={onAdd} aria-label={label}>
              <Icon /> {short}
            </Button>
          );
        })}
      </div>
    </HomeCard>
  );
}

/** What is waiting in Impulse Guard, and what skipping has saved. */
export function GuardCard() {
  const { state, retry } = useCard<Wishlist>('/wishlist');
  const waiting = state.status === 'ok' ? state.data.items.filter((i) => i.status === 'cooling').length : 0;
  return (
    <HomeCard title="Impulse Guard" link={{ to: '/wishlist', label: 'Open' }}>
      {state.status === 'loading' ? (
        <CardSkeleton />
      ) : state.status === 'error' ? (
        <SectionError message={state.message} onRetry={retry} />
      ) : state.data.items.length === 0 ? (
        <Prompt icon={ShieldCheck} to="/wishlist" title="Tempted by something?" hint="Park it here and sleep on it. Most cravings fade." />
      ) : (
        <div className="flex flex-col gap-3">
          {state.data.saved.total > 0 && (
            <p className="flex flex-col">
              <Money amount={state.data.saved.total} decimals={0} className="font-display text-3xl font-semibold text-text" />
              <span className="text-sm text-text-2">not spent, thanks to a pause.</span>
            </p>
          )}
          <p className="text-sm text-text-2">
            {state.data.ready > 0 ? (
              <Link to="/wishlist" className="font-medium text-brand-soft underline underline-offset-4">
                {state.data.ready} ready to decide
              </Link>
            ) : (
              'Nothing to decide right now'
            )}
            {waiting > 0 && ` · ${waiting} cooling off`}
          </p>
        </div>
      )}
    </HomeCard>
  );
}

/** What can go before the next money comes in. */
export function SafeCard() {
  const { state, retry } = useCard<Forecast>('/forecast');
  return (
    <HomeCard title="Safe to spend" link={{ to: '/future?tab=forecast', label: 'Forecast' }}>
      {state.status === 'loading' ? (
        <CardSkeleton />
      ) : state.status === 'error' ? (
        <SectionError message={state.message} onRetry={retry} />
      ) : (
        <div className="flex flex-col gap-1">
          <Money amount={state.data.safeToSpend} className="font-display text-3xl font-semibold text-text" />
          <p className="text-sm text-text-2">
            {state.data.safeToSpend > 0 ? (
              <>
                That’s <Money amount={state.data.perDay} className="font-semibold text-text" /> a day until {formatDate(state.data.nextIncomeDate, { day: 'numeric', month: 'short', timeZone: 'UTC' })}, bills already counted.
              </>
            ) : (
              'Bills come first until more money lands. Go easy for a few days.'
            )}
          </p>
        </div>
      )}
    </HomeCard>
  );
}

/** What the subscriptions add up to. */
export function SubscriptionsCard() {
  const { state, retry } = useCard<RecurringList>('/recurring');
  const subs = state.status === 'ok' ? state.data.rules.filter((r) => r.active && r.isSubscription) : [];
  const monthly = subs.reduce((s, r) => s + r.monthlyAmount, 0);
  return (
    <HomeCard title="Subscriptions" link={{ to: '/activity?tab=subscriptions', label: 'Review' }}>
      {state.status === 'loading' ? (
        <CardSkeleton />
      ) : state.status === 'error' ? (
        <SectionError message={state.message} onRetry={retry} />
      ) : subs.length === 0 ? (
        <Prompt icon={CreditCard} to="/activity?tab=subscriptions" title="None tracked yet" hint="Add one, or import a statement and we’ll spot them." />
      ) : (
        <div className="flex flex-col gap-1">
          <p>
            <Money amount={monthly} className="font-display text-3xl font-semibold text-text" /> <span className="text-sm text-text-2">a month</span>
          </p>
          <p className="text-sm text-text-2">
            {subs.length} {subs.length === 1 ? 'subscription' : 'subscriptions'}, <Money amount={monthly * 12} decimals={0} className="font-semibold text-text" /> a year.
          </p>
        </div>
      )}
    </HomeCard>
  );
}

/** Budgets for the categories that hurt, first. */
export function BudgetsCard({ month, year, struggles }: { month: number; year: number; struggles: Struggle[] }) {
  const { state, retry } = useCard<BudgetEntry[]>(`/finance/budgets?month=${month}&year=${year}`);
  const problem = suggestBudgets(struggles, 1000).map((b) => b.category);
  const rank = (b: BudgetEntry) => (problem.includes(b.category.name) ? 0 : 1);
  const list = state.status === 'ok' ? [...state.data].sort((a, b) => rank(a) - rank(b) || b.spent / b.amount - a.spent / a.amount).slice(0, 3) : [];
  const daysLeft = new Date(year, month, 0).getDate() - new Date().getDate() + 1;
  return (
    <HomeCard title="Budgets" link={{ to: '/budgets', label: 'All budgets' }}>
      {state.status === 'loading' ? (
        <CardSkeleton />
      ) : state.status === 'error' ? (
        <SectionError message={state.message} onRetry={retry} />
      ) : list.length === 0 ? (
        <Prompt icon={PiggyBank} to="/budgets" title="No limits set yet" hint="One for food is a great place to start." />
      ) : (
        <ul className="flex flex-col gap-4">
          {list.map((b) => {
            const { pct, tone, label } = budgetStatus(b.spent, b.amount, daysLeft);
            return (
              <li key={b.id} className="flex flex-col gap-1.5">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-text">{b.category.name}</span>
                  <span className="tabular shrink-0 text-text-2">
                    {formatMoney(b.spent, undefined, { decimals: 0 })} of {formatMoney(b.amount, undefined, { decimals: 0 })}
                  </span>
                </span>
                <ProgressBar value={pct} tone={tone} aria-label={`${b.category.name}: ${Math.round(pct)}% used`} />
                <span className="text-caption text-text-3">{label}</span>
              </li>
            );
          })}
        </ul>
      )}
    </HomeCard>
  );
}

/** Offered once to people who signed up before the setup existed. */
export function PersonalizeOffer({ onLater }: { onLater: () => void }) {
  return (
    <section aria-label="Personalize Vireo" className="flex flex-col gap-4 rounded-lg border border-brand-soft/40 bg-surface p-5 sm:flex-row sm:items-center">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
        <Wallet className="size-5.5" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="flex flex-1 flex-col gap-1">
        <h2 className="font-display-tight text-xl text-text">Make this Home yours</h2>
        <p className="text-sm text-text-2">Two minutes of tapping, and Vireo puts what matters to you first. Nothing you have gets lost.</p>
      </div>
      <div className="flex gap-2">
        <Button asChild>
          <Link to="/personalize">Personalize</Link>
        </Button>
        <Button variant="ghost" onClick={onLater}>
          Not now
        </Button>
      </div>
    </section>
  );
}

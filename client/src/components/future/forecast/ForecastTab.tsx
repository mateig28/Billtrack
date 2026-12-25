import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CalendarClock, FileUp, LineChart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardLabel, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { whole } from '../format';
import { AffordCard } from './AffordCard';
import type { AffordForm, Forecast, ForecastEvent } from './types';
import { day, useForecast } from './useForecast';

const ForecastChart = lazy(() => import('./ForecastChart'));

export function ForecastTab({ form, onForm }: { form: AffordForm; onForm: (patch: Partial<AffordForm>) => void }) {
  const { data, error, loading, reload } = useForecast();

  if (loading) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading your forecast">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }
  if (!data) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="The forecast didn’t load"
        description={error}
        action={
          <Button variant="secondary" onClick={() => reload()}>
            Try again
          </Button>
        }
      />
    );
  }
  if (!data.enoughData) {
    return (
      <EmptyState
        icon={LineChart}
        title="Nothing to forecast yet"
        description="Add a few transactions, or import a bank statement, and Vireo will draw the next 90 days."
        action={
          <Button asChild>
            <Link to="/import">
              <FileUp aria-hidden="true" /> Import a statement
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:items-start lg:gap-6">
      <div className="flex flex-col gap-4 lg:col-span-5">
        <Summary f={data} />
      </div>
      <div className="lg:order-2 lg:col-span-2">
        <AffordCard forecast={data} form={form} onForm={onForm} onPlanned={() => void reload()} />
      </div>
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-3 lg:gap-6">
        <Card>
          <CardTitle>The next 90 days</CardTitle>
          <Suspense fallback={<Skeleton className="h-72 w-full" />}>
            <ForecastChart days={data.days} events={data.events} lowest={data.lowest} buffer={data.buffer} />
          </Suspense>
          <p className="text-caption text-text-3">
            Counts what repeats, what you’ve planned, and about {whole(data.dailySpend)} a day of everyday spending, based on your recent months.
          </p>
        </Card>
        <ComingUp events={data.events} />
        <FromFriends items={data.expectedIn ?? []} />
      </div>
    </div>
  );
}

function Summary({ f }: { f: Forecast }) {
  const in30 = f.days[Math.min(30, f.days.length - 1)];
  const end = f.days[f.days.length - 1];
  const low = f.lowest.balance;
  return (
    <section aria-label="Forecast summary" className="relative overflow-hidden rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full bg-brand-tint blur-3xl" />
      <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-2">
          <CardLabel>Safe to spend until {day(f.nextIncomeDate)}</CardLabel>
          <Money amount={f.safeToSpend} decimals={0} display className="text-4xl leading-none font-semibold text-text" />
          <p className="max-w-sm text-sm text-text-2">
            About <span className="tabular font-semibold text-text">{whole(f.perDay)}</span> a day for {f.daysToIncome} {f.daysToIncome === 1 ? 'day' : 'days'}. Bills due before then
            {f.buffer > 0 ? ` and a ${whole(f.buffer)} cushion` : ''} are already set aside.
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-2 md:min-w-96">
          <Stat label="Lowest point" value={low} note={day(f.lowest.date)} tone={low < 0 ? 'bad' : low < f.buffer ? 'warn' : undefined} />
          <Stat label="In 30 days" value={in30.balance} note={day(in30.date)} tone={in30.balance < 0 ? 'bad' : undefined} />
          <Stat label="In 90 days" value={end.balance} note={day(end.date)} tone={end.balance < 0 ? 'bad' : undefined} />
        </dl>
      </div>
    </section>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: number; note: string; tone?: 'bad' | 'warn' }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-md border border-border bg-surface-2/70 p-2.5">
      <dt className="text-xs text-text-3">{label}</dt>
      <dd>
        <Money amount={value} decimals={0} className={cn('text-base font-semibold sm:text-lg', tone === 'bad' && 'text-negative', tone === 'warn' && 'text-caution')} />
      </dd>
      <dd className="text-xs text-text-3">{note}</dd>
    </div>
  );
}

/** Money friends owe: likely, but not counted until it arrives. */
function FromFriends({ items }: { items: NonNullable<Forecast['expectedIn']> }) {
  if (!items.length) return null;
  return (
    <Card>
      <CardTitle>Expected from friends</CardTitle>
      <p className="text-caption text-text-3">Likely, but not in the numbers above until it lands.</p>
      <ul className="flex flex-col divide-y divide-border">
        {items.map((e, i) => (
          <li key={`${e.date}-${e.name}-${i}`} className="flex items-center justify-between gap-3 py-2.5">
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-text">{e.name}</span>
              <span className="text-caption text-text-3">{day(e.date)}</span>
            </span>
            <Money amount={e.amount} kind="income" className="text-sm font-semibold" />
          </li>
        ))}
      </ul>
    </Card>
  );
}

const SHORT = 6;

function ComingUp({ events }: { events: ForecastEvent[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? events : events.slice(0, SHORT);
  return (
    <Card>
      <CardTitle>Coming up</CardTitle>
      {events.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-text-2">
          <CalendarClock className="size-4 text-text-3" aria-hidden="true" />
          Nothing repeating or planned yet.{' '}
          <Link to="/activity?tab=recurring" className="font-medium text-brand-soft underline underline-offset-4">
            Add one
          </Link>
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {shown.map((e, i) => {
            const isIn = e.amount > 0;
            const Icon = isIn ? ArrowDownLeft : ArrowUpRight;
            return (
              <li key={`${e.date}-${e.name}-${i}`} className="flex items-center gap-3 py-2.5">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', isIn ? 'bg-positive/12 text-positive' : 'bg-surface-3 text-text-2')}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-text">{e.name}</span>
                  <span className="text-caption text-text-3">
                    {day(e.date)}
                    {e.kind === 'planned' ? ' · planned' : ''}
                  </span>
                </span>
                <Money amount={Math.abs(e.amount)} kind={isIn ? 'income' : 'expense'} className="text-sm font-semibold" />
              </li>
            );
          })}
        </ul>
      )}
      {events.length > SHORT && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setAll((v) => !v)}>
          {all ? 'Show fewer' : `Show all ${events.length}`}
        </Button>
      )}
    </Card>
  );
}

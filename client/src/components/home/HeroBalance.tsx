import { ArrowDownLeft, ArrowUpRight, Banknote, ChevronRight, CreditCard, Sprout } from 'lucide-react';
import { Link } from 'react-router-dom';
import { day, useForecast } from '@/components/future/forecast/useForecast';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BalanceSummary, MonthlySummary } from '@/types';
import { SectionError } from './HomeCard';
import type { Section } from './useHomeData';

interface HeroBalanceProps {
  balance: Section<BalanceSummary>;
  summary: Section<MonthlySummary>;
  monthName: string;
  payday: number | null | undefined;
  /** For people who worry about running out: safe to spend gets the big numbers. */
  safeFirst: boolean;
  onRetry: () => void;
}

/** Days from today until the next payday (1–31). Payday today counts as a fresh month: next one. */
function daysUntilPayday(payday: number, now = new Date()): number {
  const y = now.getFullYear();
  const m = now.getMonth();
  const clamp = (year: number, month: number) => Math.min(payday, new Date(year, month + 1, 0).getDate());
  let next = new Date(y, m, clamp(y, m));
  if (next <= new Date(y, m, now.getDate())) next = new Date(y, m + 1, clamp(y, m + 1));
  const today = new Date(y, m, now.getDate());
  return Math.max(1, Math.round((next.getTime() - today.getTime()) / 86_400_000));
}

/** The top of Home: available balance (count-up), cash/card split, safe to spend, this month in/out. */
export function HeroBalance({ balance, summary, monthName, payday, safeFirst, onRetry }: HeroBalanceProps) {
  return (
    <section
      aria-label="Your balance"
      className="relative overflow-hidden rounded-xl border border-border bg-surface p-5 sm:p-6 lg:p-8"
    >
      {/* soft brand glow, tokens only */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full bg-brand-tint blur-3xl"
      />
      <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-10">
        <BalanceBlock balance={balance} payday={payday} safeFirst={safeFirst} onRetry={onRetry} />
        <MonthFlow summary={summary} monthName={monthName} />
      </div>
    </section>
  );
}

function BalanceBlock({ balance, payday, safeFirst, onRetry }: Pick<HeroBalanceProps, 'balance' | 'payday' | 'safeFirst' | 'onRetry'>) {
  // Asked again whenever the balance moves.
  const forecast = useForecast();

  if (balance.status === 'loading') {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-4.5 w-32" />
        <Skeleton className="h-9.5 w-56" />
        <Skeleton className="h-5 w-44" />
        <SafeSkeleton />
      </div>
    );
  }
  if (balance.status === 'error') {
    return (
      <div className="flex-1">
        <SectionError message={balance.message} onRetry={onRetry} />
      </div>
    );
  }

  const b = balance.data;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <span className="label-caps">Available balance</span>
      <Money
        amount={b.available}
        countUp
        display
        warn={b.available < 0}
        className={cn('text-4xl leading-none', b.available >= 0 && 'text-text')}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-text-2">
        <span className="inline-flex items-center gap-1.5">
          <Banknote className="size-3.5 text-text-3" aria-hidden="true" />
          Cash <Money amount={b.cashBalance} className="font-medium text-text" />
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CreditCard className="size-3.5 text-text-3" aria-hidden="true" />
          Card <Money amount={b.cardBalance} className="font-medium text-text" />
        </span>
      </div>
      <SafeToSpend balance={b} payday={payday} big={safeFirst} forecast={forecast} />
    </div>
  );
}

/** Same height as the finished line, so nothing below it jumps. */
function SafeSkeleton() {
  return (
    <div className="mt-1 flex flex-col gap-1.5">
      <Skeleton className="h-9 w-56 rounded-full" />
      <Skeleton className="h-8 w-full max-w-72 sm:h-4" />
    </div>
  );
}

/** The forecast's figure: bills before the next money in and a cushion are already taken out. */
function SafeToSpend({ balance, payday, big, forecast }: { balance: BalanceSummary; payday: number | null | undefined; big: boolean; forecast: ReturnType<typeof useForecast> }) {
  if (forecast.loading) return <SafeSkeleton />;

  // If the forecast can't load, fall back to the plain sum.
  const f = forecast.data;
  // A brand-new account has nothing to estimate from yet.
  if (f && !f.enoughData) {
    return big ? (
      <p data-home-card="safe" className="mt-1 text-sm text-text-2">
        Log a few days and we’ll show what’s safe to spend.
      </p>
    ) : null;
  }
  const safe = f ? f.safeToSpend : Math.max(0, balance.available - balance.pendingExpenses);
  const days = f ? f.daysToIncome : payday ? daysUntilPayday(payday) : null;
  const perDay = f ? f.perDay : days ? safe / days : null;

  return (
    <div className="mt-1 flex flex-col items-start gap-1.5" data-home-card={big ? 'safe' : undefined}>
      <Link
        to="/future"
        className="relative inline-flex min-h-9 items-center gap-2 rounded-full bg-brand-tint px-3.5 after:absolute after:-inset-1 after:content-[''] text-sm text-brand-soft outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Sprout className="size-4 shrink-0" aria-hidden="true" />
        <span>
          Safe to spend <span className={cn('font-semibold tabular', big && 'text-2xl')}>{formatMoney(safe, undefined, { decimals: 0 })}</span>
          {perDay !== null && <span className="text-text-2"> · ~{formatMoney(perDay, undefined, { decimals: 0 })}/day</span>}
        </span>
      </Link>
      <span className="pl-1 text-xs text-text-3">
        {f
          ? `Until money comes in on ${day(f.nextIncomeDate)}, with bills and a cushion set aside.`
          : `${days !== null ? `${days} ${days === 1 ? 'day' : 'days'} to payday. ` : ''}Simple estimate: balance minus planned spending.`}
      </span>
    </div>
  );
}

function MonthFlow({ summary, monthName }: { summary: Section<MonthlySummary>; monthName: string }) {
  return (
    <div className="flex flex-col gap-1 md:min-w-60">
      <Link
        to="/reports"
        className="-mr-1 flex min-h-11 items-center justify-between gap-3 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="label-caps">{monthName} so far</span>
        <span className="inline-flex items-center gap-0.5 text-caption font-medium text-brand-soft">
          Full report <ChevronRight className="size-4" aria-hidden="true" />
        </span>
      </Link>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-1">
        <FlowTile
          icon={ArrowDownLeft}
          label="Money in"
          kind="income"
          value={summary.status === 'ok' ? summary.data.totalIncome : null}
          loading={summary.status === 'loading'}
        />
        <FlowTile
          icon={ArrowUpRight}
          label="Money out"
          kind="expense"
          value={summary.status === 'ok' ? summary.data.totalExpenses : null}
          loading={summary.status === 'loading'}
        />
      </div>
      {summary.status === 'error' && <p className="mt-1.5 text-xs text-text-3">Monthly totals are taking a break. Try again in a moment.</p>}
    </div>
  );
}

function FlowTile({
  icon: Icon,
  label,
  kind,
  value,
  loading,
}: {
  icon: typeof ArrowDownLeft;
  label: string;
  kind: 'income' | 'expense';
  value: number | null;
  loading: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-md border border-border bg-surface-2/70 p-3">
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full',
          kind === 'income' ? 'bg-positive/12 text-positive' : 'bg-surface-3 text-text-2',
        )}
      >
        <Icon className="size-4.5" strokeWidth={2} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="text-xs text-text-3">{label}</span>
        {loading ? (
          <Skeleton className="mt-1 h-5 w-20" />
        ) : (
          <Money amount={value ?? 0} kind={value ? kind : 'neutral'} decimals={0} className="text-lg font-semibold leading-tight" />
        )}
      </div>
    </div>
  );
}

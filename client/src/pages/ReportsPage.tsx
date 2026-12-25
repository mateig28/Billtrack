import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, BarChart3, ChevronLeft, ChevronRight, Flame, PiggyBank, RotateCw, Scale } from 'lucide-react';
import { RoastSheet } from '@/components/roast/RoastSheet';
import { PageHeader } from '@/components/ui/page-header';
import { MonthlyReportButton } from '@/components/reports/MonthlyReportButton';
import { Card, CardDescription, CardHeader, CardLabel, CardTitle } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { Money } from '@/components/ui/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';
import { formatMoney, formatMonth } from '@/lib/format';
import { CategoryBreakdown, DailyChart, TrendChart, TrendLegend } from '@/components/reports/ReportCharts';
import { useMonthReport, useOverview, type ComparedCategory, type Overview, type Range, type TopItem } from '@/components/reports/useReportsData';

type Versus = 'prev' | 'lastYear';
type TopKind = 'merchants' | 'subcategories';

function shiftMonth(month: number, year: number, delta: number) {
  const d = new Date(year, month - 1 + delta, 1);
  return { month: d.getMonth() + 1, year: d.getFullYear() };
}

/** Percent change as a small badge. For spending, down is good. */
function Delta({ curr, prev, label, goodWhenDown = false }: { curr: number; prev: number; label: string; goodWhenDown?: boolean }) {
  if (prev <= 0) return <span className="text-caption text-text-3">Nothing in {label}</span>;
  const pct = ((curr - prev) / prev) * 100;
  if (Math.abs(pct) < 0.5) return <span className="text-caption text-text-3">Same as {label}</span>;
  const up = pct > 0;
  const good = goodWhenDown ? !up : up;
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-caption text-text-3">
      <Badge tone={good ? 'positive' : 'caution'}>
        {up ? '↑' : '↓'} {Math.abs(pct) >= 999 ? '999+' : Math.abs(pct).toFixed(0)}%
      </Badge>
      vs {label}
    </span>
  );
}

const keptOf = (t: { income: number; expenses: number }) => (t.income > 0 ? Math.round((1 - t.expenses / t.income) * 100) : null);

/** The range as three numbers, each next to the stretch before it and the same stretch a year ago. */
function RangeSummary({ data, range }: { data: Overview; range: Range }) {
  const { totals, previous, lastYear, months } = data;
  const before = `the ${months} months before`;
  const rows = [
    { label: 'Money in', key: 'income' as const, kind: 'income' as const, down: false },
    { label: 'Money out', key: 'expenses' as const, kind: 'neutral' as const, down: true },
    { label: 'Saved', key: 'savings' as const, kind: 'savings' as const, down: false },
  ];
  const kept = keptOf(totals);
  const past = lastYear ?? previous;
  const keptBefore = past && keptOf(past);
  return (
    <div className="flex flex-col gap-4 border-t border-border pt-4" data-testid="range-summary">
      <dl className="grid gap-4 sm:grid-cols-3">
        {rows.map((r) => (
          <div key={r.key} className="flex min-w-0 flex-col gap-1.5">
            <dt className="text-caption text-text-3">{r.label}</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <Money amount={totals[r.key]} decimals={0} kind={r.kind} className="text-lg font-semibold" />
                <span className="text-caption text-text-3">
                  <Money amount={totals[r.key] / months} decimals={0} /> a month
                </span>
              </span>
              {previous && <Delta curr={totals[r.key]} prev={previous[r.key]} label={before} goodWhenDown={r.down} />}
              {/* For 12 months, "a year ago" and "the 12 months before" are the same thing. */}
              {lastYear && months !== 12 && <Delta curr={totals[r.key]} prev={lastYear[r.key]} label="a year ago" goodWhenDown={r.down} />}
            </dd>
          </div>
        ))}
      </dl>
      {kept !== null && (
        <p className="text-sm text-text-2">
          {kept > 0 ? `You kept ${kept}% of what came in.` : 'Everything that came in went out again.'}
          {keptBefore !== null && ` ${lastYear ? 'A year earlier' : 'Before that'} it was ${Math.max(0, keptBefore)}%.`}
          {!past && range !== 'all' && ' Comparisons show up once there’s more history.'}
        </p>
      )}
    </div>
  );
}

/** The categories that moved most against another month. */
function BiggestChanges({ categories, versus }: { categories: ComparedCategory[]; versus: Versus }) {
  const rows = categories
    .map((c) => ({ ...c, before: c[versus] ?? 0, change: c.total - (c[versus] ?? 0) }))
    .filter((c) => Math.abs(c.change) >= 1)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 5);
  if (!rows.length) return <p className="py-4 text-sm text-text-3">Nothing moved. Same spending, category by category.</p>;
  return (
    <ul className="flex flex-col" data-testid="biggest-changes">
      {rows.map((c) => (
        <li key={c.categoryId} className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
          <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: categoryTint(c.categoryColor), color: categoryColor(c.categoryColor) }}>
            <CategoryIcon icon={c.categoryIcon} size={18} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium text-text">{c.categoryName}</span>
            <span className="tabular text-caption text-text-3">
              {formatMoney(c.before)} → {formatMoney(c.total)}
            </span>
          </span>
          <Badge tone={c.change < 0 ? 'positive' : 'caution'}>
            {c.change < 0 ? '−' : '+'}
            {formatMoney(Math.abs(c.change), undefined, { decimals: 0 })}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="items-start">
      <CardTitle>That didn't load</CardTitle>
      <CardDescription>{message}</CardDescription>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        <RotateCw /> Try again
      </Button>
    </Card>
  );
}

function TopList({ items, empty }: { items: TopItem[]; empty: string }) {
  if (!items.length) return <p className="py-4 text-sm text-text-3">{empty}</p>;
  const max = items[0].total;
  return (
    <ol className="flex flex-col">
      {items.map((t, i) => (
        <li key={t.key} className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
          <span className="tabular w-4 shrink-0 text-caption text-text-3">{i + 1}</span>
          <span
            className="grid size-9 shrink-0 place-items-center rounded-full"
            style={{ background: categoryTint(t.color), color: categoryColor(t.color) }}
          >
            <CategoryIcon icon={t.icon} size={18} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-sm font-medium text-text">{t.name}</span>
              <span className="tabular shrink-0 text-sm font-medium text-text">{formatMoney(t.total)}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="truncate text-caption text-text-3">
                {t.detail} · {t.count} {t.count === 1 ? 'time' : 'times'}
              </span>
              <span className="ml-auto h-1 w-16 shrink-0 overflow-hidden rounded-full bg-surface-3">
                <span className="block h-full rounded-full bg-brand-soft" style={{ width: `${(t.total / max) * 100}%` }} />
              </span>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ReportsPage() {
  const now = new Date();
  const current = { month: now.getMonth() + 1, year: now.getFullYear() };
  // A link can ask for a month: /reports?month=2026-11 (the monthly report notification does).
  const [period, setPeriod] = useState(() => {
    const [, y, m] = /^(\d{4})-(\d{2})$/.exec(new URLSearchParams(window.location.search).get('month') ?? '') ?? [];
    return y && +m >= 1 && +m <= 12 ? { month: +m, year: +y } : current;
  });
  const [range, setRange] = useState<Range>('6');
  const [topKind, setTopKind] = useState<TopKind>('merchants');
  const [roastOpen, setRoastOpen] = useState(false);

  const { month, year } = period;
  const isCurrent = month === current.month && year === current.year;
  const oldest = shiftMonth(current.month, current.year, -59);
  const isOldest = month === oldest.month && year === oldest.year;

  const [versus, setVersus] = useState<Versus>('prev');
  const monthQ = useMonthReport(month, year);
  const trendQ = useOverview(range);
  const d = monthQ.data;
  const hasActivity = d ? d.totalIncome + d.totalExpenses + d.totalSavings > 0 : false;
  const pm = shiftMonth(month, year, -1);
  // While a month is running it's compared with the same days, never with a full month.
  const upTo = d?.comparedToDay ? `1–${d.comparedToDay} ` : '';
  const prevLabel = `${upTo}${formatMonth(pm.month, pm.year, 'short').split(' ')[0]}`;
  const yearLabel = `${upTo}${formatMonth(month, year - 1, 'short')}`;
  const net = d ? d.totalIncome - d.totalExpenses : 0;
  const deltas = (key: 'totalIncome' | 'totalExpenses' | 'totalSavings', goodWhenDown = false) =>
    d && (
      <span className="flex flex-col gap-1.5">
        <Delta curr={d[key]} prev={d.prev[key]} label={prevLabel} goodWhenDown={goodWhenDown} />
        {d.lastYear && <Delta curr={d[key]} prev={d.lastYear[key]} label={yearLabel} goodWhenDown={goodWhenDown} />}
      </span>
    );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reports"
        description="Where your money came from, where it went, and how this month stacks up."
        actions={
          <>
            <MonthlyReportButton month={month} year={year} />
            <Button variant="secondary" onClick={() => setRoastOpen(true)}>
              <Flame aria-hidden="true" /> Roast my month
            </Button>
          </>
        }
      />
      <RoastSheet open={roastOpen} onOpenChange={setRoastOpen} initialMonth={`${year}-${String(month).padStart(2, '0')}`} />

      {/* Period switcher */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface p-1.5">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous month"
          disabled={isOldest}
          onClick={() => setPeriod(shiftMonth(month, year, -1))}
        >
          <ChevronLeft />
        </Button>
        <div className="flex flex-col items-center" aria-live="polite">
          <span className="font-display-tight text-lg text-text">{formatMonth(month, year)}</span>
          <span className="text-caption text-text-3">{isCurrent ? 'This month so far' : 'Full month'}</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next month"
          disabled={isCurrent}
          onClick={() => setPeriod(shiftMonth(month, year, 1))}
        >
          <ChevronRight />
        </Button>
      </div>

      {/* Month summary */}
      {monthQ.error ? (
        <ErrorCard message={monthQ.error} onRetry={monthQ.retry} />
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Money in"
            icon={ArrowDownLeft}
            loading={monthQ.loading}
            value={d && <Money amount={d.totalIncome} kind="income" />}
            hint={deltas('totalIncome')}
          />
          <StatCard
            label="Money out"
            icon={ArrowUpRight}
            loading={monthQ.loading}
            value={d && <Money amount={d.totalExpenses} kind="expense" />}
            hint={deltas('totalExpenses', true)}
          />
          <StatCard
            label="Saved"
            icon={PiggyBank}
            loading={monthQ.loading}
            value={d && <Money amount={d.totalSavings} kind="savings" />}
            hint={deltas('totalSavings')}
          />
          <StatCard
            label="Net"
            icon={Scale}
            loading={monthQ.loading}
            value={d && <Money amount={net} kind={net >= 0 ? 'income' : 'neutral'} />}
            hint={d && (net >= 0 ? 'More in than out. Nice.' : 'Spent more than came in.')}
          />
        </div>
      )}

      {/* Trend */}
      <Card>
        <CardHeader className="flex-wrap">
          <div className="flex flex-col gap-1">
            <CardLabel>Trend</CardLabel>
            <CardTitle>Money in vs money out</CardTitle>
          </div>
          <Segmented
            size="sm"
            label="Trend range"
            value={range}
            onChange={setRange}
            options={[
              { value: '3', label: '3M' },
              { value: '6', label: '6M' },
              { value: '12', label: '12M' },
              { value: 'all', label: 'All' },
            ]}
          />
        </CardHeader>
        {trendQ.error ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-text-2">{trendQ.error}</p>
            <Button variant="secondary" size="sm" onClick={trendQ.retry}>
              <RotateCw /> Try again
            </Button>
          </div>
        ) : trendQ.loading || !trendQ.data ? (
          <Skeleton className="h-96 w-full" />
        ) : trendQ.data.points.every((p) => p.totalIncome === 0 && p.totalExpenses === 0) ? (
          <p className="py-6 text-center text-sm text-text-3">No history yet. Give it a month and this fills itself in.</p>
        ) : (
          <>
            <TrendChart data={trendQ.data.points} />
            <TrendLegend />
            <RangeSummary data={trendQ.data} range={range} />
          </>
        )}
      </Card>

      {monthQ.loading ? (
        <div className="grid gap-6">
          <Skeleton className="h-72 w-full rounded-lg" />
          <Skeleton className="h-56 w-full rounded-lg" />
        </div>
      ) : d && !hasActivity ? (
        <EmptyState
          icon={BarChart3}
          title="A quiet month"
          description={
            isCurrent
              ? 'Nothing logged yet this month. Add a transaction and your charts wake up.'
              : `Nothing was logged in ${formatMonth(month, year)}. Try another month.`
          }
        />
      ) : d ? (
        <>
          <Card>
            <div className="flex flex-col gap-1">
              <CardLabel>Spending by category</CardLabel>
              <CardTitle>Where it went</CardTitle>
            </div>
            {d.byCategory.some((c) => c.total > 0) ? (
              <CategoryBreakdown categories={d.byCategory} />
            ) : (
              <p className="py-4 text-sm text-text-3">No spending this month. Your wallet says thanks.</p>
            )}
          </Card>

          <Card>
            <CardHeader className="flex-wrap">
              <div className="flex flex-col gap-1">
                <CardLabel>What changed</CardLabel>
                <CardTitle>Biggest moves by category</CardTitle>
                <CardDescription>Against {versus === 'lastYear' && d.lastYear ? yearLabel : prevLabel}.</CardDescription>
              </div>
              {d.lastYear && (
                <Segmented
                  size="sm"
                  label="Compare with"
                  value={versus}
                  onChange={setVersus}
                  options={[
                    { value: 'prev', label: 'Last month' },
                    { value: 'lastYear', label: 'Last year' },
                  ]}
                />
              )}
            </CardHeader>
            <BiggestChanges categories={d.byCategory} versus={d.lastYear ? versus : 'prev'} />
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="flex flex-col gap-1">
                <CardLabel>Day by day</CardLabel>
                <CardTitle>Daily spending</CardTitle>
              </div>
              <DailyChart data={d.daily} month={month} year={year} />
            </Card>

            <Card>
              <CardHeader className="flex-wrap">
                <div className="flex flex-col gap-1">
                  <CardLabel>Top 5</CardLabel>
                  <CardTitle>Biggest spends</CardTitle>
                </div>
                <Segmented
                  size="sm"
                  label="Group top spends by"
                  value={topKind}
                  onChange={setTopKind}
                  options={[
                    { value: 'merchants', label: 'Places' },
                    { value: 'subcategories', label: 'Subcategories' },
                  ]}
                />
              </CardHeader>
              {topKind === 'merchants' ? (
                <TopList items={d.topMerchants} empty="No places logged this month. Add a merchant to a transaction to see it here." />
              ) : (
                <TopList items={d.topSubcategories} empty="No subcategories used this month." />
              )}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}

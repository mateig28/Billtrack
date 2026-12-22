import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, BarChart3, ChevronLeft, ChevronRight, Flame, PiggyBank, RotateCw, Scale } from 'lucide-react';
import { RoastSheet } from '@/components/roast/RoastSheet';
import { PageHeader } from '@/components/ui/page-header';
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
import { useMonthData, useTrends, type TopItem } from '@/components/reports/useReportsData';

type Range = '3' | '6' | '12';
type TopKind = 'merchants' | 'subcategories';

function shiftMonth(month: number, year: number, delta: number) {
  const d = new Date(year, month - 1 + delta, 1);
  return { month: d.getMonth() + 1, year: d.getFullYear() };
}

/** Percent change vs last month as a small badge. For spending, down is good. */
function Delta({ curr, prev, prevLabel, goodWhenDown = false }: { curr: number; prev: number; prevLabel: string; goodWhenDown?: boolean }) {
  if (prev <= 0) return <span className="text-caption text-text-3">Nothing in {prevLabel}</span>;
  if (curr === prev) return <span className="text-caption text-text-3">Same as {prevLabel}</span>;
  const pct = ((curr - prev) / prev) * 100;
  const up = pct > 0;
  const good = goodWhenDown ? !up : up;
  return (
    <span className="flex items-center gap-1.5 text-caption text-text-3">
      <Badge tone={good ? 'positive' : 'caution'}>
        {up ? '↑' : '↓'} {Math.abs(pct) >= 999 ? '999+' : Math.abs(pct).toFixed(0)}%
      </Badge>
      vs {prevLabel}
    </span>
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
  const [period, setPeriod] = useState(current);
  const [range, setRange] = useState<Range>('6');
  const [topKind, setTopKind] = useState<TopKind>('merchants');
  const [roastOpen, setRoastOpen] = useState(false);

  const { month, year } = period;
  const isCurrent = month === current.month && year === current.year;
  const oldest = shiftMonth(current.month, current.year, -23);
  const isOldest = month === oldest.month && year === oldest.year;

  const monthQ = useMonthData(month, year);
  const trendQ = useTrends(Number(range));
  const d = monthQ.data;
  const hasActivity = d ? d.summary.totalIncome + d.summary.totalExpenses + d.summary.totalSavings > 0 : false;
  const pm = shiftMonth(month, year, -1);
  const prevLabel = formatMonth(pm.month, pm.year, 'short').split(' ')[0];
  const net = d ? d.summary.totalIncome - d.summary.totalExpenses : 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reports"
        description="Where your money came from, where it went, and how this month stacks up."
        actions={
          <Button variant="secondary" onClick={() => setRoastOpen(true)}>
            <Flame aria-hidden="true" /> Roast my month
          </Button>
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
            value={d && <Money amount={d.summary.totalIncome} kind="income" />}
            hint={d && <Delta curr={d.summary.totalIncome} prevLabel={prevLabel} prev={d.prev.totalIncome} />}
          />
          <StatCard
            label="Money out"
            icon={ArrowUpRight}
            loading={monthQ.loading}
            value={d && <Money amount={d.summary.totalExpenses} kind="expense" />}
            hint={d && <Delta curr={d.summary.totalExpenses} prevLabel={prevLabel} prev={d.prev.totalExpenses} goodWhenDown />}
          />
          <StatCard
            label="Saved"
            icon={PiggyBank}
            loading={monthQ.loading}
            value={d && <Money amount={d.summary.totalSavings} kind="savings" />}
            hint={d && <Delta curr={d.summary.totalSavings} prevLabel={prevLabel} prev={d.prev.totalSavings} />}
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
          <Skeleton className="h-56 w-full" />
        ) : trendQ.data.every((p) => p.totalIncome === 0 && p.totalExpenses === 0) ? (
          <p className="py-6 text-center text-sm text-text-3">No history yet. Give it a month and this fills itself in.</p>
        ) : (
          <>
            <TrendChart data={trendQ.data} />
            <TrendLegend />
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
            {d.summary.byCategory.some((c) => c.total > 0) ? (
              <CategoryBreakdown categories={d.summary.byCategory} />
            ) : (
              <p className="py-4 text-sm text-text-3">No spending this month. Your wallet says thanks.</p>
            )}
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

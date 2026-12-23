import { Bar, BarChart, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartTooltip, chartAxis } from '@/components/ui/chart';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';
import { formatDate, formatMoney, formatMoneyCompact } from '@/lib/format';
import type { DailyPoint, SummaryCategory, TrendPoint } from '@/types';

const SPEND = 'var(--chart-1)';
const INCOME = 'var(--chart-2)';

/** Little colored dot + label, for chart legends. */
function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-caption text-text-2">
      <span className="size-2 rounded-full" style={{ background: color }} aria-hidden="true" />
      {label}
    </span>
  );
}

export function TrendLegend() {
  return (
    <div className="flex items-center gap-4">
      <LegendDot color={INCOME} label="Money in" />
      <LegendDot color={SPEND} label="Money out" />
    </div>
  );
}

/** Money in vs money out per month. */
export function TrendChart({ data }: { data: TrendPoint[] }) {
  const rows12 = data.length <= 12;
  const rows = data.map((p) => ({
    label: formatDate(new Date(p.year, p.month - 1, 1), rows12 ? { month: 'short' } : { month: 'short', year: '2-digit' }),
    full: formatDate(new Date(p.year, p.month - 1, 1), { month: 'long', year: 'numeric' }),
    in: p.totalIncome,
    out: p.totalExpenses,
  }));
  return (
    <div className="h-56 w-full" role="img" aria-label="Bar chart of money in and money out per month">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barGap={3} barCategoryGap="22%">
          <XAxis dataKey="label" {...chartAxis} interval={rows.length > 12 ? 'preserveStartEnd' : 0} minTickGap={rows.length > 12 ? 10 : 0} />
          <YAxis {...chartAxis} width={48} tickFormatter={(v: number) => formatMoneyCompact(v)} />
          <Tooltip
            cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }}
            content={({ active, payload }) => (
              <ChartTooltip
                active={active}
                payload={payload as never}
                label={(payload?.[0]?.payload as { full?: string } | undefined)?.full}
              />
            )}
          />
          <Bar dataKey="in" name="Money in" fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="out" name="Money out" fill={SPEND} radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Spending per day for one month, with the daily average as a quiet reference line. */
export function DailyChart({ data, month, year }: { data: DailyPoint[]; month: number; year: number }) {
  const days = new Date(year, month, 0).getDate();
  const byDay = new Map(data.map((d) => [d.day, d.expenses]));
  const rows = Array.from({ length: days }, (_, i) => ({ day: i + 1, out: byDay.get(i + 1) ?? 0 }));
  const total = rows.reduce((s, r) => s + r.out, 0);
  const now = new Date();
  const isCurrent = now.getMonth() + 1 === month && now.getFullYear() === year;
  const elapsed = isCurrent ? now.getDate() : days;
  const avg = elapsed > 0 ? total / elapsed : 0;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-2">
        About <span className="tabular font-medium text-text">{formatMoney(avg)}</span> a day on average
        {isCurrent ? ' so far.' : '.'}
      </p>
      <div className="h-44 w-full" role="img" aria-label="Bar chart of spending per day this month">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barCategoryGap="18%">
            <XAxis dataKey="day" {...chartAxis} interval="preserveStartEnd" minTickGap={14} />
            <YAxis {...chartAxis} width={48} tickFormatter={(v: number) => formatMoneyCompact(v)} />
            <Tooltip
              cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }}
              content={({ active, payload }) => (
                <ChartTooltip
                  active={active && Number(payload?.[0]?.value ?? 0) > 0}
                  payload={payload as never}
                  label={
                    payload?.[0]
                      ? formatDate(new Date(year, month - 1, Number((payload[0].payload as { day: number }).day)), {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                        })
                      : undefined
                  }
                />
              )}
            />
            {avg > 0 && <ReferenceLine y={avg} stroke="var(--border-strong)" strokeDasharray="4 4" />}
            <Bar dataKey="out" name="Spent" fill={SPEND} radius={[3, 3, 0, 0]} maxBarSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Donut + ranked list of spending by category. */
export function CategoryBreakdown({ categories }: { categories: SummaryCategory[] }) {
  const sorted = [...categories].filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
  const total = sorted.reduce((s, c) => s + c.total, 0);

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,13rem)_1fr] md:items-center">
      <div className="relative mx-auto size-44 md:size-52">
        {/* The list beside it says the same in words. */}
        <div aria-hidden="true" className="size-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                rootTabIndex={-1}
                data={sorted}
                dataKey="total"
                nameKey="categoryName"
                innerRadius="68%"
                outerRadius="100%"
                paddingAngle={sorted.length > 1 ? 2 : 0}
                stroke="none"
                isAnimationActive
              >
                {sorted.map((c) => (
                  <Cell key={c.categoryId} fill={categoryColor(c.categoryColor)} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="label-caps">Spent</span>
          <span className="tabular font-numeric text-xl text-text">{formatMoney(total, undefined, { decimals: 0 })}</span>
          <span className="text-caption text-text-3">{sorted.length} {sorted.length === 1 ? 'category' : 'categories'}</span>
        </div>
      </div>

      <ul className="flex flex-col gap-3">
        {sorted.map((c) => {
          const share = total > 0 ? (c.total / total) * 100 : 0;
          return (
            <li key={c.categoryId} className="flex items-center gap-3">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-full"
                style={{ background: categoryTint(c.categoryColor), color: categoryColor(c.categoryColor) }}
              >
                <CategoryIcon icon={c.categoryIcon} size={18} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm font-medium text-text">{c.categoryName}</span>
                  <span className="flex shrink-0 items-baseline gap-2">
                    <span className="tabular text-caption text-text-3">{Math.round(share)}%</span>
                    <span className="tabular text-sm font-medium text-text">{formatMoney(c.total)}</span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
                  <div
                    className="h-full rounded-full transition-[width] duration-(--dur-slow) ease-vireo"
                    style={{ width: `${Math.max(share, 2)}%`, background: categoryColor(c.categoryColor) }}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

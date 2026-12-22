import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartTooltip, chartAxis } from '@/components/ui/chart';
import { formatMoneyCompact } from '@/lib/format';
import type { YearPoint } from '@/lib/engine';
import { ChartLegend } from './ChartLegend';

const CONTRIBUTED = 'var(--chart-1)';
const GROWTH = 'var(--chart-2)';

/** One bar per year: what you put in, with the growth stacked on top. */
export default function GrowthChart({ data }: { data: YearPoint[] }) {
  const rows = data.slice(1);
  return (
    <div className="flex flex-col gap-3">
      <ChartLegend
        items={[
          { color: CONTRIBUTED, label: 'You put in' },
          { color: GROWTH, label: 'Growth' },
        ]}
      />
      <div className="h-52 w-full lg:h-60" role="img" aria-label="Stacked bar chart of money put in and growth for each year">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barCategoryGap="20%">
            <XAxis dataKey="year" {...chartAxis} minTickGap={8} interval="preserveStartEnd" tickFormatter={(y: number) => `${y}y`} />
            <YAxis {...chartAxis} width={52} tickFormatter={(v: number) => formatMoneyCompact(v)} />
            <Tooltip
              cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }}
              content={({ active, payload, label }) => (
                <ChartTooltip active={active} payload={payload as never} label={`After ${label} ${Number(label) === 1 ? 'year' : 'years'}`} />
              )}
            />
            <Bar dataKey="contributed" name="You put in" stackId="total" fill={CONTRIBUTED} stroke="var(--surface)" strokeWidth={1} maxBarSize={36} isAnimationActive={false} />
            <Bar dataKey="growth" name="Growth" stackId="total" fill={GROWTH} stroke="var(--surface)" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

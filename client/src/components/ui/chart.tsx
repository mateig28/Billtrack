import { formatMoney } from '@/lib/format';

/** Chart series colors, in order. Recharts accepts CSS variables in fill/stroke. */
export const CHART_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];
export const chartColor = (i: number) => CHART_COLORS[i % CHART_COLORS.length];

/** Shared axis/grid props: quiet, no clutter. */
export const chartAxis = {
  stroke: 'var(--border)',
  tick: { fill: 'var(--text-3)', fontSize: 12 },
  tickLine: false,
  axisLine: false,
} as const;

interface TooltipPayloadItem {
  name?: string | number;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
  currency?: string;
  /** Format non-money values instead. */
  valueFormatter?: (value: number) => string;
}

/** Custom recharts tooltip: <Tooltip content={<ChartTooltip />} /> */
export function ChartTooltip({ active, payload, label, currency, valueFormatter }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-36 rounded-md border border-border-strong bg-surface px-3 py-2.5 text-caption shadow-float">
      {label !== undefined && label !== '' && <div className="mb-1.5 font-medium text-text">{label}</div>}
      <div className="flex flex-col gap-1">
        {payload.map((item, i) => {
          const v = Number(item.value ?? 0);
          return (
            <div key={i} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-text-2">
                <span className="size-2 rounded-full" style={{ background: item.color }} aria-hidden="true" />
                {item.name}
              </span>
              <span className="tabular font-medium text-text">{valueFormatter ? valueFormatter(v) : formatMoney(v, currency)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

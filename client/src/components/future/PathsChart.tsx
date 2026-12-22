import { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartTooltip, chartAxis } from '@/components/ui/chart';
import { formatMoneyCompact } from '@/lib/format';
import { ChartLegend } from './ChartLegend';
import { whole } from './format';

const CURRENT = 'var(--text-3)';
const UPGRADED = 'var(--brand-soft)';

export interface PathRow {
  age: number;
  current: number;
  upgraded: number;
}

/** Both futures over time: today's habits (quiet) against the upgraded ones (accent). */
export default function PathsChart({ data }: { data: PathRow[] }) {
  const fill = useId().replace(/:/g, '');
  const last = data[data.length - 1];
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ChartLegend
        items={[
          { color: UPGRADED, label: 'Upgraded you' },
          { color: CURRENT, label: 'Current you' },
        ]}
      />
      <div
        className="h-56 w-full lg:h-auto lg:min-h-72 lg:flex-1"
        role="img"
        aria-label={`Chart of both paths. At ${last.age}: current you ${whole(last.current)}, upgraded you ${whole(last.upgraded)}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={UPGRADED} stopOpacity={0.28} />
                <stop offset="100%" stopColor={UPGRADED} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <XAxis dataKey="age" {...chartAxis} minTickGap={6} interval="preserveStartEnd" />
            <YAxis {...chartAxis} width={52} tickFormatter={(v: number) => formatMoneyCompact(v)} />
            <Tooltip
              cursor={{ stroke: 'var(--border-strong)' }}
              content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload as never} label={`Age ${label}`} />}
            />
            <Area dataKey="upgraded" name="Upgraded you" type="monotone" stroke={UPGRADED} strokeWidth={2} fill={`url(#${fill})`} isAnimationActive={false} />
            <Area dataKey="current" name="Current you" type="monotone" stroke={CURRENT} strokeWidth={2} fill={CURRENT} fillOpacity={0.08} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

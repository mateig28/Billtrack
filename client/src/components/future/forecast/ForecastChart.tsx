import { Area, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartAxis } from '@/components/ui/chart';
import { formatMoneyCompact } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ChartLegend } from '../ChartLegend';
import { exact, whole } from '../format';
import type { DayPoint, ForecastEvent } from './types';
import { day } from './useForecast';

const BALANCE = 'var(--brand-soft)';
const WITH = 'var(--caution)';
const PAYDAY = 'var(--positive)';
const BILL = 'var(--text-2)';

interface Props {
  days: DayPoint[];
  events?: ForecastEvent[];
  lowest: { date: string; balance: number };
  buffer: number;
  /** The same days with the purchase taken out, drawn dashed on top. */
  withPurchase?: DayPoint[];
  className?: string;
}

interface Row {
  date: string;
  balance: number;
  range: [number, number];
  with?: number;
}

/** The next 90 days: expected balance, the likely range around it, and the days that move it. */
export default function ForecastChart({ days, events = [], lowest, buffer, withPurchase, className }: Props) {
  const rows: Row[] = days.map((d, i) => ({ date: d.date, balance: d.balance, range: [d.low, d.high], with: withPurchase?.[i]?.balance }));
  const at = new Map(rows.map((r) => [r.date, r]));
  const bigBill = Math.max(5, buffer / 3);
  const paydays = [...new Set(events.filter((e) => e.kind === 'income').map((e) => e.date))];
  const bills = [...new Set(events.filter((e) => e.amount <= -bigBill).map((e) => e.date))];
  const last = rows[rows.length - 1];

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ChartLegend
        items={
          withPurchase
            ? [
                { color: BALANCE, label: 'As things are' },
                { color: WITH, label: 'With this purchase' },
              ]
            : [
                { color: BALANCE, label: 'Expected balance' },
                { color: PAYDAY, label: 'Money in' },
                { color: BILL, label: 'Big bills' },
                { color: WITH, label: 'Lowest point' },
              ]
        }
      />
      <div
        className={cn('h-60 w-full lg:h-72', className)}
        role="img"
        aria-label={`Balance for the next ${rows.length - 1} days. Lowest ${whole(lowest.balance)} on ${day(lowest.date)}, ${whole(last.balance)} by ${day(last.date)}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
            <XAxis dataKey="date" {...chartAxis} tickFormatter={day} minTickGap={28} interval="preserveStartEnd" />
            <YAxis {...chartAxis} width={52} tickFormatter={(v: number) => formatMoneyCompact(v)} domain={[(min: number) => Math.min(0, Math.floor(min)), 'auto']} />
            <Tooltip
              cursor={{ stroke: 'var(--border-strong)' }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as Row | undefined;
                if (!active || !row) return null;
                return (
                  <div className="min-w-44 rounded-md border border-border-strong bg-surface px-3 py-2.5 text-caption shadow-float">
                    <div className="mb-1 font-medium text-text">{day(row.date)}</div>
                    <div className="flex justify-between gap-4 text-text-2">
                      Expected <span className="tabular font-medium text-text">{whole(row.balance)}</span>
                    </div>
                    {row.with !== undefined ? (
                      <div className="flex justify-between gap-4 text-text-2">
                        With purchase <span className="tabular font-medium text-text">{whole(row.with)}</span>
                      </div>
                    ) : (
                      <div className="flex justify-between gap-4 text-text-3">
                        Likely{' '}
                        <span className="tabular">
                          {whole(row.range[0])} to {whole(row.range[1])}
                        </span>
                      </div>
                    )}
                    {events
                      .filter((e) => e.date === row.date)
                      .map((e, i) => (
                        <div key={i} className="mt-1 flex justify-between gap-4 text-text-2">
                          <span className="max-w-32 truncate">{e.name}</span>
                          <span className={cn('tabular', e.amount > 0 ? 'text-positive' : 'text-text')}>
                            {e.amount > 0 ? '+' : '−'}
                            {exact(Math.abs(e.amount))}
                          </span>
                        </div>
                      ))}
                  </div>
                );
              }}
            />
            {!withPurchase && <Area dataKey="range" type="monotone" stroke="none" fill={BALANCE} fillOpacity={0.14} activeDot={false} isAnimationActive={false} />}
            {buffer > 0 && <ReferenceLine y={buffer} stroke="var(--border-strong)" strokeDasharray="3 4" />}
            <Line dataKey="balance" type="monotone" stroke={BALANCE} strokeWidth={2} dot={false} isAnimationActive={false} />
            {withPurchase && <Line dataKey="with" type="monotone" stroke={WITH} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
            {!withPurchase &&
              bills.map((d) => <ReferenceDot key={`b${d}`} x={d} y={at.get(d)?.balance} r={3} fill={BILL} stroke="var(--surface)" strokeWidth={1.5} />)}
            {!withPurchase &&
              paydays.map((d) => <ReferenceDot key={`p${d}`} x={d} y={at.get(d)?.balance} r={4} fill={PAYDAY} stroke="var(--surface)" strokeWidth={1.5} />)}
            {!withPurchase && <ReferenceDot x={lowest.date} y={lowest.balance} r={5} fill="var(--surface)" stroke={WITH} strokeWidth={2.5} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {buffer > 0 && <p className="text-caption text-text-3">The dashed line is your {whole(buffer)} cushion.</p>}
    </div>
  );
}

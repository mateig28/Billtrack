import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { PieChart as PieIcon } from 'lucide-react';
import { ChartTooltip, CHART_COLORS } from '@/components/ui/chart';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryIcon, categoryColor } from '@/lib/categories';
import { cn } from '@/lib/utils';
import type { MonthlySummary } from '@/types';
import { HomeCard, SectionError } from './HomeCard';
import type { Section } from './useHomeData';

const MAX_SLICES = 5;

interface Slice {
  id: string | null; // null = "Everything else"
  name: string;
  icon: string | null;
  value: number;
  fill: string;
  share: number;
}

/** Turns the month's category totals into ≤ 6 slices with distinct token colors. */
function buildSlices(summary: MonthlySummary): Slice[] {
  const sorted = [...summary.byCategory].filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
  const total = sorted.reduce((s, c) => s + c.total, 0);
  if (total <= 0) return [];

  const used = new Set<string>();
  const pick = (preferred: string | null) => {
    const color = preferred ? categoryColor(preferred) : null;
    if (color && !used.has(color)) {
      used.add(color);
      return color;
    }
    const free = CHART_COLORS.find((c) => !used.has(c)) ?? CHART_COLORS[used.size % CHART_COLORS.length];
    used.add(free);
    return free;
  };

  const head = sorted.length > MAX_SLICES + 1 ? sorted.slice(0, MAX_SLICES) : sorted;
  const slices: Slice[] = head.map((c) => ({
    id: c.categoryId,
    name: c.categoryName,
    icon: c.categoryIcon,
    value: c.total,
    fill: pick(c.categoryColor),
    share: c.total / total,
  }));
  const rest = sorted.slice(head.length);
  if (rest.length) {
    const value = rest.reduce((s, c) => s + c.total, 0);
    slices.push({ id: null, name: 'Everything else', icon: null, value, fill: 'var(--border-strong)', share: value / total });
  }
  return slices;
}

interface SpendingDonutProps {
  summary: Section<MonthlySummary>;
  monthName: string;
  onRetry: () => void;
}

/** Where the money went this month. Tap a slice or a row to see those transactions. */
export function SpendingDonut({ summary, monthName, onRetry }: SpendingDonutProps) {
  const navigate = useNavigate();
  const [active, setActive] = useState<number | null>(null);
  const slices = useMemo(() => (summary.status === 'ok' ? buildSlices(summary.data) : []), [summary]);
  const total = slices.reduce((s, x) => s + x.value, 0);

  const open = (slice: Slice) => navigate(slice.id ? `/activity?category=${encodeURIComponent(slice.id)}` : '/activity');

  return (
    <HomeCard title="Where it went" link={{ to: '/activity', label: 'Details' }}>
      {summary.status === 'loading' ? (
        <div className="flex flex-col items-center gap-5 @md:flex-row" aria-busy="true">
          <Skeleton className="size-44 shrink-0 rounded-full" />
          <div className="flex w-full flex-col gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        </div>
      ) : summary.status === 'error' ? (
        <SectionError message={summary.message} onRetry={onRetry} />
      ) : slices.length === 0 ? (
        <div className="flex items-center gap-3 rounded-md bg-surface-2 p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
            <PieIcon className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <p className="text-sm text-text-2">
            No spending in {monthName} yet. Your wallet is enjoying the quiet.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-5 @md:flex-row @md:items-center @md:gap-6">
          <div className="relative size-44 shrink-0">
            {/* The list beside it says the same in words. */}
            <div aria-hidden="true" className="size-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    rootTabIndex={-1}
                    data={slices}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="70%"
                    outerRadius="100%"
                    paddingAngle={slices.length > 1 ? 2.5 : 0}
                    cornerRadius={5}
                    stroke="none"
                    startAngle={90}
                    endAngle={-270}
                    animationDuration={700}
                    onMouseLeave={() => setActive(null)}
                  >
                    {slices.map((s, i) => (
                      <Cell
                        key={s.id ?? 'rest'}
                        fill={s.fill}
                        className="cursor-pointer outline-none transition-opacity duration-(--dur-fast)"
                        opacity={active === null || active === i ? 1 : 0.35}
                        onMouseEnter={() => setActive(i)}
                        onClick={() => open(s)}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div className="flex flex-col items-center">
                <span className="text-xs text-text-3">{active === null ? 'Spent' : slices[active]?.name}</span>
                <Money
                  amount={active === null ? total : (slices[active]?.value ?? 0)}
                  decimals={0}
                  display
                  className="text-xl leading-tight text-text"
                />
              </div>
            </div>
          </div>

          <ul className="flex w-full min-w-0 flex-col" onMouseLeave={() => setActive(null)}>
            {slices.map((s, i) => (
              <li key={s.id ?? 'rest'}>
                <button
                  type="button"
                  onClick={() => open(s)}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left outline-none transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring',
                    active === i && 'bg-surface-2',
                  )}
                >
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.fill }} aria-hidden="true" />
                  <span className="grid size-7 shrink-0 place-items-center text-text-2">
                    <CategoryIcon icon={s.icon ?? 'CircleDashed'} size={16} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-text">{s.name}</span>
                  <span className="tabular w-10 text-right text-xs text-text-3">{Math.round(s.share * 100)}%</span>
                  <Money amount={s.value} decimals={0} className="w-16 text-right text-sm font-medium text-text" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </HomeCard>
  );
}

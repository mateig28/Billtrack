import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatMonth } from '@/lib/format';
import { shiftMonth, type MonthYear } from '@/lib/months';

interface MonthSwitcherProps {
  month: number;
  year: number;
  onChange: (month: number, year: number) => void;
  /** The first and last month you can move to. */
  min?: MonthYear;
  max?: MonthYear;
}

/** Month and year with an arrow on each side. */
export function MonthSwitcher({ month, year, onChange, min, max }: MonthSwitcherProps) {
  const at = year * 12 + month;
  const atMin = !!min && at <= min.year * 12 + min.month;
  const atMax = !!max && at >= max.year * 12 + max.month;
  const now = new Date();
  const isThisMonth = month === now.getMonth() + 1 && year === now.getFullYear();

  return (
    <div className="flex items-center gap-1 rounded-md border border-border bg-surface p-1">
      <Button
        variant="ghost"
        size="icon-sm"
        className="size-11"
        aria-label="Previous month"
        disabled={atMin}
        onClick={() => {
          const p = shiftMonth(month, year, -1);
          onChange(p.month, p.year);
        }}
      >
        <ChevronLeft />
      </Button>
      <div className="flex min-w-36 flex-1 flex-col items-center leading-tight" aria-live="polite">
        <span className="text-sm font-semibold text-text">{formatMonth(month, year)}</span>
        {isThisMonth && <span className="text-xs text-text-3">This month</span>}
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="size-11"
        aria-label="Next month"
        disabled={atMax}
        onClick={() => {
          const n = shiftMonth(month, year, 1);
          onChange(n.month, n.year);
        }}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatMonth } from '@/lib/format';

interface MonthSwitcherProps {
  month: number;
  year: number;
  onChange: (month: number, year: number) => void;
  /** Furthest month you can move to, as { month, year }. */
  max?: { month: number; year: number };
}

function shift(month: number, year: number, by: number) {
  const d = new Date(year, month - 1 + by, 1);
  return { month: d.getMonth() + 1, year: d.getFullYear() };
}

export function MonthSwitcher({ month, year, onChange, max }: MonthSwitcherProps) {
  const atMax = !!max && year * 12 + month >= max.year * 12 + max.month;
  const now = new Date();
  const isThisMonth = month === now.getMonth() + 1 && year === now.getFullYear();

  return (
    <div className="flex items-center gap-1 rounded-md border border-border bg-surface p-1">
      <Button
        variant="ghost"
        size="icon-sm"
        className="size-10"
        aria-label="Previous month"
        onClick={() => {
          const p = shift(month, year, -1);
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
        className="size-10"
        aria-label="Next month"
        disabled={atMax}
        onClick={() => {
          const n = shift(month, year, 1);
          onChange(n.month, n.year);
        }}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

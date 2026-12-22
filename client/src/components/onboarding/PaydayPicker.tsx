import { cn } from '@/lib/utils';

interface PaydayPickerProps {
  value: number | null;
  onChange: (day: number | null) => void;
  labelledBy: string;
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function paydayLabel(day: number): string {
  return `the ${ordinal(day)}`;
}

/** Compact 1–31 day-of-month grid. Tapping the selected day clears it. */
export function PaydayPicker({ value, onChange, labelledBy }: PaydayPickerProps) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-7 gap-1.5">
      {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
        const active = value === day;
        return (
          <button
            key={day}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`Day ${day}`}
            onClick={() => onChange(active ? null : day)}
            className={cn(
              'tabular flex h-11 items-center justify-center rounded-sm text-sm font-medium outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
              active ? 'bg-brand text-on-brand' : 'bg-surface-2 text-text-2 hover:bg-surface-3 hover:text-text',
            )}
          >
            {day}
          </button>
        );
      })}
    </div>
  );
}

import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react';
import { formatMoney, formatMoneyCompact } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Dot, MARKERS, dayLabel, type CalendarDay } from './shared';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** How much brand colour goes into a day, by spending level. */
const HEAT = [0, 7, 12, 17, 22]; // no darker: the small print on top has to stay readable

/** Whole units in the cell; big numbers go short. */
const cellMoney = (n: number) => (Math.abs(n) < 10_000 ? formatMoney(n, undefined, { decimals: 0 }) : formatMoneyCompact(n));

interface Props {
  label: string;
  days: CalendarDay[];
  today: string;
  showHeat: boolean;
  onOpen: (date: string) => void;
  /** Swipe, or arrowing off either end. `focusDay` is where the cursor lands. */
  onShift: (delta: number, focusDay?: number | 'last') => void;
  focusDay: number | 'last' | null;
}

export function MonthGrid({ label, days, today, showHeat, onOpen, onShift, focusDay }: Props) {
  const initial = () => {
    if (focusDay === 'last') return days.length - 1;
    if (focusDay) return Math.min(focusDay, days.length) - 1;
    const t = days.findIndex((d) => d.date === today);
    return t < 0 ? 0 : t;
  };
  const [active, setActive] = useState(initial);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (focusDay !== null) buttons.current[active]?.focus({ preventScroll: true });
    // Only when a new month arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const offset = (new Date(`${days[0].date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array<null>(offset).fill(null), ...days.map((_, i) => i)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));

  const move = (to: number) => {
    if (to < 0) return onShift(-1, 'last');
    if (to >= days.length) return onShift(1, 1);
    setActive(to);
    buttons.current[to]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const weekday = (offset + i) % 7;
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - 7, ArrowDown: i + 7, Home: Math.max(0, i - weekday), End: Math.min(days.length - 1, i + 6 - weekday) }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      move(to);
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      onShift(e.key === 'PageUp' ? -1 : 1, i + 1);
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) onShift(dx < 0 ? 1 : -1);
  };

  return (
    <div
      role="grid"
      aria-label={label}
      className="flex touch-pan-y flex-col gap-1"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={onTouchEnd}
    >
      <div role="row" className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((d) => (
          <span key={d} role="columnheader" aria-label={d} className="label-caps text-center text-text-3">
            {d.slice(0, 3)}
          </span>
        ))}
      </div>
      {weeks.map((week, w) => (
        <div key={w} role="row" className="grid grid-cols-7 gap-1">
          {week.map((i, c) => {
            if (i === null) return <span key={c} role="gridcell" />;
            const day = days[i];
            const isToday = day.date === today;
            const shaded = showHeat && !!day.heat;
            const parts = [
              dayLabel(day.date),
              isToday && 'today',
              day.net !== 0 && `net ${formatMoney(day.net, undefined, { signed: true })}`,
              ...day.markers.map((m) => MARKERS.find((x) => x.id === m)!.label.toLowerCase()),
              day.balance !== undefined && `forecast balance ${formatMoney(day.balance)}`,
              day.alert && (day.alert === 'low' ? 'running low' : 'below zero'),
              !day.items.length && 'nothing scheduled',
            ];
            return (
              <span key={c} role="gridcell" className="flex min-w-0">
                <button
                  ref={(el) => {
                    buttons.current[i] = el;
                  }}
                  type="button"
                  tabIndex={i === active ? 0 : -1}
                  aria-current={isToday ? 'date' : undefined}
                  data-date={day.date}
                  onClick={() => {
                    setActive(i);
                    onOpen(day.date);
                  }}
                  onFocus={() => setActive(i)}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  style={shaded ? { backgroundColor: `color-mix(in srgb, var(--brand) ${HEAT[day.heat]}%, var(--surface))` } : undefined}
                  className={cn(
                    'relative flex h-14 w-full min-w-0 flex-col items-center gap-0.5 overflow-hidden rounded-md border bg-surface px-0.5 py-1 outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring md:h-24 md:items-stretch md:px-1.5',
                    day.alert === 'negative' ? 'border-negative' : day.alert === 'low' ? 'border-caution' : 'border-border',
                  )}
                >
                  <span className="sr-only">{parts.filter(Boolean).join(', ')}</span>
                  <span className="flex items-center justify-between gap-1" aria-hidden="true">
                    <span className={cn('tabular grid size-6 place-items-center rounded-full text-caption font-medium', isToday ? 'bg-brand text-on-brand' : day.date < today && !shaded ? 'text-text-2' : 'text-text')}>
                      {Number(day.date.slice(8))}
                    </span>
                    {day.alert && <span className={cn('hidden text-caption md:inline', day.alert === 'negative' ? 'text-negative' : 'text-caution')}>Low</span>}
                  </span>
                  <span className="flex h-2 items-center justify-center gap-0.5 md:justify-start md:gap-1" aria-hidden="true">
                    {day.markers.slice(0, 4).map((m) => (
                      <Dot key={m} marker={m} />
                    ))}
                  </span>
                  <span className="hidden min-w-0 flex-col md:flex" aria-hidden="true">
                    {day.net !== 0 && (
                      <span className={cn('tabular truncate text-left text-caption font-medium', shaded ? 'text-text' : day.net > 0 ? 'text-positive' : 'text-text-2')}>
                        {day.net > 0 ? '+' : '−'}
                        {cellMoney(Math.abs(day.net))}
                      </span>
                    )}
                    {day.balance !== undefined && <span className="tabular truncate text-left text-caption text-text-2">{cellMoney(day.balance)}</span>}
                  </span>
                </button>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

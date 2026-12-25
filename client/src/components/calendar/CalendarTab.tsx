import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import { formatMonth } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { toDateInput } from '@/components/activity/shared';
import { DaySheet } from './DaySheet';
import { MonthGrid } from './MonthGrid';
import { Dot, ItemRow, MARKERS, dayLabel, type CalendarDay, type CalendarRange, type Marker } from './shared';

const HIDDEN_KEY = 'vireo_calendar_hidden';
const BACK = 36;
const FORWARD = 12;

const monthIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const fromIndex = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

function readHidden(): Marker[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function CalendarTab() {
  const [params, setParams] = useSearchParams();
  const current = toDateInput().slice(0, 7);
  const raw = params.get('cal') ?? '';
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) && monthIndex(raw) >= monthIndex(current) - BACK && monthIndex(raw) <= monthIndex(current) + FORWARD ? raw : current;

  const [data, setData] = useState<(CalendarRange & { month: string }) | null>(null);
  const [error, setError] = useState('');
  const [hidden, setHidden] = useState<Marker[]>(readHidden);
  const [open, setOpen] = useState<string | null>(null);
  const [focusDay, setFocusDay] = useState<number | 'last' | null>(null);
  const [showEarlier, setShowEarlier] = useState(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    setError('');
    try {
      const res = await api.get<CalendarRange & { month: string }>('/calendar/month', { params: { month } });
      if (id === request.current) setData(res.data);
    } catch (err) {
      if (id === request.current) setError(apiErrorMessage(err, 'Couldn’t load the calendar.'));
    }
  }, [month]);

  useEffect(() => {
    load();
    window.addEventListener(DATA_CHANGED_EVENT, load);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, load);
  }, [load]);

  const goTo = (target: string) => {
    setShowEarlier(false);
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (target === current) next.delete('cal');
        else next.set('cal', target);
        return next;
      },
      { replace: true },
    );
  };
  const canShift = (delta: number) => {
    const i = monthIndex(month) + delta - monthIndex(current);
    return i >= -BACK && i <= FORWARD;
  };
  const shift = (delta: number, focus: number | 'last' | null = null) => {
    if (!canShift(delta)) return;
    setFocusDay(focus);
    goTo(fromIndex(monthIndex(month) + delta));
  };

  const toggle = (marker: Marker) => {
    const next = hidden.includes(marker) ? hidden.filter((m) => m !== marker) : [...hidden, marker];
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    } catch {
      // Private mode: the filter just doesn't stick.
    }
  };

  const ready = data?.month === month;
  const shown: CalendarDay[] = ready
    ? data.days.map((d) => ({
        ...d,
        markers: d.markers.filter((m) => !hidden.includes(m)),
        items: d.items.filter((i) => !i.marker || !hidden.includes(i.marker)),
      }))
    : [];
  const today = data?.today ?? toDateInput();
  const label = formatMonth(Number(month.slice(5)), Number(month.slice(0, 4)));

  // A challenge shows on every one of its days in the grid; the list only needs its start and finish.
  const busy = shown
    .map((d) => ({ ...d, items: d.items.filter((i) => i.marker !== 'challenge' || d.date === today || i.detail === 'Challenge ends' || i.detail?.startsWith('Day 1 ')) }))
    .filter((d) => d.items.length);
  const splitsAtToday = month === today.slice(0, 7);
  const earlier = splitsAtToday ? busy.filter((d) => d.date < today) : [];
  const agenda = splitsAtToday && !showEarlier ? busy.filter((d) => d.date >= today) : busy;

  const spent = shown.reduce((s, d) => s + (d.date <= today ? d.spend : 0), 0);
  const lowDay = shown.find((d) => d.alert);

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Calendar" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-2 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => shift(-1)} disabled={!canShift(-1)}>
            <ChevronLeft />
          </Button>
          <div className="flex flex-col items-center">
            <h2 className="font-display-tight text-xl text-text" aria-live="polite">
              {label}
            </h2>
            {month <= today.slice(0, 7) && (
              <span className="text-caption text-text-3">
                Spent <Money amount={spent} />
              </span>
            )}
          </div>
          <div className="flex items-center">
            <Button
              variant="secondary"
              size="sm"
              className="h-11"
              onClick={() => {
                setFocusDay(null);
                goTo(current);
                if (month === current && ready) setOpen(today);
              }}
            >
              Today
            </Button>
            <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => shift(1)} disabled={!canShift(1)}>
              <ChevronRight />
            </Button>
          </div>
        </div>

        {error ? (
          <EmptyState icon={AlertTriangle} title="That didn’t load" description={error} action={<Button variant="secondary" onClick={load}>Try again</Button>} />
        ) : !ready ? (
          <div aria-busy="true" aria-label="Loading calendar" className="grid grid-cols-7 gap-1">
            {Array.from({ length: 35 }, (_, i) => (
              <Skeleton key={i} className="h-14 md:h-24" />
            ))}
          </div>
        ) : (
          <MonthGrid
            key={month}
            label={label}
            days={shown}
            today={today}
            showHeat={!hidden.includes('expense')}
            focusDay={focusDay}
            onOpen={setOpen}
            onShift={shift}
          />
        )}
      </section>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Show on the calendar">
        {MARKERS.map((m) => (
          <Chip key={m.id} selected={!hidden.includes(m.id)} onClick={() => toggle(m.id)} icon={<Dot marker={m.id} className="size-2" />}>
            {m.label}
          </Chip>
        ))}
      </div>
      <p className="text-caption text-text-3">
        Darker days mean more spending. Days ahead show what’s expected and your forecast balance
        {lowDay ? `; it gets tight around ${dayLabel(lowDay.date, { day: 'numeric', month: 'long' })}.` : '.'}
      </p>

      {ready && !error && (
        <section aria-label="Agenda" className="flex flex-col gap-3 md:hidden">
          {earlier.length > 0 && (
            <Button variant="ghost" onClick={() => setShowEarlier((v) => !v)} aria-expanded={showEarlier}>
              {showEarlier ? 'Hide earlier days' : 'Show earlier days'}
            </Button>
          )}
          {agenda.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-sm text-text-2">
              {month < today.slice(0, 7) ? 'A quiet month. Nothing to show here.' : 'Nothing lined up. Tap a day to add something.'}
            </p>
          ) : (
            agenda.map((d) => (
              <div key={d.date} className="flex flex-col gap-1">
                <h3 className="label-caps px-2 text-text-3">{d.date === today ? 'Today' : dayLabel(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</h3>
                <ul className="flex flex-col rounded-lg border border-border bg-surface p-1">
                  {d.items.map((item) => (
                    <li key={item.id}>
                      <ItemRow item={item} />
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>
      )}

      <DaySheet key={open ?? 'closed'} day={shown.find((d) => d.date === open) ?? null} today={today} onClose={() => setOpen(null)} onAdded={() => window.dispatchEvent(new Event(DATA_CHANGED_EVENT))} />
    </div>
  );
}

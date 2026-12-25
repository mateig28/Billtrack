import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import api from '@/lib/api';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import { Card, CardTitle } from '@/components/ui/card';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { Dot, MARKERS, dayLabel, type CalendarRange } from './shared';

const LINK = '/activity?tab=calendar';

/** Home: the week ahead at a glance. */
export function NextDaysStrip() {
  const [data, setData] = useState<CalendarRange | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const load = () => {
      api
        .get<CalendarRange>('/calendar/upcoming')
        .then((res) => {
          if (!live) return;
          setData(res.data);
          setFailed(false);
        })
        .catch(() => live && setFailed(true));
    };
    load();
    window.addEventListener(DATA_CHANGED_EVENT, load);
    return () => {
      live = false;
      window.removeEventListener(DATA_CHANGED_EVENT, load);
    };
  }, []);

  // A side dish: if it can't load, Home carries on without it.
  if (failed && !data) return null;
  if (!data) return <Skeleton className="h-44 w-full rounded-lg" />;

  const next = data.days
    .flatMap((d) => d.items.map((item) => ({ date: d.date, item })))
    .filter(({ item }) => item.status !== 'done' && (item.marker !== 'challenge' || item.detail === 'Challenge ends'))
    .slice(0, 3);

  return (
    <Card aria-labelledby="next-days-title" role="region" className="gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <CardTitle id="next-days-title">Next 7 days</CardTitle>
        <Link to={LINK} className="-my-2 inline-flex min-h-11 items-center gap-1 text-caption font-medium text-brand-soft underline-offset-4 hover:underline">
          Calendar <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {data.days.map((d) => (
          <li key={d.date}>
            <Link
              to={LINK}
              aria-label={[dayLabel(d.date), ...d.markers.map((m) => MARKERS.find((x) => x.id === m)!.label.toLowerCase()), d.alert && 'balance running low'].filter(Boolean).join(', ')}
              className={cn(
                'flex min-h-14 flex-col items-center gap-0.5 rounded-md border bg-surface-2 py-1.5 outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring',
                d.alert === 'negative' ? 'border-negative' : d.alert === 'low' ? 'border-caution' : d.date === data.today ? 'border-brand' : 'border-border',
              )}
            >
              <span className="text-caption text-text-3">{dayLabel(d.date, { weekday: 'narrow' })}</span>
              <span className="tabular text-sm font-semibold text-text">{Number(d.date.slice(8))}</span>
              <span className="flex h-1.5 gap-0.5">
                {d.markers.slice(0, 3).map((m) => (
                  <Dot key={m} marker={m} />
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {next.length ? (
        <ul className="flex flex-col gap-1.5">
          {next.map(({ date, item }) => (
            <li key={item.id} className="flex items-center gap-2 text-sm">
              <Dot marker={item.marker} className="size-2" />
              <span className="min-w-0 flex-1 truncate text-text">{item.title}</span>
              <span className="shrink-0 text-caption text-text-3">{date === data.today ? 'Today' : dayLabel(date, { weekday: 'short' })}</span>
              {item.amount !== undefined && (
                <Money amount={item.amount} currency={item.currency} kind={item.flow === 'in' ? 'income' : item.flow === 'out' ? 'expense' : 'savings'} className="font-medium" />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-text-2">A calm week. Nothing due, nothing planned.</p>
      )}
    </Card>
  );
}

import { Link } from 'react-router-dom';
import { Repeat, TriangleAlert } from 'lucide-react';
import { dayLabel, ItemRow, type CalendarItem } from '@/components/calendar/shared';
import { relativeDay } from '@/components/recurring/shared';
import { Skeleton } from '@/components/ui/skeleton';
import { HomeCard, SectionError } from './HomeCard';
import type { HomeData } from './useHomeData';

const MAX_ITEMS = 5;

/** "What needs me this week?": late debts first, then bills, pay and plans for the next 7 days. */
export function AgendaCard({ week, friends, isBrandNew, onRetry }: { week: HomeData['week']; friends: HomeData['friends']; isBrandNew: boolean; onRetry: () => void }) {
  const late: CalendarItem[] =
    friends.status === 'ok'
      ? friends.data.due
          .filter((d) => d.overdue)
          .map((d) => ({
            id: `late-${d.id}`,
            marker: 'debt',
            title: d.direction === 'i_owe' ? `Pay ${d.name}` : `${d.name} pays you`,
            detail: `was due ${relativeDay(d.date, true)} · ${d.reason}`,
            amount: d.amount,
            currency: d.currency,
            flow: d.direction === 'i_owe' ? 'out' : 'in',
            status: 'overdue',
            link: `/friends?tab=debts&debt=${d.id}`,
          }))
      : [];
  const ahead =
    week.status === 'ok'
      ? week.data.days
          .flatMap((d) => d.items.map((item) => ({ date: d.date, item })))
          // A running challenge is on every day; only its last one matters here.
          .filter(({ item }) => item.status !== 'done' && item.status !== 'overdue' && (item.marker !== 'challenge' || item.detail === 'Challenge ends'))
      : [];
  const room = Math.max(0, MAX_ITEMS - late.length);
  const hidden = Math.max(0, late.length - MAX_ITEMS) + Math.max(0, ahead.length - room);
  const lowDay = week.status === 'ok' ? week.data.days.find((d) => d.alert) : undefined;
  const empty = week.status === 'ok' && !late.length && !ahead.length;
  // The checklist already covers an account with nothing in it.
  if (empty && isBrandNew) return null;

  return (
    <HomeCard title="Next 7 days" link={{ to: '/future?tab=calendar', label: 'Calendar' }} className="gap-3">
      {week.status === 'loading' ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : week.status === 'error' && !late.length ? (
        <SectionError message={week.message} onRetry={onRetry} />
      ) : empty ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="text-sm text-text-2">A calm week. Nothing due, nothing planned.</p>
          <Link to="/activity?tab=recurring" className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-medium text-brand-soft outline-none hover:text-text focus-visible:ring-2 focus-visible:ring-ring">
            <Repeat className="size-4" strokeWidth={1.75} aria-hidden="true" /> Add a repeating payment
          </Link>
        </div>
      ) : (
        <>
          {lowDay && (
            <p className="flex items-center gap-2 rounded-md bg-caution/10 px-3 py-2 text-sm text-text">
              <TriangleAlert className="size-4 shrink-0 text-caution" strokeWidth={1.75} aria-hidden="true" />
              {lowDay.alert === 'negative' ? 'Your balance could dip below zero' : 'Your balance gets low'} around {dayLabel(lowDay.date, { weekday: 'long', day: 'numeric' })}.
            </p>
          )}
          <ul className="-mx-2 flex flex-col">
            {late.slice(0, MAX_ITEMS).map((item) => (
              <li key={item.id}>
                <ItemRow item={item} />
              </li>
            ))}
            {ahead.slice(0, room).map(({ date, item }) => (
              <li key={`${date}-${item.id}`}>
                <ItemRow item={item} when={relativeDay(date)} />
              </li>
            ))}
          </ul>
          {hidden > 0 && <p className="text-caption text-text-3">And {hidden} more on the calendar.</p>}
        </>
      )}
    </HomeCard>
  );
}

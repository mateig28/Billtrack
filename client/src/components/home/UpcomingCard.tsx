import { CalendarClock, Flame, Lightbulb, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import type { Transaction } from '@/types';
import { HomeCard } from './HomeCard';
import { TxnRow } from './RecentCard';
import type { Section } from './useHomeData';

/** Planned transactions today; recurring bills join in Run 3. */
export function UpcomingCard({ planned }: { planned: Section<Transaction[]> }) {
  const items = planned.status === 'ok' ? planned.data : [];
  return (
    <HomeCard title="Upcoming">
      {planned.status === 'loading' ? (
        <Skeleton className="h-16 w-full" />
      ) : items.length > 0 ? (
        <ul className="flex flex-col">
          {items.map((t) => (
            <li key={t.id}>
              <TxnRow txn={t} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-3 rounded-md border border-dashed border-border-strong p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
            <CalendarClock className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-text">Recurring bills land here soon</span>
            <span className="text-caption text-text-3">Phone plan, streaming, that gym you swear you'll use. Heads-up before they hit.</span>
          </span>
        </div>
      )}
    </HomeCard>
  );
}

const SOON: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Lightbulb, title: 'Insights', text: 'Patterns in your spending, spotted for you.' },
  { icon: Flame, title: 'Roast my month', text: 'An honest, slightly savage recap. With love.' },
];

/** Clearly-marked placeholders for features shipping later this week. */
export function ComingSoonCard() {
  return (
    <HomeCard title="More coming this week">
      <ul className="flex flex-col gap-2">
        {SOON.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-center gap-3 rounded-md bg-surface-2 p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-3 text-text-2">
              <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-medium text-text">{title}</span>
              <span className="text-caption text-text-3">{text}</span>
            </span>
            <Badge tone="outline">Soon</Badge>
          </li>
        ))}
      </ul>
    </HomeCard>
  );
}

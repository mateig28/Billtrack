import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Flame, Lightbulb, Repeat, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import api from '@/lib/api';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';
import { relativeDay, type UpcomingList } from '@/components/recurring/shared';
import type { Transaction } from '@/types';
import { HomeCard } from './HomeCard';
import type { Section } from './useHomeData';

const MAX_ITEMS = 5;

interface Item {
  key: string;
  date: string;
  name: string;
  sub: string;
  amount: number;
  type: 'income' | 'expense' | 'savings';
  category: { icon: string | null; color: string | null };
  planned: boolean;
}

/** Repeating payments due in the next 30 days, plus planned (not-yet-done) transactions. */
function useUpcoming() {
  const [state, setState] = useState<{ status: 'loading' } | { status: 'ok'; data: UpcomingList } | { status: 'error' }>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    api
      .get<UpcomingList>('/recurring/upcoming', { params: { days: 30 } })
      .then((res) => alive && setState({ status: 'ok', data: res.data }))
      .catch(() => alive && setState({ status: 'error' }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** Next 3–5 things on the calendar: repeating payments and planned transactions. */
export function UpcomingCard({ planned }: { planned: Section<Transaction[]> }) {
  const upcoming = useUpcoming();
  const loading = planned.status === 'loading' || upcoming.status === 'loading';

  const items: Item[] = [
    ...(planned.status === 'ok' ? planned.data : []).map<Item>((t) => ({
      key: `p-${t.id}`,
      date: t.date,
      name: t.note?.trim() || t.category.name,
      sub: 'Planned',
      amount: t.amount,
      type: t.type,
      category: t.category,
      planned: true,
    })),
    ...(upcoming.status === 'ok' ? upcoming.data.items : []).map<Item>((u, i) => ({
      key: `r-${u.ruleId}-${i}`,
      date: u.date,
      name: u.name,
      sub: u.category.name,
      amount: u.amount,
      type: u.type,
      category: u.category,
      planned: false,
    })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, MAX_ITEMS);

  const totalOut = upcoming.status === 'ok' ? upcoming.data.totalOut : 0;

  return (
    <HomeCard title="Upcoming" link={items.length > 0 ? { to: '/activity?tab=recurring', label: 'See all' } : undefined}>
      {loading ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-16" />
              </div>
              <Skeleton className="h-4 w-14" />
            </div>
          ))}
        </div>
      ) : items.length > 0 ? (
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col">
            {items.map((it) => (
              <li key={it.key}>
                <Link
                  to={it.planned ? '/activity' : '/activity?tab=recurring'}
                  className="-mx-2 flex min-h-14 items-center gap-3 rounded-md px-2 py-1.5 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-full"
                    style={{ background: categoryTint(it.category.color, 18), color: categoryColor(it.category.color) }}
                  >
                    <CategoryIcon icon={it.category.icon} size={18} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-text">{it.name}</span>
                    <span className="flex min-w-0 items-center gap-1 truncate text-caption text-text-3">
                      {it.planned ? (
                        <CalendarClock className="size-3.5 shrink-0 text-caution" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Repeat className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span className="truncate">
                        {relativeDay(it.date)} · {it.sub}
                      </span>
                    </span>
                  </span>
                  <Money
                    amount={it.amount}
                    kind={it.type === 'income' ? 'income' : it.type === 'savings' ? 'savings' : 'expense'}
                    className="text-sm font-semibold"
                  />
                </Link>
              </li>
            ))}
          </ul>
          {totalOut > 0 && (
            <p className="text-caption text-text-3">
              <Money amount={totalOut} className="font-semibold text-text-2" /> going out on repeat in the next 30 days.
            </p>
          )}
        </div>
      ) : (
        <Link
          to="/activity?tab=recurring"
          className="flex items-center gap-3 rounded-md border border-dashed border-border-strong p-4 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
            <Repeat className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-text">Add a repeating payment</span>
            <span className="text-caption text-text-3">Phone plan, allowance, that gym you swear you'll use. Heads-up before they hit.</span>
          </span>
        </Link>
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

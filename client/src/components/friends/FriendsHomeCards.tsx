// Home: what you're owed and owe, and what falls due this week. Renders nothing until there is something to say.
import { Link } from 'react-router-dom';
import { ChevronRight, Users } from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/card';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useLoad } from './api';
import { relativeDay } from './parts';

interface Summary {
  owedToYou: number;
  youOwe: number;
  due: { id: string; name: string; reason: string; direction: 'i_owe' | 'owes_me'; amount: number; currency: string; date: string; overdue: boolean }[];
}

export function FriendsHomeCards() {
  const { data } = useLoad<Summary>('/social/home');
  if (!data || (!data.owedToYou && !data.youOwe && !data.due.length)) return null;
  return (
    <>
      {(data.owedToYou > 0 || data.youOwe > 0) && (
        <Link to="/friends" className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Card interactive>
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <Users className="size-4.5 text-brand-soft" aria-hidden="true" /> With friends
              </CardTitle>
              <ChevronRight className="size-4 text-text-3" aria-hidden="true" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <p className="flex flex-col">
                <span className="text-caption text-text-3">You’re owed</span>
                <span className="tabular text-xl font-semibold text-positive">{formatMoney(data.owedToYou)}</span>
              </p>
              <p className="flex flex-col">
                <span className="text-caption text-text-3">You owe</span>
                <span className={cn('tabular text-xl font-semibold', data.youOwe > 0 ? 'text-caution' : 'text-text')}>{formatMoney(data.youOwe)}</span>
              </p>
            </div>
          </Card>
        </Link>
      )}
      {data.due.length > 0 && (
        <Card>
          <CardTitle>Due soon</CardTitle>
          <ul className="-mx-2 flex flex-col">
            {data.due.slice(0, 4).map((d) => (
              <li key={d.id}>
                <Link to={`/friends?tab=debts&debt=${d.id}`} className="flex min-h-12 items-center gap-3 rounded-md px-2 py-1.5 outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-text">{d.direction === 'i_owe' ? `Pay ${d.name}` : `${d.name} pays you`}</span>
                    <span className={cn('truncate text-caption', d.overdue ? 'text-negative' : 'text-text-3')}>
                      {d.overdue ? 'Overdue since' : 'Due'} {relativeDay(d.date)} · {d.reason}
                    </span>
                  </span>
                  <span className="tabular text-sm font-semibold text-text">{formatMoney(d.amount, d.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

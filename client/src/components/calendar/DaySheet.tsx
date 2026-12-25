import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HandCoins, Plus } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { TransactionForm } from '@/components/TransactionForm';
import { cn } from '@/lib/utils';
import { ItemRow, dayLabel, type CalendarDay } from './shared';

interface Props {
  day: CalendarDay | null;
  today: string;
  onClose: () => void;
  onAdded: () => void;
}

/** Everything on one day, and what to do about it. */
export function DaySheet({ day, today, onClose, onAdded }: Props) {
  const [adding, setAdding] = useState(false);
  const close = () => {
    setAdding(false);
    onClose();
  };
  if (!day) return null;
  const owes = day.items.some((i) => i.marker === 'debt');
  const title = dayLabel(day.date);

  return (
    <Sheet open onOpenChange={(o) => !o && close()} title={adding ? `Add for ${title}` : title} description={day.date === today ? 'Today' : undefined}>
      {adding ? (
        <TransactionForm
          presetDate={day.date}
          onSuccess={() => {
            close();
            onAdded();
          }}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {(day.net !== 0 || day.balance !== undefined) && (
            <dl className="flex gap-3">
              {day.net !== 0 && (
                <div className="flex flex-1 flex-col rounded-md border border-border bg-surface-2 px-3 py-2">
                  <dt className="label-caps text-text-3">{day.date > today ? 'Expected net' : 'Net'}</dt>
                  <dd className="font-semibold">
                    <Money amount={day.net} kind={day.net > 0 ? 'income' : 'expense'} />
                  </dd>
                </div>
              )}
              {day.balance !== undefined && (
                <div
                  className={cn(
                    'flex flex-1 flex-col rounded-md border bg-surface-2 px-3 py-2',
                    day.alert === 'negative' ? 'border-negative' : day.alert === 'low' ? 'border-caution' : 'border-border',
                  )}
                >
                  <dt className="label-caps text-text-3">Forecast balance</dt>
                  <dd className="font-semibold">
                    <Money amount={day.balance} warn={day.alert === 'negative'} />
                  </dd>
                  {day.alert && (
                    <span className={cn('text-caption', day.alert === 'negative' ? 'text-negative' : 'text-caution')}>
                      {day.alert === 'negative' ? 'Heading below zero' : 'Running low'}
                    </span>
                  )}
                </div>
              )}
            </dl>
          )}
          {day.items.length ? (
            <ul className="-mx-2 flex flex-col">
              {day.items.map((item) => (
                <li key={item.id}>
                  <ItemRow item={item} onNavigate={close} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-text-2">{day.date < today ? 'A quiet one. Your wallet got the day off.' : 'Nothing lined up yet.'}</p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="sm:flex-1" onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" /> Add transaction
            </Button>
            {owes && (
              <Button variant="secondary" className="sm:flex-1" asChild>
                <Link to="/friends?tab=debts" onClick={close}>
                  <HandCoins aria-hidden="true" /> Settle up
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

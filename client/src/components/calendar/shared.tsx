import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Money } from '@/components/ui/money';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

export type Marker = 'income' | 'expense' | 'bill' | 'debt' | 'payday' | 'challenge' | 'autosave';

export interface CalendarItem {
  id: string;
  marker: Marker | null;
  title: string;
  detail?: string;
  amount?: number;
  currency?: string;
  flow: 'in' | 'out' | 'none';
  status: 'done' | 'planned' | 'expected' | 'due' | 'overdue';
  link?: string;
}

export interface CalendarDay {
  date: string;
  items: CalendarItem[];
  markers: Marker[];
  net: number;
  spend: number;
  heat: number;
  balance?: number;
  alert?: 'low' | 'negative';
}

export interface CalendarRange {
  today: string;
  days: CalendarDay[];
}

/** Colour and shape both differ, so the dots don't rely on colour alone. */
export const MARKERS: { id: Marker; label: string; dot: string }[] = [
  { id: 'income', label: 'Money in', dot: 'rounded-full bg-positive' },
  { id: 'expense', label: 'Spending', dot: 'rounded-full bg-text-3' },
  { id: 'bill', label: 'Bills', dot: 'rounded-none bg-caution' },
  { id: 'debt', label: 'Debts', dot: 'rounded-none bg-negative' },
  { id: 'payday', label: 'Payday', dot: 'rotate-45 rounded-none bg-brand-soft' },
  { id: 'challenge', label: 'Challenges', dot: 'rounded-full border border-brand-soft' },
  { id: 'autosave', label: 'Auto-save', dot: 'rounded-full border border-caution' },
];

export function Dot({ marker, className }: { marker: Marker | null; className?: string }) {
  return <span aria-hidden="true" className={cn('inline-block size-1.5 shrink-0', MARKERS.find((m) => m.id === marker)?.dot ?? 'rounded-full bg-border-strong', className)} />;
}

/** A calendar day ("2026-12-25") as text, the same in every time zone. */
export function dayLabel(key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string {
  return formatDate(`${key}T12:00:00Z`, { ...opts, timeZone: 'UTC' });
}

const STATUS: Record<CalendarItem['status'], string | null> = {
  done: null,
  planned: 'Planned',
  expected: 'Expected',
  due: null,
  overdue: 'Overdue',
};

/** One thing on one day. Opens where it lives. `when` says which day, for lists that span several. */
export function ItemRow({ item, when, onNavigate }: { item: CalendarItem; when?: string; onNavigate?: () => void }) {
  const note = [when, STATUS[item.status], item.detail].filter(Boolean).join(' · ');
  const body = (
    <>
      <Dot marker={item.marker} className="size-2" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-text">{item.title}</span>
        {note && <span className={cn('truncate text-caption', item.status === 'overdue' ? 'text-negative' : 'text-text-3')}>{note}</span>}
      </span>
      {item.amount !== undefined && (
        <Money
          amount={item.amount}
          currency={item.currency}
          kind={item.flow === 'in' ? 'income' : item.flow === 'out' ? 'expense' : 'savings'}
          className="text-sm font-semibold"
        />
      )}
      {item.link && <ChevronRight className="size-4 shrink-0 text-text-3" strokeWidth={1.75} aria-hidden="true" />}
    </>
  );
  const row = 'flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5';
  return item.link ? (
    <Link to={item.link} onClick={onNavigate} className={cn(row, 'outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring')}>
      {body}
    </Link>
  ) : (
    <div className={row}>{body}</div>
  );
}

// Small pieces the friend screens share.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DebtStatus } from './shared';
import type { Person } from './api';

function BotBadge() {
  return <span className="shrink-0 text-caption font-normal text-text-3">test friend</span>;
}
export const PersonTag = ({ person }: { person: Person }) => (person.isBot ? <BotBadge /> : person.isGuest ? <Badge tone="neutral">guest</Badge> : null);

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn('label-caps', className)}>{children}</h2>;
}

export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn('flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface', className)}>{children}</ul>;
}

/** A tappable row. Without `onClick` it is plain. */
export function Row({ lead, title, sub, right, onClick, chevron }: { lead?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; chevron?: boolean }) {
  const inner = (
    <>
      {lead}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-text">{title}</span>
        {sub && <span className="truncate text-caption text-text-3">{sub}</span>}
      </span>
      {right && <span className="shrink-0 text-right text-sm">{right}</span>}
      {chevron && <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />}
    </>
  );
  const base = 'flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5';
  return (
    <li>
      {onClick ? (
        <button type="button" onClick={onClick} className={cn(base, 'cursor-pointer outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2')}>
          {inner}
        </button>
      ) : (
        <div className={base}>{inner}</div>
      )}
    </li>
  );
}

export const Face = ({ person, size }: { person: { name: string }; size?: 'sm' | 'md' | 'lg' }) => <Avatar name={person.name} size={size} />;

/** "owes you €12" / "you owe €12" / "all square". */
export function Net({ net, currency, stacked = true, group = false }: { net: number; currency?: string; stacked?: boolean; group?: boolean }) {
  if (!net) return <span className="text-caption text-text-3">all square</span>;
  return (
    <span className={cn('flex', stacked ? 'flex-col items-end' : 'items-baseline gap-1.5')}>
      <span className="text-caption text-text-3">{net > 0 ? (group ? 'you’re owed' : 'owes you') : 'you owe'}</span>
      <span className={cn('tabular font-semibold', net > 0 ? 'text-positive' : 'text-caution')}>{formatMoney(Math.abs(net), currency)}</span>
    </span>
  );
}

const STATUS: Record<DebtStatus, { label: string; tone: 'neutral' | 'brand' | 'positive' | 'caution' | 'negative' }> = {
  open: { label: 'Open', tone: 'neutral' },
  partial: { label: 'Partly paid', tone: 'brand' },
  paid: { label: 'Paid', tone: 'positive' },
  overdue: { label: 'Overdue', tone: 'negative' },
  disputed: { label: 'Disputed', tone: 'caution' },
  forgiven: { label: 'Forgiven', tone: 'positive' },
};
export const StatusBadge = ({ status }: { status: DebtStatus }) => <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>;

/** "Today", "Tomorrow", "3 days ago", or the date. */
export function relativeDay(iso: string): string {
  const days = Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(new Date().toLocaleDateString('en-CA'))) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days < 0 && days > -30) return `${-days} days ago`;
  if (days > 1 && days < 7) return formatDate(iso, { weekday: 'long' });
  return formatDate(iso, { day: 'numeric', month: 'short' });
}

export function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <Button variant="ghost" size="sm" className="-ml-3 h-11 self-start" onClick={onClick}>
      <ArrowLeft /> {label}
    </Button>
  );
}

export function Loading({ error, retry }: { error: string | null; retry: () => void }) {
  if (error)
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-border bg-surface p-4">
        <p className="text-sm text-text-2">{error}</p>
        <Button variant="secondary" size="sm" className="h-11" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-16 w-full rounded-lg" />
      <Skeleton className="h-16 w-full rounded-lg" />
      <Skeleton className="h-16 w-full rounded-lg" />
    </div>
  );
}

/** For things that can't be undone: the first tap asks, the second does it. */
export function ConfirmButton({ children, confirm, onConfirm, ...props }: ButtonProps & { confirm: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <Button
      type="button"
      {...props}
      onBlur={() => setArmed(false)}
      onClick={() => {
        if (!armed) return setArmed(true);
        setArmed(false);
        onConfirm();
      }}
    >
      {armed ? confirm : children}
    </Button>
  );
}

export const selectClass =
  'h-11 w-full min-w-0 rounded-md border border-border bg-surface-2 px-3 text-base text-text outline-none focus-visible:border-brand-soft disabled:opacity-50';

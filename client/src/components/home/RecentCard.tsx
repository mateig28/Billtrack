import { isMoneyIn } from '@/lib/money-direction';
import { Link } from 'react-router-dom';
import { dayHeading } from '@/components/activity/months';
import { dayKey, transactionTitle } from '@/components/activity/shared';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryIcon, categoryColor, categoryTint } from '@/lib/categories';
import type { Transaction } from '@/types';
import { HomeCard, SectionError } from './HomeCard';
import type { Section } from './useHomeData';

function TxnRow({ txn }: { txn: Transaction }) {
  const title = transactionTitle(txn);
  return (
    <Link
      to="/activity"
      className="-mx-2 flex min-h-14 items-center gap-3 rounded-md px-2 py-1.5 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        className="grid size-10 shrink-0 place-items-center rounded-full"
        style={{ background: categoryTint(txn.category.color, 18), color: categoryColor(txn.category.color) }}
      >
        <CategoryIcon icon={txn.category.icon} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-text">{title}</span>
        <span className="truncate text-caption text-text-3">
          {title === txn.category.name ? '' : `${txn.category.name} · `}
          {dayHeading(dayKey(txn.date))}
        </span>
      </span>
      <Money
        amount={txn.amount}
        kind={isMoneyIn(txn.type) ? 'income' : txn.type === 'savings' ? 'savings' : 'expense'}
        className="text-sm font-semibold"
      />
    </Link>
  );
}

/** Last 5 transactions with a "See all" link. */
export function RecentCard({ recent, onRetry }: { recent: Section<{ items: Transaction[]; total: number }>; onRetry: () => void }) {
  return (
    <HomeCard title="Recent" link={{ to: '/activity', label: 'See all' }}>
      {recent.status === 'loading' ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-4 w-14" />
            </div>
          ))}
        </div>
      ) : recent.status === 'error' ? (
        <SectionError message={recent.message} onRetry={onRetry} />
      ) : recent.data.items.length === 0 ? (
        <p className="rounded-md bg-surface-2 p-4 text-sm text-text-2">Nothing logged yet. Suspiciously quiet.</p>
      ) : (
        <ul className="flex flex-col">
          {recent.data.items.map((t) => (
            <li key={t.id}>
              <TxnRow txn={t} />
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}

import { isMoneyIn } from '@/lib/money-direction';
import { CalendarClock } from 'lucide-react';
import { Money } from '@/components/ui/money';
import { Button } from '@/components/ui/button';
import { CategoryIcon, categoryTint } from '@/lib/categories';
import { formatDate } from '@/lib/format';
import { RowMenu } from './RowMenu';
import { SourceBadge } from './SourceBadge';
import { paymentLabel, transactionTitle, type ActivityTransaction, iconColor } from './shared';

interface TransactionRowProps {
  transaction: ActivityTransaction;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onComplete?: () => void;
  completing?: boolean;
}

export function CategoryBubble({ icon, color, size = 'md' }: { icon: string | null; color: string | null; size?: 'md' | 'lg' }) {
  return (
    <span
      className={size === 'lg' ? 'grid size-14 shrink-0 place-items-center rounded-full' : 'grid size-10 shrink-0 place-items-center rounded-full'}
      style={{ backgroundColor: categoryTint(color, 18), color: iconColor(color) }}
    >
      <CategoryIcon icon={icon} size={size === 'lg' ? 24 : 19} />
    </span>
  );
}

export function TransactionRow({ transaction: t, onOpen, onEdit, onDelete, onComplete, completing }: TransactionRowProps) {
  const title = transactionTitle(t);
  const subtitle = [t.subcategory?.name ?? t.category.name, paymentLabel(t.paymentMethod)].filter(Boolean).join(' · ');

  return (
    <li className="flex items-center gap-1 rounded-md transition-colors duration-(--dur-fast) ease-vireo hover:bg-surface-2">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-md py-2 pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CategoryBubble icon={t.category.icon} color={t.category.color} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium text-text">{title}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-caption text-text-3">
            {t.isPending ? (
              <span className="inline-flex min-w-0 items-center gap-1 truncate text-caution">
                <CalendarClock className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                Planned · {formatDate(t.date, { day: 'numeric', month: 'short' })}
              </span>
            ) : (
              <span className="truncate">{subtitle}</span>
            )}
            <SourceBadge transaction={t} />
          </span>
        </span>
        <Money amount={t.amount} kind={isMoneyIn(t.type) ? 'income' : 'expense'} className="text-sm font-semibold" />
      </button>
      {onComplete && (
        <Button size="sm" variant="secondary" onClick={onComplete} loading={completing} className="hidden sm:inline-flex">
          Mark as done
        </Button>
      )}
      <RowMenu label={title} onEdit={onEdit} onDelete={onDelete} onComplete={onComplete} />
    </li>
  );
}

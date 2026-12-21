import type { ReactNode } from 'react';
import { CalendarClock, CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import type { Transaction } from '@/types';
import { Sheet } from '@/components/ui/sheet';
import { Money } from '@/components/ui/money';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/format';
import { CategoryBubble } from '@/components/activity/TransactionRow';
import { paymentLabel, sourceLabel, transactionTitle, type ActivityTransaction } from '@/components/activity/shared';

interface DetailContentProps {
  transaction: Transaction;
  onEdit?: () => void;
  onDelete?: () => void;
  onComplete?: () => void;
  completing?: boolean;
}

interface Props extends DetailContentProps {
  /** Defaults to true, so `{t && <TransactionDetail … />}` keeps working. */
  open?: boolean;
  onClose: () => void;
  /** Kept for backwards compatibility; unused. */
  isAdmin?: boolean;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-3 last:border-b-0">
      <dt className="shrink-0 text-sm text-text-3">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium break-words text-text">{children}</dd>
    </div>
  );
}

/** The body of the transaction detail sheet: hero amount, every field, and Edit / Delete. */
export function TransactionDetailContent({ transaction, onEdit, onDelete, onComplete, completing }: DetailContentProps) {
  const t = transaction as ActivityTransaction;
  const title = transactionTitle(t);
  const pay = paymentLabel(t.paymentMethod);
  const typeLabel = t.type === 'income' ? 'Money in' : t.type === 'savings' ? 'To savings' : 'Money out';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-3 pt-1 text-center">
        <CategoryBubble icon={t.category.icon} color={t.category.color} size="lg" />
        <div className="flex flex-col gap-1">
          <p className="text-sm text-text-2">{title}</p>
          <Money
            amount={t.amount}
            kind={t.type === 'income' ? 'income' : t.type === 'savings' ? 'savings' : 'expense'}
            display
            className="text-4xl"
          />
        </div>
        <div className="flex flex-wrap justify-center gap-1.5">
          <Badge tone={t.type === 'income' ? 'positive' : 'neutral'}>{typeLabel}</Badge>
          {t.isPending && (
            <Badge tone="caution">
              <CalendarClock aria-hidden="true" /> Planned
            </Badge>
          )}
        </div>
      </div>

      <dl className="rounded-lg border border-border bg-surface-2 px-4">
        {t.merchant && <Row label="Merchant">{t.merchant}</Row>}
        <Row label="Category">{t.category.name}</Row>
        {t.subcategory && <Row label="Subcategory">{t.subcategory.name}</Row>}
        <Row label="Date">{formatDate(t.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</Row>
        {pay && <Row label="Paid with">{pay}</Row>}
        {t.note && <Row label="Note">{t.note}</Row>}
        <Row label="Added via">{sourceLabel(t.source)}</Row>
        <Row label="Currency">{t.currency}</Row>
      </dl>

      {(onEdit || onDelete || onComplete) && (
        <div className="flex flex-col gap-2">
          {onComplete && t.isPending && (
            <Button block size="lg" onClick={onComplete} loading={completing}>
              <CheckCircle2 aria-hidden="true" /> Mark as done
            </Button>
          )}
          <div className="flex gap-2">
            {onEdit && (
              <Button variant="secondary" className="flex-1 shrink" onClick={onEdit}>
                <Pencil aria-hidden="true" /> Edit
              </Button>
            )}
            {onDelete && (
              <Button variant="danger" className="flex-1 shrink" onClick={onDelete}>
                <Trash2 aria-hidden="true" /> Delete
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Transaction detail in a Sheet (bottom drawer on phones, dialog from 768px). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function TransactionDetail({ open = true, onClose, isAdmin: _isAdmin, ...rest }: Props) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title="Transaction" hideTitle>
      <TransactionDetailContent {...rest} />
    </Sheet>
  );
}

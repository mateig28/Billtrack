import { isMoneyIn } from '@/lib/money-direction';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, ChevronRight, Pencil, Repeat, Trash2 } from 'lucide-react';
import type { Transaction } from '@/types';
import api, { apiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { Segmented } from '@/components/ui/segmented';
import { SourceBadge } from '@/components/activity/SourceBadge';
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
  /** Called after "Make it recurring" created a rule (e.g. to refresh the list). Hides the action when omitted. */
  onRecurringCreated?: (ruleId: string) => void;
}

type Freq = 'weekly' | 'monthly' | 'yearly';
const FREQ_WORD: Record<Freq, string> = { weekly: 'week', monthly: 'month', yearly: 'year' };

/** "Make it recurring": pick how often, confirm, done. */
function MakeRecurring({ transactionId, onCreated }: { transactionId: string; onCreated: (ruleId: string) => void }) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [frequency, setFrequency] = useState<Freq>('monthly');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.post<{ rule: { id: string } }>(`/recurring/from-transaction/${transactionId}`, { frequency });
      showToast(`Done — repeats every ${FREQ_WORD[frequency]}.`);
      onCreated(res.data.rule.id);
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t make it repeat. Try again.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <Button variant="secondary" block onClick={() => setOpen(true)}>
        <Repeat aria-hidden="true" /> Make it recurring
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-2 p-3">
      <p className="text-sm text-text-2">How often does this one happen? Vireo adds the next ones for you.</p>
      <Segmented
        label="How often"
        block
        value={frequency}
        onChange={setFrequency}
        options={[
          { value: 'weekly', label: 'Weekly' },
          { value: 'monthly', label: 'Monthly' },
          { value: 'yearly', label: 'Yearly' },
        ]}
      />
      <div className="flex gap-2">
        <Button variant="ghost" className="flex-1 shrink" onClick={() => setOpen(false)} disabled={saving}>
          Not now
        </Button>
        <Button className="flex-1 shrink" onClick={save} loading={saving}>
          Make it repeat
        </Button>
      </div>
    </div>
  );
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
export function TransactionDetailContent({ transaction, onEdit, onDelete, onComplete, completing, onRecurringCreated }: DetailContentProps) {
  const [createdRuleId, setCreatedRuleId] = useState<string | null>(null);
  const t = { ...(transaction as ActivityTransaction), ...(createdRuleId && { recurringRuleId: createdRuleId }) };
  const repeats = !!t.recurringRuleId;
  const canRepeat = !!onRecurringCreated && !repeats && !t.isPending && t.type !== 'savings';
  const title = transactionTitle(t);
  const pay = paymentLabel(t.paymentMethod);
  const typeLabel = isMoneyIn(t.type) ? 'Money in' : t.type === 'savings' ? 'To savings' : 'Money out';
  const shared = !!(t as { sharedRef?: string | null }).sharedRef;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-3 pt-1 text-center">
        <CategoryBubble icon={t.category.icon} color={t.category.color} size="lg" />
        <div className="flex flex-col gap-1">
          <p className="text-sm text-text-2">{title}</p>
          <Money
            amount={t.amount}
            kind={isMoneyIn(t.type) ? 'income' : t.type === 'savings' ? 'savings' : 'expense'}
            display
            className="text-4xl"
          />
        </div>
        <div className="flex flex-wrap justify-center gap-1.5">
          <Badge tone={isMoneyIn(t.type) ? 'positive' : 'neutral'}>{typeLabel}</Badge>
          {t.isPending && (
            <Badge tone="caution">
              <CalendarClock aria-hidden="true" /> Planned
            </Badge>
          )}
          {repeats ? (
            <Badge tone="brand">
              <Repeat aria-hidden="true" /> Repeats
            </Badge>
          ) : (
            <SourceBadge transaction={t} className="py-0.5" />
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

      {repeats && (
        <Link
          to="/activity?tab=recurring"
          className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-3.5 py-2.5 text-sm text-text-2 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Repeat className="size-4 shrink-0 text-brand-soft" strokeWidth={1.75} aria-hidden="true" />
          <span className="flex-1">This one repeats. Change or pause it in Recurring.</span>
          <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />
        </Link>
      )}
      {canRepeat && (
        <MakeRecurring
          transactionId={t.id}
          onCreated={(id) => {
            setCreatedRuleId(id);
            onRecurringCreated?.(id);
          }}
        />
      )}

      {shared && (
        <Link
          to="/friends"
          className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-3.5 py-2.5 text-sm text-text-2 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex-1">Shared with friends. Change it from Friends.</span>
          <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />
        </Link>
      )}
      {!shared && t.type === 'expense' && !t.isPending && (
        <Link to={`/friends?split=${t.id}`} className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-3.5 py-2.5 text-sm text-text-2 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring">
          <span className="flex-1">Split this with friends</span>
          <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />
        </Link>
      )}

      {!shared && (onEdit || onDelete || onComplete) && (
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

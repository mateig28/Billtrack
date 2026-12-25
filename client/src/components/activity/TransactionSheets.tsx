import { useState } from 'react';
import { TransactionDetailContent } from '@/components/TransactionDetail';
import { TransactionForm } from '@/components/TransactionForm';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { dataChanged } from '@/lib/events';
import { formatDate } from '@/lib/format';
import { isMoneyIn } from '@/lib/money-direction';
import { toastWithUndo } from '@/lib/undo';
import type { Transaction } from '@/types';
import { transactionTitle, type ActivityTransaction } from './shared';

export type SheetState = { mode: 'closed' } | { mode: 'add' } | { mode: 'detail' | 'edit' | 'delete'; txn: ActivityTransaction };

const TITLES: Record<SheetState['mode'], string> = {
  closed: 'Transaction',
  add: 'Add a transaction',
  detail: 'Transaction',
  edit: 'Edit transaction',
  delete: 'Delete this one?',
};

interface Props {
  sheet: SheetState;
  onSheet: (sheet: SheetState) => void;
  onComplete: (txn: ActivityTransaction) => void;
  completing: boolean;
}

/** One sheet for a transaction: look, edit, delete (with undo) or add. */
export function TransactionSheets({ sheet, onSheet, onComplete, completing }: Props) {
  const { showToast } = useToast();
  const [deleting, setDeleting] = useState(false);
  const close = () => onSheet({ mode: 'closed' });
  const saved = () => {
    close();
    dataChanged();
  };

  const confirmDelete = async () => {
    if (sheet.mode !== 'delete') return;
    setDeleting(true);
    try {
      const { data } = await api.delete<{ undo: string }>(`/finance/transactions/${sheet.txn.id}`);
      toastWithUndo('Deleted. Poof.', data.undo);
      saved();
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t delete it. Try again.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Sheet
      open={sheet.mode !== 'closed'}
      onOpenChange={(open) => !open && close()}
      title={TITLES[sheet.mode]}
      hideTitle={sheet.mode === 'detail'}
      description={sheet.mode === 'delete' ? `${transactionTitle(sheet.txn)} leaves your history and your totals.` : undefined}
      footer={
        sheet.mode === 'delete' ? (
          <>
            <Button variant="secondary" className="flex-1 shrink" onClick={close} disabled={deleting}>
              Keep it
            </Button>
            <Button variant="danger" className="flex-1 shrink" onClick={confirmDelete} loading={deleting}>
              Delete
            </Button>
          </>
        ) : undefined
      }
    >
      {sheet.mode === 'add' && <TransactionForm onSuccess={saved} />}
      {sheet.mode === 'edit' && <TransactionForm key={sheet.txn.id} editTransaction={sheet.txn as Transaction} onSuccess={saved} onCancelEdit={close} />}
      {sheet.mode === 'detail' && (
        <TransactionDetailContent
          transaction={sheet.txn}
          onEdit={() => onSheet({ mode: 'edit', txn: sheet.txn })}
          onDelete={() => onSheet({ mode: 'delete', txn: sheet.txn })}
          onComplete={sheet.txn.isPending ? () => onComplete(sheet.txn) : undefined}
          completing={completing}
          onRecurringCreated={dataChanged}
        />
      )}
      {sheet.mode === 'delete' && (
        <div className="flex items-center justify-between rounded-md border border-border bg-surface-2 px-4 py-3">
          <span className="truncate text-sm text-text-2">{formatDate(sheet.txn.date)}</span>
          <Money amount={sheet.txn.amount} kind={isMoneyIn(sheet.txn.type) ? 'income' : 'expense'} className="font-semibold" />
        </div>
      )}
    </Sheet>
  );
}

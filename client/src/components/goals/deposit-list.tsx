import { Banknote, CreditCard, PiggyBank, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { formatDate } from '@/lib/format';
import type { Deposit } from './types';

interface DepositListProps {
  deposits: Deposit[];
  goalNames: Record<string, string>;
  onDelete: (deposit: Deposit) => void;
}

export function DepositList({ deposits, goalNames, onDelete }: DepositListProps) {
  return (
    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
      {deposits.map((d) => {
        const goalName = d.goalId ? goalNames[d.goalId] : undefined;
        const Method = d.paymentMethod === 'cash' ? Banknote : CreditCard;
        return (
          <li key={d.id} className="flex items-center gap-3 py-2.5 pr-2 pl-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
              <PiggyBank className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm text-text">{d.note || (goalName ? `For ${goalName}` : 'Savings deposit')}</span>
              <span className="flex items-center gap-1.5 truncate text-caption text-text-3">
                {formatDate(d.date, { day: 'numeric', month: 'short' })}
                <span aria-hidden="true">·</span>
                <Method className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span className="sr-only">{d.paymentMethod}</span>
                {goalName && d.note && !d.note.toLowerCase().includes(goalName.toLowerCase()) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{goalName}</span>
                  </>
                )}
              </span>
            </div>
            <Money amount={d.amount} kind="savings" className="text-sm font-semibold" />
            <Button variant="ghost" size="icon-sm" className="size-10" onClick={() => onDelete(d)} aria-label={`Delete ${formatDate(d.date)} deposit`}>
              <Trash2 />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

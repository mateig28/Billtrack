import { useEffect, useState, type FormEvent } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import api, { apiErrorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { MoneyInput } from '@/components/budgets/money-input';
import { parseAmount } from '@/lib/amount';
import type { Goal } from './types';

const NO_GOAL = 'none';

interface AddMoneySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-selected goal (from a goal card), or null for a general deposit. */
  goal: Goal | null;
  activeGoals: Goal[];
  /** Called with the goal id the money went to (if any) and the amount. */
  onSaved: (goalId: string | null, amount: number) => void;
}

export function AddMoneySheet({ open, onOpenChange, goal, activeGoals, onSaved }: AddMoneySheetProps) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'card' | 'cash'>('card');
  const [note, setNote] = useState('');
  const [goalId, setGoalId] = useState<string>(NO_GOAL);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount('');
    setNote('');
    setMethod('card');
    setGoalId(goal?.id ?? NO_GOAL);
    setError(undefined);
  }, [open, goal]);

  const target = activeGoals.find((g) => g.id === goalId) ?? null;
  const toGo = target ? Math.max(0, target.targetAmount - target.currentAmount) : 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = parseAmount(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter an amount above zero.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/finance/savings-deposits', {
        amount: value,
        paymentMethod: method,
        note: note.trim() || null,
        goalId: goalId === NO_GOAL ? undefined : goalId,
      });
      onSaved(goalId === NO_GOAL ? null : goalId, value);
      onOpenChange(false);
    } catch (err) {
      setError(apiErrorMessage(err, 'Couldn’t add that. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={goal ? `Add money to ${goal.name}` : 'Add to savings'}
      description="Moves money from your balance into savings."
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field
          label="Amount"
          htmlFor="deposit-amount"
          error={error}
          hint={target && toGo > 0 ? `${formatMoney(toGo)} to go on ${target.name}.` : undefined}
        >
          <MoneyInput
            id="deposit-amount"
            large
            autoFocus
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError(undefined);
            }}
            aria-invalid={!!error || undefined}
          />
        </Field>

        {!goal && activeGoals.length > 0 && (
          <Field label="Put it towards (optional)">
            <Select value={goalId} onValueChange={setGoalId}>
              <SelectTrigger aria-label="Goal">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_GOAL}>General savings</SelectItem>
                {activeGoals.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}

        <Field label="From">
          <Segmented
            label="Paid from"
            block
            value={method}
            onChange={setMethod}
            options={[
              { value: 'card', label: 'Card' },
              { value: 'cash', label: 'Cash' },
            ]}
          />
        </Field>

        <Field label="Note (optional)" htmlFor="deposit-note">
          <Input id="deposit-note" placeholder="e.g. Birthday money" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        <div className="flex gap-2 pt-1">
          <Button type="button" variant="secondary" className="flex-1" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" loading={saving}>
            Add to savings
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

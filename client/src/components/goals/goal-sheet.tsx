import { useEffect, useState, type FormEvent } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import api, { apiErrorMessage, apiErrorField } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { MoneyInput } from '@/components/budgets/money-input';
import { parseAmount } from '@/lib/amount';
import type { Goal } from './types';

interface GoalSheetProps {
  open: boolean;
  /** null = new goal */
  goal: Goal | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

function toDateInput(d?: string | null) {
  if (!d) return '';
  const date = new Date(d);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function GoalSheet({ open, goal, onOpenChange, onSaved }: GoalSheetProps) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [errors, setErrors] = useState<{ name?: string; target?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(goal?.name ?? '');
    setTarget(goal ? String(goal.targetAmount) : '');
    setDeadline(toDateInput(goal?.deadline));
    setErrors({});
  }, [open, goal]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = parseAmount(target);
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Give it a name you’ll want to see every day.';
    if (!Number.isFinite(value) || value <= 0) next.target = 'Enter a target above zero.';
    setErrors(next);
    if (next.name || next.target) return;

    const payload = {
      name: name.trim(),
      targetAmount: value,
      deadline: deadline ? new Date(`${deadline}T12:00:00`).toISOString() : null,
    };
    setSaving(true);
    try {
      if (goal) {
        await api.put(`/finance/goals/${goal.id}`, payload);
        showToast('Goal updated');
      } else {
        await api.post('/finance/goals', payload);
        showToast(`“${payload.name}” added. Let’s go.`);
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      const msg = apiErrorMessage(err, 'Couldn’t save that goal. Try again.');
      const field = apiErrorField(err);
      setErrors(field === 'name' ? { name: msg } : field === 'targetAmount' ? { target: msg } : { form: msg });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={goal ? 'Edit goal' : 'New goal'}
      description={goal ? undefined : 'Name the thing. Set the number. Savings fill it up in priority order.'}
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="What are you saving for?" htmlFor="goal-name" error={errors.name}>
          <Input
            id="goal-name"
            placeholder="e.g. New laptop, Erasmus trip"
            value={name}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={!!errors.name || undefined}
          />
        </Field>
        <Field label="Target" htmlFor="goal-target" error={errors.target}>
          <MoneyInput
            id="goal-target"
            large
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            aria-invalid={!!errors.target || undefined}
          />
        </Field>
        <Field label="Deadline (optional)" htmlFor="goal-deadline" hint="We’ll work out a monthly pace for you.">
          <Input id="goal-deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        {errors.form && (
          <p className="text-caption text-negative" role="alert">
            {errors.form}
          </p>
        )}
        <div className="flex gap-2 pt-1">
          <Button type="button" variant="secondary" className="flex-1" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" loading={saving}>
            {goal ? 'Save changes' : 'Create goal'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

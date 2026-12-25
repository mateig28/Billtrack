// Write down money one of you lent the other.
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { useAuth } from '@/context/AuthContext';
import api, { apiErrorMessage } from '@/lib/api';
import { parseAmount } from '@/lib/amount';
import { formatDate, formatMoney } from '@/lib/format';
import { dataChanged } from '@/lib/events';
import { useLoad, type Contact, type Person } from './api';
import { planInstallments } from './shared';
import { GuestAdder } from './PeoplePicker';
import { Loading, selectClass } from './parts';

export interface IouPreset {
  other?: string;
}

function IouForm({ preset, contacts, onDone }: { preset: IouPreset; contacts: Contact[]; onDone: (id: string) => void }) {
  const { user } = useAuth();
  const [added, setAdded] = useState<Person[]>([]);
  const [direction, setDirection] = useState<'owes_me' | 'i_owe'>('owes_me');
  const [other, setOther] = useState(preset.other ?? '');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [due, setDue] = useState('');
  const [reminder, setReminder] = useState('on');
  const [parts, setParts] = useState(1);
  const [moved, setMoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const people = [...contacts, ...added.filter((a) => !contacts.some((c) => c.party === a.party))];
  const total = parseAmount(amount);
  const plan = parts > 1 && total > 0 && due ? planInstallments(total, parts, new Date(`${due}T12:00:00Z`)) : [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!other) return setError('Pick who it’s with.');
    if (!(total > 0)) return setError('How much?');
    if (!reason.trim()) return setError('What’s it for?');
    if (parts > 1 && !due) return setError('Pick when the first part is due.');
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post<{ id: string }>('/social/debts', { direction, other, amount: total, reason: reason.trim(), dueDate: due || null, reminder: due ? reminder : 'none', installments: parts, moneyMoved: moved });
      dataChanged();
      onDone(data.id);
    } catch (err) {
      setError(apiErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Segmented
        label="Who owes whom"
        block
        value={direction}
        onChange={setDirection}
        options={[
          { value: 'owes_me', label: 'They owe me' },
          { value: 'i_owe', label: 'I owe them' },
        ]}
      />
      <Field label="Who" htmlFor="iou-who">
        <select id="iou-who" className={selectClass} value={other} onChange={(e) => setOther(e.target.value)}>
          <option value="">Pick a person</option>
          {people.map((p) => (
            <option key={p.party} value={p.party}>
              {p.name}
              {p.isGuest ? ' (guest)' : p.isBot ? ' (test friend)' : ''}
            </option>
          ))}
        </select>
      </Field>
      <GuestAdder
        onAdded={(g) => {
          setAdded((l) => [...l, g]);
          setOther(g.party);
        }}
      />
      <div className="grid grid-cols-[1fr_1.4fr] gap-3">
        <Field label={`Amount (${user!.currency})`} htmlFor="iou-amount">
          <Input id="iou-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="tabular" />
        </Field>
        <Field label="For" htmlFor="iou-reason">
          <Input id="iou-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={80} placeholder="e.g. Concert tickets" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={parts > 1 ? 'First part due' : 'Due date (optional)'} htmlFor="iou-due">
          <Input id="iou-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field label="Pay back in" htmlFor="iou-parts">
          <select id="iou-parts" className={selectClass} value={parts} onChange={(e) => setParts(Number(e.target.value))}>
            <option value={1}>One go</option>
            {[2, 3, 4, 6, 12].map((n) => (
              <option key={n} value={n}>
                {n} monthly parts
              </option>
            ))}
          </select>
        </Field>
      </div>
      {plan.length > 0 && <p className="text-caption text-text-3">{plan.map((p) => `${formatMoney(p.amount)} on ${formatDate(p.dueDate, { day: 'numeric', month: 'short' })}`).join(' · ')}</p>}
      {due && (
        <Field label="Reminders" htmlFor="iou-reminder">
          <select id="iou-reminder" className={selectClass} value={reminder} onChange={(e) => setReminder(e.target.value)}>
            <option value="before">The day before</option>
            <option value="on">On the day</option>
            <option value="overdue">Weekly once overdue</option>
            <option value="none">No reminders</option>
          </select>
        </Field>
      )}
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-text">
        <input type="checkbox" checked={moved} onChange={(e) => setMoved(e.target.checked)} className="size-5 shrink-0 accent-brand" />
        The money is changing hands now, so update my balance
      </label>
      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" block loading={saving}>
        Write it down
      </Button>
    </form>
  );
}

function IouBody({ preset, onDone }: { preset: IouPreset; onDone: (id: string) => void }) {
  const contacts = useLoad<Contact[]>('/social/contacts');
  if (!contacts.data) return <Loading error={contacts.error} retry={contacts.reload} />;
  return <IouForm preset={preset} contacts={contacts.data} onDone={onDone} />;
}

export function IouSheet({ preset, onClose, onDone }: { preset: IouPreset | null; onClose: () => void; onDone: (id: string) => void }) {
  return (
    <Sheet open={!!preset} onOpenChange={(o) => !o && onClose()} title="Add an IOU" description="Memory is generous. Write it down.">
      {preset && <IouBody preset={preset} onDone={onDone} />}
    </Sheet>
  );
}

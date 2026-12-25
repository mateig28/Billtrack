// One debt: what's left, its history, and what either side can do about it.
import { useState } from 'react';
import { Bell, HandCoins, Send, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { parseAmount } from '@/lib/amount';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { inviteLink, LIVE_MS, shareText, useAction, useLoad, type DebtDetail, type Me } from './api';
import { ConfirmButton, Loading, PersonTag, relativeDay, selectClass, StatusBadge } from './parts';
import type { SettlePreset } from './SettleSheet';

const TONES = ['friendly', 'funny', 'firm'] as const;
type Tone = (typeof TONES)[number];
const preset = (tone: Tone, amount: string, reason: string) =>
  tone === 'friendly'
    ? `Hey! Just a little reminder about ${amount} for ${reason}, whenever you get a sec.`
    : tone === 'funny'
      ? `My wallet misses its ${amount} from ${reason}. It keeps asking about you.`
      : `Reminder: ${amount} for ${reason} is still open. Can you sort it this week?`;

function Nudge({ debt, onSent }: { debt: DebtDetail; onSent: () => void }) {
  const { showToast } = useToast();
  const me = useLoad<Me>(debt.other.isGuest ? '/social/me' : null);
  const amount = formatMoney(debt.left, debt.currency);
  const [tone, setTone] = useState<Tone>('friendly');
  const [message, setMessage] = useState(() => preset('friendly', amount, debt.reason));
  const [writing, setWriting] = useState(false);
  const { busy, run } = useAction();

  const write = async () => {
    setWriting(true);
    try {
      const { data } = await api.post<{ message: string; ai: boolean }>(`/social/debts/${debt.id}/nudge-draft`, { tone });
      setMessage(data.message);
      if (!data.ai) showToast('The AI is busy, so here’s a ready-made one.');
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
    } finally {
      setWriting(false);
    }
  };

  const send = () => {
    if (debt.other.isGuest) {
      const invite = me.data ? `\nTrack it together on Vireo: ${inviteLink(me.data.code)}` : '';
      void shareText(message + invite).then((r) => {
        if (r !== 'shared') showToast(r === 'copied' ? 'Reminder copied. Paste it to them.' : 'Couldn’t share that.', r === 'copied' ? 'success' : 'error');
        onSent();
      });
      return;
    }
    void run('nudge', () => api.post(`/social/debts/${debt.id}/nudge`, { message }), `Nudge sent to ${debt.other.name}.`).then((ok) => ok && onSent());
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-2 p-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tone">
        {TONES.map((t) => (
          <Chip
            key={t}
            selected={tone === t}
            onClick={() => {
              setTone(t);
              setMessage(preset(t, amount, debt.reason));
            }}
            className="h-11 capitalize"
          >
            {t}
          </Chip>
        ))}
      </div>
      <Textarea aria-label="Message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={240} />
      <div className="flex gap-2">
        <Button type="button" variant="secondary" className="flex-1 shrink" loading={writing} onClick={() => void write()}>
          <Sparkles /> Write one for me
        </Button>
        <Button type="button" className="flex-1 shrink" loading={busy === 'nudge'} disabled={!message.trim()} onClick={send}>
          <Send /> {debt.other.isGuest ? 'Share' : 'Send'}
        </Button>
      </div>
    </div>
  );
}

function Body({ id, onSettle, onExpense, onClose }: { id: string; onSettle: (p: SettlePreset) => void; onExpense: (id: string) => void; onClose: () => void }) {
  const { data: debt, error, reload } = useLoad<DebtDetail>(`/social/debts/${id}`, LIVE_MS);
  const [panel, setPanel] = useState<'nudge' | 'dispute' | 'edit' | null>(null);
  const [note, setNote] = useState('');
  const [fix, setFix] = useState('');
  const { busy, run } = useAction();
  // Fixed when the sheet opens: rendering stays pure, and the server enforces the day anyway.
  const [openedAt] = useState(() => Date.now());
  if (!debt) return <Loading error={error} retry={reload} />;

  const owedToMe = debt.direction === 'owes_me';
  const open = debt.left > 0;
  const nudgedRecently = !!debt.nudgedAt && openedAt - Date.parse(debt.nudgedAt) < 86_400_000;
  const settle = () => onSettle({ person: debt.other, net: owedToMe ? debt.left : -debt.left, debtId: debt.id });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-1.5 text-center">
        <p className="flex items-center gap-2 text-sm text-text-2">
          {owedToMe ? `${debt.other.name} owes you` : `You owe ${debt.other.name}`} <PersonTag person={debt.other} />
        </p>
        <p className={cn('tabular text-4xl font-semibold', !open ? 'text-text-3' : owedToMe ? 'text-positive' : 'text-text')}>{formatMoney(open ? debt.left : debt.amount, debt.currency)}</p>
        <p className="text-sm text-text-2">{debt.reason}</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <StatusBadge status={debt.status} />
          {debt.next && <span className="text-caption text-text-3">{`${formatMoney(debt.next.amount, debt.currency)} due ${relativeDay(debt.next.date)}`}</span>}
          {debt.paid > 0 && open && <span className="text-caption text-text-3">{formatMoney(debt.paid, debt.currency)} paid so far</span>}
        </div>
      </div>

      {debt.installments.length > 0 && (
        <ul className="flex flex-col rounded-lg border border-border px-3">
          {debt.installments.map((part, i) => {
            const before = debt.installments.slice(0, i + 1).reduce((s, p) => s + p.amount, 0);
            const done = debt.paid + debt.forgiven >= before - 0.001;
            return (
              <li key={part.dueDate} className="flex min-h-11 items-center justify-between gap-3 border-b border-border text-sm last:border-b-0">
                <span className={done ? 'text-text-3 line-through' : 'text-text'}>
                  Part {i + 1} · {formatDate(part.dueDate, { day: 'numeric', month: 'short' })}
                </span>
                <span className="tabular text-text-2">{formatMoney(part.amount, debt.currency)}</span>
              </li>
            );
          })}
        </ul>
      )}

      {open && (
        <div className="flex gap-2">
          <Button className="flex-1 shrink" onClick={settle}>
            <HandCoins /> {owedToMe ? 'Mark as paid' : 'Pay / settle'}
          </Button>
          {owedToMe && (
            <Button variant="secondary" className="flex-1 shrink" disabled={nudgedRecently} onClick={() => setPanel(panel === 'nudge' ? null : 'nudge')}>
              <Bell /> {nudgedRecently ? 'Nudged today' : debt.other.isGuest ? 'Remind' : 'Nudge'}
            </Button>
          )}
        </div>
      )}
      {panel === 'nudge' && <Nudge debt={debt} onSent={() => setPanel(null)} />}

      <div className="flex flex-col gap-1">
        <p className="label-caps">History</p>
        <ol className="flex flex-col gap-2 border-l border-border pl-3">
          {debt.timeline.map((t, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 text-text-2">
                {t.text}
                {t.state && <span className="text-text-3"> · {t.state}</span>}
                <span className="block text-caption text-text-3">{formatDate(t.at, { day: 'numeric', month: 'short' })}</span>
              </span>
              {t.amount !== undefined && <span className="tabular text-text">{formatMoney(t.amount, debt.currency)}</span>}
            </li>
          ))}
        </ol>
      </div>

      {debt.expenseId && (
        <Button variant="secondary" block onClick={() => onExpense(debt.expenseId!)}>
          See the split
        </Button>
      )}

      <div className="flex flex-wrap justify-center gap-1">
        {!owedToMe && !debt.mine && open && !debt.expenseId && !debt.disputeNote && (
          <Button variant="ghost" size="sm" className="h-11" onClick={() => setPanel(panel === 'dispute' ? null : 'dispute')}>
            Something’s off
          </Button>
        )}
        {debt.disputeNote && !debt.expenseId && (
          <Button variant="ghost" size="sm" className="h-11" loading={busy === 'clear'} onClick={() => void run('clear', () => api.post(`/social/debts/${debt.id}/dispute`, { note: null }), 'Dispute cleared.')}>
            Clear dispute
          </Button>
        )}
        {debt.mine && open && !debt.installments.length && (
          <Button variant="ghost" size="sm" className="h-11" onClick={() => setPanel(panel === 'edit' ? null : 'edit')}>
            Edit
          </Button>
        )}
        {owedToMe && open && (
          <ConfirmButton variant="ghost" size="sm" className="h-11" confirm="Forgive it for good?" loading={busy === 'forgive'} onConfirm={() => void run('forgive', () => api.post(`/social/debts/${debt.id}/forgive`), 'Forgiven. Very generous of you.')}>
            Forgive the rest
          </ConfirmButton>
        )}
        {debt.mine && !debt.expenseId && debt.paid === 0 && (
          <ConfirmButton variant="ghost" size="sm" className="h-11 text-negative" confirm="Delete it?" loading={busy === 'delete'} onConfirm={() => void run('delete', () => api.delete(`/social/debts/${debt.id}`), 'IOU deleted.').then((ok) => ok && onClose())}>
            Delete
          </ConfirmButton>
        )}
      </div>

      {panel === 'dispute' && (
        <div className="flex gap-2">
          <Input aria-label="What’s off" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="What’s off?" />
          <Button loading={busy === 'dispute'} disabled={!note.trim()} onClick={() => void run('dispute', () => api.post(`/social/debts/${debt.id}/dispute`, { note: note.trim() }), 'Flagged.').then((ok) => ok && setPanel(null))}>
            Send
          </Button>
        </div>
      )}
      {panel === 'edit' && (
        <form
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface-2 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const amount = parseAmount(fix);
            void run('edit', () => api.patch(`/social/debts/${debt.id}`, { dueDate: form.get('due') || null, reminder: form.get('reminder'), ...(amount > 0 && { amount }) }), 'Updated.').then((ok) => ok && setPanel(null));
          }}
        >
          {!debt.expenseId && debt.paid === 0 && (
            <Field label="Amount" htmlFor="debt-amount">
              <Input id="debt-amount" inputMode="decimal" value={fix} placeholder={String(debt.amount)} onChange={(e) => setFix(e.target.value)} />
            </Field>
          )}
          <Field label="Due date" htmlFor="debt-due">
            <Input id="debt-due" name="due" type="date" defaultValue={debt.dueDate ?? ''} />
          </Field>
          <Field label="Reminders" htmlFor="debt-reminder">
            <select id="debt-reminder" name="reminder" className={selectClass} defaultValue={debt.reminder}>
              <option value="before">The day before</option>
              <option value="on">On the day</option>
              <option value="overdue">Weekly once overdue</option>
              <option value="none">No reminders</option>
            </select>
          </Field>
          <Button type="submit" loading={busy === 'edit'}>
            Save
          </Button>
        </form>
      )}
    </div>
  );
}

export function DebtSheet({ id, onClose, ...rest }: { id: string | null; onClose: () => void; onSettle: (p: SettlePreset) => void; onExpense: (id: string) => void }) {
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} title="IOU" hideTitle>
      {id && <Body key={id} id={id} onClose={onClose} {...rest} />}
    </Sheet>
  );
}

// Settling up: pay outside Vireo (with a shortcut if they shared one), then record it here.
import { useState, type FormEvent } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/context/ToastContext';
import api from '@/lib/api';
import { parseAmount } from '@/lib/amount';
import { getCurrentCurrency, formatMoney } from '@/lib/format';
import { copyText, useAction, useLoad, type Person, type Profile } from './api';

export interface SettlePreset {
  person: Person;
  /** Positive: they owe me. */
  net: number;
  groupId?: string;
  debtId?: string;
}

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'revolut', label: 'Revolut' },
  { value: 'paypal', label: 'PayPal' },
  { value: 'other', label: 'Other' },
] as const;

/** "Pay Mara" shortcuts from the links they chose to share. */
export function PayButtons({ person, amount }: { person: Person; amount: number }) {
  const { showToast } = useToast();
  const { data } = useLoad<Profile>(person.isGuest ? null : `/social/people/${person.party}`);
  const links = data?.links;
  if (!links || !(links.revolut || links.paypal || links.iban)) return null;
  const first = person.name.split(' ')[0];
  return (
    <div className="flex flex-col gap-2">
      {links.revolut && (
        <Button asChild variant="secondary" block>
          <a href={`https://revolut.me/${encodeURIComponent(links.revolut)}`} target="_blank" rel="noopener noreferrer">
            Pay {first} on Revolut <ExternalLink />
          </a>
        </Button>
      )}
      {links.paypal && (
        <Button asChild variant="secondary" block>
          <a href={`https://paypal.me/${encodeURIComponent(links.paypal)}${amount > 0 ? `/${amount.toFixed(2)}${getCurrentCurrency()}` : ''}`} target="_blank" rel="noopener noreferrer">
            Pay {first} on PayPal <ExternalLink />
          </a>
        </Button>
      )}
      {links.iban && (
        <Button variant="secondary" block onClick={() => void copyText(links.iban!).then((ok) => showToast(ok ? 'IBAN copied.' : 'Couldn’t copy the IBAN.', ok ? 'success' : 'error'))}>
          <span className="tabular truncate">{links.iban}</span> <Copy />
        </Button>
      )}
    </div>
  );
}

function SettleForm({ preset, onDone }: { preset: SettlePreset; onDone: () => void }) {
  const { person, net, groupId, debtId } = preset;
  const iPay = net < 0;
  const owed = Math.abs(net);
  const [amount, setAmount] = useState(owed.toFixed(2));
  const [method, setMethod] = useState<(typeof METHODS)[number]['value']>('cash');
  const [note, setNote] = useState('');
  const { busy, run } = useAction();
  const value = parseAmount(amount);
  const valid = value > 0 && value <= owed + 0.001;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const waits = iPay && !person.isGuest;
    void run(
      'pay',
      () => api.post('/social/payments', { with: person.party, direction: iPay ? 'i_paid' : 'they_paid', amount: value, method, note: note.trim() || null, groupId: groupId ?? null, debtId }),
      waits ? `Recorded. Waiting for ${person.name} to confirm.` : 'Settled and recorded.',
    ).then((ok) => ok && onDone());
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p className="text-sm text-text-2">
        {iPay ? `You owe ${person.name}` : `${person.name} owes you`} <span className="tabular font-semibold text-text">{formatMoney(owed)}</span>. {iPay ? 'Pay however you like, then record it.' : 'Record it once the money arrives.'}
      </p>
      {iPay && <PayButtons person={person} amount={value || owed} />}
      <Field label="Amount" htmlFor="settle-amount" error={amount && !valid ? `Up to ${formatMoney(owed)}` : undefined} hint="Paying part of it is fine.">
        <Input id="settle-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular h-13 text-xl font-semibold" />
      </Field>
      <div className="flex flex-wrap gap-2" role="group" aria-label="How it was paid">
        {METHODS.map((m) => (
          <Chip key={m.value} selected={method === m.value} onClick={() => setMethod(m.value)} className="h-11">
            {m.label}
          </Chip>
        ))}
      </div>
      <Field label="Note (optional)" htmlFor="settle-note">
        <Input id="settle-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </Field>
      <Button type="submit" size="lg" block loading={busy === 'pay'} disabled={!valid}>
        {iPay ? 'I’ve paid this' : 'I got this money'}
      </Button>
    </form>
  );
}

export function SettleSheet({ preset, onClose }: { preset: SettlePreset | null; onClose: () => void }) {
  return (
    <Sheet open={!!preset} onOpenChange={(o) => !o && onClose()} title="Settle up" description="Vireo keeps the record. Your bank does the moving.">
      {preset && <SettleForm preset={preset} onDone={onClose} />}
    </Sheet>
  );
}

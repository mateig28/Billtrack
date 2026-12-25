import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorField, apiErrorMessage } from '@/lib/api';
import { useLoad, type Me, type PaymentLinks } from './api';

const FIELDS = [
  { key: 'revolut', label: 'Revolut.me username', placeholder: 'e.g. samrivera' },
  { key: 'paypal', label: 'PayPal.me username', placeholder: 'e.g. SamRivera' },
  { key: 'iban', label: 'IBAN', placeholder: 'Only accepted friends can see it' },
] as const;

function Editor({ saved }: { saved: PaymentLinks }) {
  const { showToast } = useToast();
  const [values, setValues] = useState<PaymentLinks>(saved);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.put<Me>('/social/payment-links', { revolut: values.revolut ?? '', paypal: values.paypal ?? '', iban: values.iban ?? '' });
      setValues(data.paymentLinks);
      showToast('Saved. Getting paid just got easier.');
    } catch (err) {
      setError({ field: apiErrorField(err), message: apiErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      {FIELDS.map((f) => (
        <Field key={f.key} label={f.label} htmlFor={`pay-${f.key}`} error={error?.field === f.key ? error.message : undefined}>
          <Input id={`pay-${f.key}`} value={values[f.key] ?? ''} placeholder={f.placeholder} maxLength={60} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
        </Field>
      ))}
      {error && !error.field && <p className="text-caption text-negative">{error.message}</p>}
      <Button type="submit" loading={saving} className="self-start">
        Save payment links
      </Button>
    </form>
  );
}

/** Settings: where friends can pay you. Vireo only shows these; it never moves money. */
export function PaymentLinksCard() {
  const { data, error } = useLoad<Me>('/social/me');
  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardTitle>Payment links</CardTitle>
        <CardDescription>Optional. Friends who owe you get a “Pay” button. Vireo never touches the money.</CardDescription>
      </div>
      {data ? <Editor key={data.id} saved={data.paymentLinks} /> : error ? <p className="text-sm text-text-2">{error}</p> : <Skeleton className="h-40 w-full" />}
    </Card>
  );
}

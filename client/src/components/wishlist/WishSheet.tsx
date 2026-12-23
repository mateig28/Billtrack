import { useEffect, useState, type FormEvent } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { MoneyInput } from '@/components/budgets/money-input';
import { parseAmount } from '@/lib/amount';
import api, { apiErrorField, apiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Wish } from './types';

const EMOJI: { value: string; label: string }[] = [
  { value: '👟', label: 'Sneakers' },
  { value: '👕', label: 'Clothes' },
  { value: '🧥', label: 'Jacket' },
  { value: '🎮', label: 'Gaming' },
  { value: '🎧', label: 'Headphones' },
  { value: '⌨️', label: 'Keyboard' },
  { value: '📱', label: 'Phone' },
  { value: '💻', label: 'Computer' },
  { value: '📷', label: 'Camera' },
  { value: '🎟️', label: 'Tickets' },
  { value: '✈️', label: 'Travel' },
  { value: '🛹', label: 'Sport' },
  { value: '🎸', label: 'Music' },
  { value: '📚', label: 'Books' },
  { value: '💄', label: 'Beauty' },
  { value: '🎁', label: 'Something else' },
];

interface WishSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cooldownHours: number;
  onAdded: (item: Wish) => void;
}

type Errors = Partial<Record<'name' | 'price' | 'url' | 'form', string>>;

export function WishSheet({ open, onOpenChange, cooldownHours, onAdded }: WishSheetProps) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [emoji, setEmoji] = useState('🎁');
  const [url, setUrl] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setPrice('');
    setEmoji('🎁');
    setUrl('');
    setReason('');
    setErrors({});
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = parseAmount(price);
    const next: Errors = {};
    if (!name.trim()) next.name = 'Give it a name.';
    if (!Number.isFinite(value) || value <= 0) next.price = 'Enter a price above zero.';
    if (url.trim() && !/^https?:\/\//i.test(url.trim())) next.url = 'Links need to start with http:// or https://';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const { data } = await api.post<{ item: Wish }>('/wishlist', {
        name: name.trim(),
        price: value,
        emoji,
        url: url.trim(),
        reason: reason.trim(),
      });
      onAdded(data.item);
      onOpenChange(false);
    } catch (err) {
      const field = apiErrorField(err);
      const key = field === 'name' || field === 'price' || field === 'url' ? field : 'form';
      setErrors({ [key]: apiErrorMessage(err, 'Couldn’t save that. Try again.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Park it for a bit"
      description={`It cools down for ${cooldownHours} hours. Still want it after? Fair enough.`}
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="What is it?" htmlFor="wish-name" error={errors.name}>
          <Input
            id="wish-name"
            placeholder="e.g. White sneakers"
            maxLength={60}
            autoComplete="off"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((v) => ({ ...v, name: undefined }));
            }}
            aria-invalid={!!errors.name || undefined}
          />
        </Field>
        <Field label="Price" htmlFor="wish-price" error={errors.price}>
          <MoneyInput id="wish-price" value={price} onChange={(e) => {
            setPrice(e.target.value);
            setErrors((v) => ({ ...v, price: undefined }));
          }} aria-invalid={!!errors.price || undefined} />
        </Field>

        <Field label="Pick a vibe">
          <div role="radiogroup" aria-label="Emoji" className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
            {EMOJI.map((e) => (
              <button
                key={e.value}
                type="button"
                role="radio"
                aria-checked={emoji === e.value}
                aria-label={e.label}
                onClick={() => setEmoji(e.value)}
                className={cn(
                  'grid aspect-square place-items-center rounded-md border text-xl outline-none transition-colors duration-(--dur-fast) focus-visible:ring-2 focus-visible:ring-ring',
                  emoji === e.value ? 'border-brand-soft bg-brand-tint' : 'border-border bg-surface-2 hover:border-border-strong',
                )}
              >
                <span aria-hidden="true">{e.value}</span>
              </button>
            ))}
          </div>
        </Field>

        <Field label="Link (optional)" htmlFor="wish-url" error={errors.url}>
          <Input
            id="wish-url"
            type="url"
            inputMode="url"
            placeholder="https://"
            maxLength={500}
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setErrors((v) => ({ ...v, url: undefined }));
            }}
            aria-invalid={!!errors.url || undefined}
          />
        </Field>
        <Field label="Why do you want it? (optional)" htmlFor="wish-reason" hint="Future you will read this. Be honest.">
          <Textarea id="wish-reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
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
            Start cooldown
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

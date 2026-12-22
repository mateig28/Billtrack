import { useEffect, useState, type FormEvent } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import api from '@/lib/api';
import { formatMoney } from '@/lib/format';
import type { Wish } from './types';

interface Category {
  id: string;
  name: string;
  type: string;
}

interface BuySheetProps {
  item: Wish | null;
  onClose: () => void;
  busy: boolean;
  onConfirm: (item: Wish, choice: { categoryId?: string; paymentMethod: 'card' | 'cash' }) => void;
}

export function BuySheet({ item, onClose, busy, onConfirm }: BuySheetProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [method, setMethod] = useState<'card' | 'cash'>('card');

  useEffect(() => {
    if (!item || categories.length) return;
    api
      .get<Category[]>('/finance/categories')
      .then(({ data }) => {
        const spending = data.filter((c) => c.type === 'expense');
        setCategories(spending);
        setCategoryId((current) => current || (spending.find((c) => c.name === 'Shopping')?.id ?? ''));
      })
      .catch(() => {
        // Without the list the server files it under Shopping.
      });
  }, [item, categories.length]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (item) onConfirm(item, { categoryId: categoryId || undefined, paymentMethod: method });
  };

  return (
    <Sheet
      open={item !== null}
      onOpenChange={(open) => !open && onClose()}
      title={item ? `Buy ${item.name}?` : 'Buy it'}
      description={item ? `We’ll log ${formatMoney(item.price)} as money out, today.` : undefined}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        {categories.length > 0 && (
          <Field label="Category">
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger aria-label="Category" className="w-full">
                <SelectValue placeholder="Shopping" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <Field label="Paid with">
          <Segmented
            label="Paid with"
            block
            value={method}
            onChange={setMethod}
            options={[
              { value: 'card', label: 'Card' },
              { value: 'cash', label: 'Cash' },
            ]}
          />
        </Field>
        <div className="flex gap-2 pt-1">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose} disabled={busy}>
            Not yet
          </Button>
          <Button type="submit" className="flex-1" loading={busy}>
            Log purchase
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

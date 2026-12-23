import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, Scissors, Trash2 } from 'lucide-react';
import type { Category } from '@/types';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Money } from '@/components/ui/money';
import { MoneyInput } from '@/components/budgets/money-input';
import { parseAmount } from '@/lib/amount';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toDateInput } from '@/components/activity/shared';
import { CategoryPicker } from './CategoryPicker';
import type { CommitPayload, CommitRow, SnapDone, SnapReceipt } from './types';

interface Props {
  receipt: SnapReceipt;
  categories: Category[];
  saving: boolean;
  onSave: (payload: CommitPayload, done: SnapDone) => void;
  onRetake: () => void;
}

interface ItemDraft {
  key: number;
  name: string;
  amount: string;
  categoryId: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const fmtInput = (n: number) => n.toFixed(2);

/** Step 3 for a receipt: one expense prefilled, or split by items across categories. */
export function ReceiptReview({ receipt, categories, saving, onSave, onRetake }: Props) {
  const expenseCats = useMemo(() => categories.filter((c) => c.type === 'expense'), [categories]);
  const fallbackCat = expenseCats.find((c) => c.name === 'Other')?.id ?? expenseCats[0]?.id ?? '';
  const validCat = (id?: string) => (id && expenseCats.some((c) => c.id === id) ? id : fallbackCat);

  const suggestedId = validCat(receipt.suggestion?.categoryId);
  const [merchant, setMerchant] = useState(receipt.suggestion?.cleanName || receipt.merchant);
  const [amount, setAmount] = useState(fmtInput(receipt.total));
  const [date, setDate] = useState(receipt.date);
  const [categoryId, setCategoryId] = useState(suggestedId);
  const [payment, setPayment] = useState<'card' | 'cash'>('card');
  const [note, setNote] = useState('');
  const [split, setSplit] = useState(false);
  const [items, setItems] = useState<ItemDraft[]>(() =>
    receipt.items.map((it, i) => ({ key: i, name: it.name, amount: fmtInput(it.amount), categoryId: validCat(it.suggestion?.categoryId ?? receipt.suggestion?.categoryId) })),
  );
  const [nextKey, setNextKey] = useState(receipt.items.length);
  const [errors, setErrors] = useState<{ amount?: string; merchant?: string }>({});

  const total = parseAmount(amount);
  const itemsSum = round2(items.reduce((s, it) => s + (parseAmount(it.amount) || 0), 0));
  const rest = Number.isFinite(total) ? round2(total - itemsSum) : NaN;
  const over = Number.isFinite(rest) && rest < -0.005;
  const badItem = items.some((it) => !(parseAmount(it.amount) > 0) || !it.name.trim());

  const updateItem = (key: number, patch: Partial<ItemDraft>) => setItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  const submit = () => {
    const e: typeof errors = {};
    if (!(total > 0)) e.amount = 'Enter the total you paid.';
    if (!merchant.trim()) e.merchant = 'Where was this?';
    setErrors(e);
    if (Object.keys(e).length) return;
    if (split && (over || badItem)) return;

    const name = merchant.trim().slice(0, 80);
    const merchantKey = receipt.merchantKey;
    const base = { date, merchant: name, merchantKey, type: 'expense' as const, paymentMethod: payment };
    let rows: CommitRow[];

    if (split && items.length) {
      // One transaction per category; the note lists the items in it.
      const groups = new Map<string, { amount: number; names: string[] }>();
      for (const it of items) {
        const g = groups.get(it.categoryId) ?? { amount: 0, names: [] };
        g.amount += parseAmount(it.amount);
        g.names.push(it.name.trim());
        groups.set(it.categoryId, g);
      }
      if (rest > 0.005) {
        const g = groups.get(categoryId) ?? { amount: 0, names: [] };
        g.amount += rest;
        g.names.push('everything else');
        groups.set(categoryId, g);
      }
      rows = [...groups.entries()].map(([catId, g], i) => {
        const fromItems = g.names.join(', ');
        const description = (note.trim() ? `${note.trim()} · ${fromItems}` : fromItems).slice(0, 200);
        return {
          ...base,
          description,
          amount: round2(g.amount),
          categoryId: catId,
          importHash: `${receipt.importHash}-${i}`,
          aiCategorized: receipt.items.some((it) => it.suggestion?.via === 'ai' && it.suggestion.categoryId === catId),
        };
      });
    } else {
      rows = [
        {
          ...base,
          description: (note.trim() || `Receipt from ${name}`).slice(0, 200),
          amount: round2(total),
          categoryId,
          importHash: receipt.importHash,
          aiCategorized: receipt.suggestion?.via === 'ai' && categoryId === receipt.suggestion.categoryId,
        },
      ];
    }

    const remember = !split && categoryId !== suggestedId && merchantKey ? [{ merchantKey, categoryId }] : [];
    onSave(
      { source: 'snap', label: `Receipt – ${name}`.slice(0, 80), rowCount: rows.length, duplicateCount: 0, rows, remember },
      { count: rows.length, total: round2(total), merchant: name },
    );
  };

  const canSplit = receipt.items.length > 0 || split;

  return (
    <div className="flex flex-col gap-5" data-testid="snap-receipt-review">
      <div className="flex flex-col items-center gap-1 rounded-xl border border-border bg-surface px-4 py-5 text-center">
        <span className="label-caps">Total paid</span>
        <Money amount={Number.isFinite(total) ? total : 0} display className="text-4xl text-text" />
        <span className="text-sm text-text-2">at {merchant.trim() || 'somewhere'}</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Merchant" htmlFor="snap-merchant" error={errors.merchant}>
          <Input id="snap-merchant" value={merchant} maxLength={80} onChange={(e) => setMerchant(e.target.value)} aria-invalid={!!errors.merchant} />
        </Field>
        <Field label="Total" htmlFor="snap-amount" error={errors.amount}>
          <MoneyInput id="snap-amount" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!errors.amount} />
        </Field>
        <Field label="Date" htmlFor="snap-date">
          <Input id="snap-date" type="date" value={date} max={toDateInput()} onChange={(e) => setDate(e.target.value || receipt.date)} />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-text-2">Paid with</span>
          <Segmented
            label="Payment method"
            value={payment}
            onChange={setPayment}
            block
            options={[
              { value: 'card', label: 'Card' },
              { value: 'cash', label: 'Cash' },
            ]}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-caption font-medium text-text-2">{split ? 'Category for everything else' : 'Category'}</span>
        <div className="flex flex-wrap items-center gap-2">
          <CategoryPicker
            categories={categories}
            type="expense"
            value={categoryId}
            onChange={setCategoryId}
            suggested={categoryId === suggestedId && !!receipt.suggestion}
            forLabel={merchant}
          />
          {receipt.suggestion && categoryId === suggestedId && (
            <span className="text-caption text-text-3">
              {receipt.suggestion.via === 'rule' ? 'Like last time' : receipt.suggestion.via === 'ai' ? 'Suggested by AI' : 'Our best guess'}
            </span>
          )}
        </div>
      </div>

      <Field label="Note (optional)" htmlFor="snap-note">
        <Input id="snap-note" value={note} maxLength={120} placeholder="Weekly shop, party snacks…" onChange={(e) => setNote(e.target.value)} />
      </Field>

      {canSplit && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold text-text">Split by items</span>
              <span className="text-caption text-text-3">Snacks and toothpaste aren’t the same thing. Sort them.</span>
            </div>
            <Button variant={split ? 'secondary' : 'ghost'} size="sm" onClick={() => setSplit((s) => !s)} aria-pressed={split} data-testid="snap-split-toggle">
              <Scissors aria-hidden="true" />
              {split ? 'One expense' : 'Split'}
            </Button>
          </div>

          {split && (
            <>
              <ul className="flex flex-col divide-y divide-border">
                {items.map((it) => (
                  <li key={it.key} className="flex flex-col gap-2 py-3 first:pt-0">
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label="Item name"
                        value={it.name}
                        maxLength={60}
                        onChange={(e) => updateItem(it.key, { name: e.target.value })}
                        className="h-11 flex-1 text-sm"
                      />
                      <div className="w-28 shrink-0">
                        <MoneyInput
                          aria-label={`Amount for ${it.name || 'item'}`}
                          value={it.amount}
                          onChange={(e) => updateItem(it.key, { amount: e.target.value })}
                          aria-invalid={!(parseAmount(it.amount) > 0)}
                          className="h-11 text-right text-sm"
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${it.name || 'item'}`}
                        onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                    <CategoryPicker
                      size="sm"
                      categories={categories}
                      type="expense"
                      value={it.categoryId}
                      onChange={(id) => updateItem(it.key, { categoryId: id })}
                      forLabel={it.name}
                    />
                  </li>
                ))}
              </ul>
              <Button
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() => {
                  setItems((l) => [...l, { key: nextKey, name: '', amount: '', categoryId }]);
                  setNextKey((k) => k + 1);
                }}
              >
                <Plus aria-hidden="true" />
                Add an item
              </Button>

              <div
                className={cn(
                  'flex items-start gap-2 rounded-md px-3 py-2.5 text-caption',
                  over ? 'bg-negative/10 text-negative' : 'bg-surface-2 text-text-2',
                )}
                role={over ? 'alert' : undefined}
              >
                {over ? <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <Check className="mt-0.5 size-4 shrink-0 text-brand-soft" aria-hidden="true" />}
                <span>
                  Items add up to <span className="tabular font-semibold">{formatMoney(itemsSum)}</span> of{' '}
                  <span className="tabular font-semibold">{formatMoney(Number.isFinite(total) ? total : 0)}</span>.{' '}
                  {over
                    ? 'That’s more than the total. Fix an amount to save.'
                    : rest > 0.005
                      ? `The other ${formatMoney(rest)} goes to the main category.`
                      : 'Spot on.'}
                </span>
              </div>
            </>
          )}
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onRetake} disabled={saving}>
          Retake photo
        </Button>
        <Button size="lg" onClick={submit} loading={saving} disabled={split && (over || badItem)} data-testid="snap-save">
          <Check aria-hidden="true" />
          {split ? 'Save split' : 'Save expense'}
        </Button>
      </div>
    </div>
  );
}

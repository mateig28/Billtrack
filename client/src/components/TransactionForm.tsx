import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CalendarClock, Mic, Repeat } from 'lucide-react';
import api, { apiErrorMessage } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { categoryEnabled, sortCategories } from '@/lib/personalize';
import { useToast } from '@/context/ToastContext';
import type { Category, Transaction } from '@/types';
import { MAX_AMOUNT, parseAmount } from '@/lib/amount';
import { currencySymbol, getCurrentCurrency } from '@/lib/format';
import { SPEAK_EVENT } from '@/lib/events';
import { CategoryIcon, categoryTint } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { Chip } from '@/components/ui/chip';
import { SwitchRow } from '@/components/activity/Switch';
import { iconColor, toDateInput, type ActivityTransaction } from '@/components/activity/shared';

type TxnType = 'expense' | 'income';

interface Props {
  /** Called after a successful save (the shell uses it to refresh data). */
  onSuccess: (saved?: Transaction) => void;
  editTransaction?: Transaction | null;
  onCancelEdit?: () => void;
  presetCategoryId?: string;
  presetType?: TxnType;
  /** YYYY-MM-DD to start from (e.g. a calendar day). A future one starts as planned. */
  presetDate?: string;
}

/** "2026-12-05" → "5th". */
function dayOrdinal(date: string): string {
  const n = Number(date.slice(8, 10)) || 1;
  const rem = n % 100;
  if (rem >= 11 && rem <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

/** Amount first, then type, category, details. Used by the Add sheet and by Edit. */
export function TransactionForm({
  onSuccess,
  editTransaction,
  onCancelEdit,
  presetCategoryId,
  presetType,
  presetDate,
}: Props) {
  const { showToast } = useToast();
  const edit = (editTransaction ?? null) as ActivityTransaction | null;
  const isEditing = !!edit;
  const lockedCategory = !!presetCategoryId && !isEditing;

  const [type, setType] = useState<TxnType>(edit ? (edit.type === 'income' ? 'income' : 'expense') : (presetType ?? 'expense'));
  const [amount, setAmount] = useState(edit ? String(edit.amount) : '');
  const [categoryId, setCategoryId] = useState(edit?.categoryId ?? presetCategoryId ?? '');
  const [subcategoryId, setSubcategoryId] = useState(edit?.subcategoryId ?? '');
  const [merchant, setMerchant] = useState(edit?.merchant ?? '');
  const [note, setNote] = useState(edit?.note ?? '');
  const [date, setDate] = useState(edit ? toDateInput(new Date(edit.date)) : (presetDate ?? toDateInput()));
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cash'>(edit?.paymentMethod ?? 'card');
  const [isPending, setIsPending] = useState(edit?.isPending ?? (!!presetDate && presetDate > toDateInput()));
  const [repeatMonthly, setRepeatMonthly] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ amount?: string; category?: string; date?: string; form?: string }>({});

  const [categories, setCategories] = useState<Category[]>([]);
  const [catState, setCatState] = useState<'loading' | 'ready' | 'error'>('loading');
  const amountRef = useRef<HTMLInputElement>(null);

  const loadCategories = () => {
    setCatState('loading');
    api
      .get<Category[]>('/finance/categories')
      .then((res) => {
        setCategories(res.data);
        setCatState('ready');
      })
      .catch(() => setCatState('error'));
  };

  useEffect(loadCategories, []);

  const { user } = useAuth();
  const [showAll, setShowAll] = useState(false);
  // Categories that don't fit someone's life stay behind "Show all"; the one in use is always there.
  const { visibleCategories, hidden } = useMemo(() => {
    const all = sortCategories(categories.filter((c) => c.type === type), user?.preferences ?? null);
    const fitting = all.filter((c) => c.id === categoryId || categoryEnabled(c.name, user?.preferences ?? null));
    return showAll ? { visibleCategories: all, hidden: 0 } : { visibleCategories: fitting, hidden: all.length - fitting.length };
  }, [categories, type, categoryId, showAll, user?.preferences]);
  const selectedCategory = categories.find((c) => c.id === categoryId);
  const subcategories = selectedCategory?.subcategories ?? [];
  const symbol = currencySymbol();

  const changeType = (next: TxnType) => {
    if (next === type) return;
    setType(next);
    if (!lockedCategory) {
      setCategoryId('');
      setSubcategoryId('');
    }
  };

  const pickCategory = (id: string) => {
    if (lockedCategory) return;
    setCategoryId(id);
    setSubcategoryId('');
    setErrors((e) => ({ ...e, category: undefined }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const value = parseAmount(amount);
    const next: typeof errors = {};
    if (!amount.trim()) next.amount = 'How much? Type an amount first.';
    else if (Number.isNaN(value) || value <= 0) next.amount = 'Use a positive number, like 12.50.';
    else if (value > MAX_AMOUNT) next.amount = 'That is a lot of money. Double-check the amount.';
    if (!categoryId) next.category = 'Pick a category so we can sort it.';
    if (!date) next.date = 'Pick a date.';
    setErrors(next);
    if (next.amount) {
      amountRef.current?.focus();
      return;
    }
    if (next.category || next.date) return;

    const payload = {
      type,
      amount: Math.round(value * 100) / 100,
      categoryId,
      subcategoryId: subcategoryId || (isEditing ? null : undefined),
      merchant: merchant.trim() || (isEditing ? null : undefined),
      note: note.trim() || (isEditing ? null : undefined),
      date,
      currency: edit?.currency ?? getCurrentCurrency(),
      paymentMethod,
      isPending,
    };

    setSubmitting(true);
    try {
      const res = isEditing
        ? await api.put<Transaction>(`/finance/transactions/${edit!.id}`, payload)
        : await api.post<Transaction>('/finance/transactions', payload);
      let repeatFailed = false;
      if (!isEditing && repeatMonthly) {
        try {
          await api.post(`/recurring/from-transaction/${res.data.id}`, { frequency: 'monthly' });
        } catch {
          repeatFailed = true;
        }
      }
      if (repeatFailed) {
        showToast('Saved, but the repeat didn’t stick. Try “Make it recurring” from the transaction.', 'error');
      } else if (!isEditing && repeatMonthly) {
        showToast('Saved — repeats every month.');
      } else {
        showToast(isEditing ? 'Saved. All up to date.' : isPending ? 'Planned. We’ll keep it on the radar.' : 'Added. Nice and tidy.');
      }
      onSuccess(res.data);
    } catch (err) {
      setErrors({ form: apiErrorMessage(err, 'Couldn’t save that one. Try again.') });
    } finally {
      setSubmitting(false);
    }
  };

  const submitLabel = isEditing ? 'Save changes' : isPending ? 'Add planned' : type === 'income' ? 'Add income' : 'Add expense';

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      {/* Amount first */}
      <div className="flex flex-col items-center gap-1.5">
        <label htmlFor="txn-amount" className="label-caps text-text-3">
          Amount
        </label>
        <div
          onClick={() => amountRef.current?.focus()}
          className={cn(
            'flex w-full cursor-text items-baseline justify-center gap-1 rounded-lg border bg-surface-2 px-4 py-3 transition-colors duration-(--dur-fast) ease-vireo focus-within:border-brand-soft',
            errors.amount ? 'border-negative' : 'border-border',
          )}
        >
          <span className="font-numeric text-3xl text-text-3" aria-hidden="true">
            {symbol}
          </span>
          <input
            id="txn-amount"
            ref={amountRef}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^\d.,]/g, ''));
              if (errors.amount) setErrors((x) => ({ ...x, amount: undefined }));
            }}
            aria-invalid={!!errors.amount || undefined}
            aria-describedby={errors.amount ? 'txn-amount-error' : undefined}
            className="tabular field-sizing-content w-auto min-w-16 max-w-56 rounded-none border-0 bg-transparent p-0 text-center font-numeric text-4xl text-text shadow-none outline-none placeholder:text-text-3 focus:shadow-none"
          />
        </div>
        {errors.amount && (
          <p id="txn-amount-error" role="alert" className="text-caption text-negative">
            {errors.amount}
          </p>
        )}
        {!isEditing && !lockedCategory && (
          <Button type="button" variant="ghost" size="sm" className="h-11" onClick={() => window.dispatchEvent(new Event(SPEAK_EVENT))}>
            <Mic strokeWidth={1.75} /> Say it instead
          </Button>
        )}
      </div>

      {!lockedCategory && (
        <Segmented
          label="Type"
          block
          value={type}
          onChange={changeType}
          options={[
            { value: 'expense', label: 'Expense' },
            { value: 'income', label: 'Income' },
          ]}
        />
      )}

      {/* Category grid */}
      {!lockedCategory && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-caption font-medium text-text-2">Category</legend>
          {catState === 'loading' ? (
            <div className="grid grid-cols-4 gap-2" aria-busy="true" aria-label="Loading categories">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-19 rounded-md" />
              ))}
            </div>
          ) : catState === 'error' ? (
            <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-2 p-3 text-sm text-text-2">
              <span>Categories didn’t load.</span>
              <Button size="sm" variant="secondary" type="button" onClick={loadCategories}>
                Try again
              </Button>
            </div>
          ) : (
            <div role="radiogroup" aria-label="Category" className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {visibleCategories.map((c) => {
                const active = c.id === categoryId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => pickCategory(c.id)}
                    className={cn(
                      'flex min-h-19 flex-col items-center justify-start gap-1.5 rounded-md border px-1 pt-2 pb-1.5 outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
                      active ? 'border-brand-soft bg-brand-tint' : 'border-transparent hover:bg-surface-2',
                    )}
                  >
                    <span
                      className="grid size-9 place-items-center rounded-full"
                      style={{ backgroundColor: categoryTint(c.color, active ? 28 : 16), color: iconColor(c.color) }}
                    >
                      <CategoryIcon icon={c.icon} size={18} />
                    </span>
                    <span className={cn('line-clamp-2 text-center text-xs leading-tight', active ? 'font-semibold text-text' : 'text-text-2')}>
                      {c.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {hidden > 0 && (
            <Button type="button" variant="ghost" size="sm" className="h-11 self-start" onClick={() => setShowAll(true)}>
              Show {hidden} more
            </Button>
          )}
          {errors.category && (
            <p role="alert" className="text-caption text-negative">
              {errors.category}
            </p>
          )}
        </fieldset>
      )}

      {/* Optional subcategory */}
      {subcategories.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-caption font-medium text-text-2">
            Subcategory <span className="text-text-3">· optional</span>
          </span>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            <Chip selected={!subcategoryId} onClick={() => setSubcategoryId('')}>
              None
            </Chip>
            {subcategories.map((s) => (
              <Chip
                key={s.id}
                selected={subcategoryId === s.id}
                onClick={() => setSubcategoryId(s.id)}
              >
                {s.name}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <Field label="Merchant" htmlFor="txn-merchant">
        <Input
          id="txn-merchant"
          placeholder={type === 'income' ? 'Who paid you?' : 'Where did it go?'}
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
          maxLength={80}
          autoComplete="off"
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2">
        <Field label="Date" htmlFor="txn-date" error={errors.date}>
          <Input id="txn-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-text-2">Paid with</span>
          <Segmented
            label="Paid with"
            block
            value={paymentMethod}
            onChange={setPaymentMethod}
            options={[
              { value: 'card', label: 'Card' },
              { value: 'cash', label: 'Cash' },
            ]}
            className="h-11 [&>label]:h-full"
          />
        </div>
      </div>

      <Field label="Note" htmlFor="txn-note">
        <Input
          id="txn-note"
          placeholder="Optional. Future you will thank you."
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          autoComplete="off"
        />
      </Field>

      <div className="flex flex-col gap-2">
        <SwitchRow
          icon={<CalendarClock strokeWidth={1.75} />}
          label="Planned (future)"
          hint="Doesn’t touch your balance until you mark it done."
          checked={isPending}
          onChange={setIsPending}
        />
        {!isEditing && (
          <SwitchRow
            icon={<Repeat strokeWidth={1.75} />}
            label="Repeat monthly"
            hint={repeatMonthly ? `Vireo adds it again ${date ? `on the ${dayOrdinal(date)} of ` : ''}every month.` : 'Rent, the gym, your pay. Set it once.'}
            checked={repeatMonthly}
            onChange={setRepeatMonthly}
          />
        )}
      </div>

      {errors.form && (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-negative/40 bg-negative/10 p-3 text-sm text-negative">
          <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {errors.form}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" block loading={submitting}>
          {submitLabel}
        </Button>
        {isEditing && onCancelEdit && (
          <Button type="button" variant="ghost" block onClick={onCancelEdit} disabled={submitting}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

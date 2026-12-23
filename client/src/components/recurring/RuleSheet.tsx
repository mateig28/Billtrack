import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CreditCard, Pause, Play, Trash2 } from 'lucide-react';
import api, { apiErrorField, apiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { Category } from '@/types';
import { CategoryIcon, categoryTint } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Chip } from '@/components/ui/chip';
import { useAuth } from '@/context/AuthContext';
import { ruleTemplates } from '@/lib/personalize';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { Money } from '@/components/ui/money';
import { SwitchRow } from '@/components/activity/Switch';
import { iconColor, toDateInput } from '@/components/activity/shared';
import { MoneyInput } from '@/components/budgets/money-input';
import { MAX_AMOUNT, parseAmount } from '@/lib/amount';
import { frequencyLabel, relativeDay, ruleDateInput, type Frequency, type RecurringRule } from './shared';

export type RuleSheetMode = { kind: 'new'; subscription?: boolean } | { kind: 'edit'; rule: RecurringRule } | null;

interface RuleSheetProps {
  mode: RuleSheetMode;
  onClose: () => void;
  /** Called after any change (create, edit, pause/resume, delete). */
  onChanged: () => void;
}

type Errors = Partial<Record<'name' | 'amount' | 'category' | 'nextDate' | 'endDate' | 'interval' | 'form', string>>;

const UNIT: Record<Frequency, [string, string]> = { weekly: ['week', 'weeks'], monthly: ['month', 'months'], yearly: ['year', 'years'] };

/** Create or edit a repeating payment. Edit mode adds Pause/Resume and Delete (with a confirm step). */
export function RuleSheet({ mode, onClose, onChanged }: RuleSheetProps) {
  const editing = mode?.kind === 'edit' ? mode.rule : null;
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (mode) setConfirmDelete(false);
  }, [mode]);

  const title = confirmDelete ? 'Stop this repeating payment?' : editing ? editing.name : 'New repeating payment';
  const description = confirmDelete
    ? 'Vireo stops adding it from now on. The payments already in your history stay right where they are.'
    : editing
      ? frequencyLabel(editing)
      : 'Set it once. Vireo adds it on the day, every time.';

  return (
    <Sheet open={!!mode} onOpenChange={(o) => !o && onClose()} title={title} description={description}>
      {mode && confirmDelete && editing ? (
        <DeleteConfirm rule={editing} onCancel={() => setConfirmDelete(false)} onDone={() => { onChanged(); onClose(); }} />
      ) : mode ? (
        <RuleForm
          key={editing?.id ?? 'new'}
          rule={editing}
          presetSubscription={mode.kind === 'new' && !!mode.subscription}
          onSaved={() => {
            onChanged();
            onClose();
          }}
          onChanged={onChanged}
          onDelete={() => setConfirmDelete(true)}
        />
      ) : null}
    </Sheet>
  );
}

function DeleteConfirm({ rule, onCancel, onDone }: { rule: RecurringRule; onCancel: () => void; onDone: () => void }) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/recurring/${rule.id}`);
      showToast('Deleted. Past payments stay in your history.');
      onDone();
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t delete it. Try again.'), 'error');
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-2 px-4 py-3">
        <span className="truncate text-sm text-text-2">{rule.name}</span>
        <Money amount={rule.amount} kind={rule.type === 'income' ? 'income' : 'expense'} className="font-semibold" />
      </div>
      <p className="text-caption text-text-3">Only want a break? Pause it instead — you can resume any time.</p>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1 shrink" onClick={onCancel} disabled={busy}>
          Keep it
        </Button>
        <Button variant="danger" className="flex-1 shrink" onClick={remove} loading={busy}>
          Delete
        </Button>
      </div>
    </div>
  );
}

function RuleForm({
  rule,
  presetSubscription,
  onSaved,
  onChanged,
  onDelete,
}: {
  rule: RecurringRule | null;
  presetSubscription?: boolean;
  onSaved: () => void;
  onChanged: () => void;
  onDelete: () => void;
}) {
  const { showToast } = useToast();
  const isEditing = !!rule;
  const [type, setType] = useState<'income' | 'expense'>(rule?.type ?? 'expense');
  const [name, setName] = useState(rule?.name ?? '');
  const [merchant, setMerchant] = useState(rule?.merchant ?? '');
  const [amount, setAmount] = useState(rule ? String(rule.amount) : '');
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? '');
  const [frequency, setFrequency] = useState<Frequency>(rule?.frequency ?? 'monthly');
  const [interval, setEvery] = useState(String(rule?.interval ?? 1));
  const [nextDate, setNextDate] = useState(rule ? ruleDateInput(rule.nextDate) : toDateInput());
  const [endDate, setEndDate] = useState(ruleDateInput(rule?.endDate));
  const [isSubscription, setIsSubscription] = useState(rule?.isSubscription ?? !!presetSubscription);
  const [active, setActive] = useState(rule?.active ?? true);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [catState, setCatState] = useState<'loading' | 'ready' | 'error'>('loading');
  const nameRef = useRef<HTMLInputElement>(null);
  const { user } = useAuth();
  const templates = useMemo(() => (rule ? [] : ruleTemplates(type, user?.preferences ?? null, !!presetSubscription)), [rule, type, user?.preferences, presetSubscription]);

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

  const visible = useMemo(() => categories.filter((c) => c.type === type), [categories, type]);
  const today = toDateInput();
  const isPast = nextDate && nextDate < today;
  const intervalNum = Math.min(12, Math.max(1, Number(interval) || 1));
  const [unitOne, unitMany] = UNIT[frequency];

  const changeType = (next: 'income' | 'expense') => {
    if (next === type) return;
    setType(next);
    setCategoryId('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = parseAmount(amount);
    const next: Errors = {};
    if (!name.trim()) next.name = 'Give it a name, like “Rent” or “Scholarship”.';
    if (!amount.trim()) next.amount = 'How much each time?';
    else if (!Number.isFinite(value) || value <= 0) next.amount = 'Use a positive number, like 9.99.';
    else if (value > MAX_AMOUNT) next.amount = 'That is a lot. Double-check it.';
    if (!categoryId) next.category = 'Pick a category so it lands in the right place.';
    if (!nextDate) next.nextDate = 'Pick a date.';
    if (endDate && nextDate && endDate < nextDate) next.endDate = 'The end can’t come before the start.';
    if (!Number.isInteger(Number(interval)) || Number(interval) < 1 || Number(interval) > 12) next.interval = 'Between 1 and 12.';
    setErrors(next);
    if (Object.keys(next).length) {
      if (next.name) nameRef.current?.focus();
      return;
    }

    const payload: Record<string, unknown> = {
      type,
      name: name.trim(),
      merchant: merchant.trim() || null,
      amount: Math.round(value * 100) / 100,
      categoryId,
      frequency,
      interval: intervalNum,
      endDate: endDate || null,
      isSubscription,
    };
    // Only send the date when it changed, so editing a name never moves the schedule.
    if (!rule || nextDate !== ruleDateInput(rule.nextDate)) payload.nextDate = nextDate;

    setSaving(true);
    try {
      if (rule) {
        await api.put(`/recurring/${rule.id}`, payload);
        showToast('Saved. The schedule is up to date.');
      } else {
        const res = await api.post<{ backfilled: number }>('/recurring', payload);
        const n = res.data.backfilled;
        showToast(n > 0 ? `Saved — and ${n} past payment${n === 1 ? '' : 's'} added to your history.` : 'Saved. Vireo adds it on the day.');
      }
      onSaved();
    } catch (err) {
      const field = apiErrorField(err);
      const message = apiErrorMessage(err, 'Couldn’t save it. Try again.');
      setErrors(field === 'categoryId' ? { category: message } : { form: message });
    } finally {
      setSaving(false);
    }
  };

  const togglePause = async () => {
    if (!rule) return;
    setToggling(true);
    try {
      await api.put(`/recurring/${rule.id}`, { active: !active });
      setActive(!active);
      showToast(active ? 'Paused. Nothing new gets added until you resume.' : 'Back on. It picks up from the next date.');
      onChanged();
    } catch (err) {
      showToast(apiErrorMessage(err, 'Couldn’t change that. Try again.'), 'error');
    } finally {
      setToggling(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {rule && (
        <div
          className={cn(
            'flex items-center gap-3 rounded-md border px-3 py-2',
            active ? 'border-border bg-surface-2' : 'border-caution/30 bg-caution/8',
          )}
        >
          {active ? (
            <Play className="size-4 shrink-0 text-brand-soft" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Pause className="size-4 shrink-0 text-caution" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1 text-sm text-text-2">
            {active ? (
              <>
                Active · next one <span className="font-medium text-text">{relativeDay(rule.nextDate, true)}</span>
              </>
            ) : (
              'Paused. Vireo isn’t adding this one right now.'
            )}
          </span>
          <Button type="button" size="sm" variant="secondary" onClick={togglePause} loading={toggling} disabled={saving}>
            {active ? 'Pause' : 'Resume'}
          </Button>
        </div>
      )}

      <Segmented
        label="Money in or out"
        block
        value={type}
        onChange={changeType}
        options={[
          { value: 'expense', label: 'Money out' },
          { value: 'income', label: 'Money in' },
        ]}
      />

      {templates.length > 0 && (
        <div role="group" aria-label="Quick picks" className="flex flex-wrap gap-2">
          {templates.map((t) => (
            <Chip
              key={t.name}
              selected={name === t.name}
              onClick={() => {
                setName(t.name);
                setCategoryId(categories.find((c) => c.type === type && c.name === t.category)?.id ?? '');
                setIsSubscription(t.subscription);
                setErrors({});
              }}
            >
              {t.name}
            </Chip>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
        <Field label="Name" htmlFor="rule-name" error={errors.name}>
          <Input
            id="rule-name"
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={type === 'income' ? 'Scholarship' : 'Rent'}
            maxLength={60}
            autoComplete="off"
            aria-invalid={!!errors.name || undefined}
          />
        </Field>
        <Field label="Amount each time" htmlFor="rule-amount" error={errors.amount}>
          <MoneyInput
            id="rule-amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
            aria-invalid={!!errors.amount || undefined}
            className="font-numeric"
          />
        </Field>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-caption font-medium text-text-2">Category</legend>
        {catState === 'loading' ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-busy="true" aria-label="Loading categories">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-12 rounded-md" />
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
          <div role="radiogroup" aria-label="Category" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {visible.map((c) => {
              const selected = c.id === categoryId;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    setCategoryId(c.id);
                    setErrors((x) => ({ ...x, category: undefined }));
                  }}
                  className={cn(
                    'flex min-h-12 items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm font-medium outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
                    selected ? 'border-brand-soft/60 bg-brand-tint text-text' : 'border-border bg-surface-2 text-text-2 hover:border-border-strong hover:text-text',
                  )}
                >
                  <span
                    className="grid size-7 shrink-0 place-items-center rounded-full"
                    style={{ background: categoryTint(c.color, 18), color: iconColor(c.color) }}
                  >
                    <CategoryIcon icon={c.icon} size={15} />
                  </span>
                  <span className="line-clamp-2">{c.name}</span>
                </button>
              );
            })}
          </div>
        )}
        {errors.category && (
          <p role="alert" className="text-caption text-negative">
            {errors.category}
          </p>
        )}
      </fieldset>

      <div className="flex flex-col gap-2">
        <span className="text-caption font-medium text-text-2">How often</span>
        <Segmented
          label="How often"
          block
          value={frequency}
          onChange={setFrequency}
          options={[
            { value: 'weekly', label: 'Weekly' },
            { value: 'monthly', label: 'Monthly' },
            { value: 'yearly', label: 'Yearly' },
          ]}
        />
        <div className="flex items-center gap-2 text-sm text-text-2">
          <label htmlFor="rule-interval">Every</label>
          <Input
            id="rule-interval"
            type="number"
            inputMode="numeric"
            min={1}
            max={12}
            value={interval}
            onChange={(e) => setEvery(e.target.value)}
            aria-invalid={!!errors.interval || undefined}
            className="tabular h-11 w-16 text-center"
          />
          <span>{intervalNum === 1 ? unitOne : unitMany}</span>
          {errors.interval && <span className="text-caption text-negative">{errors.interval}</span>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
        <Field
          label={isEditing ? 'Next payment' : 'Starts on'}
          htmlFor="rule-next"
          error={errors.nextDate}
          hint={isPast ? 'In the past? We’ll add the payments you missed.' : undefined}
        >
          <Input id="rule-next" type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
        </Field>
        <Field label="Ends on · optional" htmlFor="rule-end" error={errors.endDate}>
          <Input id="rule-end" type="date" value={endDate} min={nextDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
      </div>

      <Field label="Merchant · optional" htmlFor="rule-merchant">
        <Input
          id="rule-merchant"
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
          placeholder={type === 'income' ? 'Who pays you?' : 'Who gets paid?'}
          maxLength={80}
          autoComplete="off"
        />
      </Field>

      {type === 'expense' && (
        <SwitchRow
          icon={<CreditCard strokeWidth={1.75} />}
          label="It’s a subscription"
          hint="Shows up in Subscriptions with its yearly cost."
          checked={isSubscription}
          onChange={setIsSubscription}
        />
      )}

      {errors.form && (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-negative/40 bg-negative/10 p-3 text-sm text-negative">
          <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {errors.form}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" block loading={saving}>
          {isEditing ? 'Save changes' : 'Save repeating payment'}
        </Button>
        {isEditing && (
          <Button type="button" variant="ghost" block onClick={onDelete} disabled={saving || toggling} className="text-negative hover:text-negative">
            <Trash2 aria-hidden="true" /> Delete repeating payment
          </Button>
        )}
      </div>
    </form>
  );
}

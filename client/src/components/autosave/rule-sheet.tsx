import { useEffect, useState, type FormEvent } from 'react';
import { MoneyInput } from '@/components/budgets/money-input';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/context/ToastContext';
import { parseAmount } from '@/lib/amount';
import api, { apiErrorMessage } from '@/lib/api';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import { previewText, RULE_META, type Overview, type Preview, type Rule, type RuleConfig, type RuleType } from './shared';

export interface Category {
  id: string;
  name: string;
  type: string;
}

interface RuleSheetProps {
  /** null = closed; rule = null while creating */
  editing: { rule: Rule | null } | null;
  overview: Overview;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}

const TYPES = Object.keys(RULE_META) as RuleType[];
const SELECT =
  'h-11 w-full rounded-md border border-border bg-surface-2 px-3 text-base text-text outline-none focus-visible:border-brand-soft focus-visible:ring-2 focus-visible:ring-ring';

const str = (n: number | null | undefined) => (n == null ? '' : String(n));

export function RuleSheet({ editing, overview, categories, onClose, onSaved }: RuleSheetProps) {
  const { showToast } = useToast();
  const rule = editing?.rule ?? null;
  const [type, setType] = useState<RuleType>('payday_percent');
  const [goalId, setGoalId] = useState('');
  const [percent, setPercent] = useState('10');
  const [amount, setAmount] = useState('');
  const [minIncome, setMinIncome] = useState('');
  const [to, setTo] = useState<'1' | '2' | '5'>('1');
  const [every, setEvery] = useState<'day' | 'week'>('week');
  const [mode, setMode] = useState<'fixed' | 'percent'>('fixed');
  const [value, setValue] = useState('1');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [keep, setKeep] = useState('0');
  const [cap, setCap] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    const c = rule?.config ?? {};
    setType(rule?.type ?? 'payday_percent');
    setGoalId(rule ? (rule.goalName ? (rule.goalId ?? '') : '') : (overview.goals[0]?.id ?? ''));
    setPercent(str(c.percent ?? 10));
    setAmount(str(c.amount ?? 20));
    setMinIncome(str(c.minIncome ?? overview.defaults.minIncome));
    setTo(String(c.to ?? 1) as '1');
    setEvery(c.every ?? 'week');
    setMode(c.mode ?? 'fixed');
    setValue(str(c.value ?? 1));
    setCategoryIds(c.categoryIds ?? categories.filter((x) => x.name === 'Food Delivery').map((x) => x.id));
    setKeep(str(c.keep ?? 0));
    setCap(str(rule?.capMonthly));
    setPreview(null);
    setError('');
    // Only when the sheet opens, so a background refresh never wipes what's being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const config: RuleConfig =
    type === 'payday_percent' ? { percent: parseAmount(percent), minIncome: parseAmount(minIncome) }
    : type === 'payday_fixed' ? { amount: parseAmount(amount), minIncome: parseAmount(minIncome) }
    : type === 'roundup' ? { to: Number(to) as 1 | 2 | 5, every }
    : type === 'guilty_tax' ? { categoryIds, mode, value: parseAmount(value) }
    : { keep: keep.trim() === '' || Number(keep) === 0 ? 0 : parseAmount(keep) };
  const capMonthly = cap.trim() ? parseAmount(cap) : null;

  const valid =
    Object.values(config).every((v) => (typeof v === 'number' ? Number.isFinite(v) : true)) &&
    (capMonthly === null || capMonthly > 0) &&
    (type !== 'guilty_tax' || categoryIds.length > 0);
  const body = JSON.stringify({ type, config, capMonthly });

  // What it would have done, refreshed as the settings change.
  useEffect(() => {
    if (!editing || !valid) {
      setPreview(null);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      api
        .post<Preview>('/autosave/preview', JSON.parse(body))
        .then((res) => live && setPreview(res.data))
        .catch(() => live && setPreview(null));
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [editing, body, valid]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!goalId) return setError('Pick a goal for the money.');
    if (type === 'guilty_tax' && !categoryIds.length) return setError('Pick at least one category.');
    if (!valid) return setError('Check the numbers: they should be above zero.');
    setError('');
    setSaving(true);
    try {
      if (rule) await api.patch(`/autosave/rules/${rule.id}`, { goalId, config, capMonthly });
      else await api.post('/autosave/rules', { type, goalId, config, capMonthly });
      showToast(rule ? 'Rule updated' : 'Rule on. Future you says thanks.');
      window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
      onSaved();
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err, 'Couldn’t save that rule. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const incomeFloor = (
    <Field label="Count incomes of at least" htmlFor="rule-min" hint="Your repeating income always counts.">
      <MoneyInput id="rule-min" value={minIncome} onChange={(e) => setMinIncome(e.target.value)} />
    </Field>
  );

  return (
    <Sheet
      open={!!editing}
      onOpenChange={(open) => !open && onClose()}
      title={rule ? `Edit ${RULE_META[rule.type].title.toLowerCase()}` : 'New auto-save rule'}
      description="It counts from today. Vireo sets money aside on paper only, so your bank account stays where it is."
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {!rule && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Kind of rule">
              {TYPES.map((t) => (
                <Chip key={t} selected={t === type} onClick={() => setType(t)}>
                  {RULE_META[t].title}
                </Chip>
              ))}
            </div>
            <p className="text-caption text-text-3">{RULE_META[type].pitch}</p>
          </div>
        )}

        {type === 'payday_percent' && (
          <>
            <Field label="Percentage to set aside" htmlFor="rule-percent">
              <Input id="rule-percent" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} />
            </Field>
            {incomeFloor}
          </>
        )}
        {type === 'payday_fixed' && (
          <>
            <Field label="Amount each payday" htmlFor="rule-amount">
              <MoneyInput id="rule-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            {incomeFloor}
          </>
        )}
        {type === 'roundup' && (
          <>
            <Field label="Round every expense up to the next">
              <Segmented label="Round up to" block value={to} onChange={setTo} options={(['1', '2', '5'] as const).map((v) => ({ value: v, label: v }))} />
            </Field>
            <Field label="Set the change aside">
              <Segmented label="How often" block value={every} onChange={setEvery} options={[{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }]} />
            </Field>
          </>
        )}
        {type === 'guilty_tax' && (
          <>
            <Field label="Taxed categories">
              <div className="flex flex-wrap gap-2">
                {categories
                  .filter((c) => c.type === 'expense' && c.name !== 'Friends')
                  .map((c) => (
                    <Chip
                      key={c.id}
                      selected={categoryIds.includes(c.id)}
                      onClick={() => setCategoryIds((ids) => (ids.includes(c.id) ? ids.filter((i) => i !== c.id) : [...ids, c.id]))}
                    >
                      {c.name}
                    </Chip>
                  ))}
              </div>
            </Field>
            <Field label="Tax per purchase">
              <Segmented label="Tax type" block value={mode} onChange={setMode} options={[{ value: 'fixed', label: 'Fixed amount' }, { value: 'percent', label: 'Percentage' }]} />
            </Field>
            <Field label={mode === 'fixed' ? 'Amount' : 'Percent of the purchase'} htmlFor="rule-value">
              {mode === 'fixed' ? (
                <MoneyInput id="rule-value" value={value} onChange={(e) => setValue(e.target.value)} />
              ) : (
                <Input id="rule-value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
              )}
            </Field>
          </>
        )}
        {type === 'sweep' && (
          <Field label="Always leave me at least" htmlFor="rule-keep" hint="Upcoming bills and your safety buffer are protected either way.">
            <MoneyInput id="rule-keep" value={keep} onChange={(e) => setKeep(e.target.value)} />
          </Field>
        )}

        <Field label="Into which goal?" htmlFor="rule-goal">
          <select id="rule-goal" className={SELECT} value={goalId} onChange={(e) => setGoalId(e.target.value)}>
            <option value="" disabled>
              Pick a goal
            </option>
            {overview.goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Monthly cap (optional)" htmlFor="rule-cap">
          <MoneyInput id="rule-cap" value={cap} placeholder="No cap" onChange={(e) => setCap(e.target.value)} />
        </Field>

        <p className="min-h-11 rounded-md bg-brand-tint px-3.5 py-2.5 text-sm text-text" aria-live="polite">
          {preview ? previewText(type, preview) : 'Fill it in to see what it would have saved.'}
        </p>
        {error && (
          <p className="text-caption text-negative" role="alert">
            {error}
          </p>
        )}
        <div className="flex gap-2 pt-1">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" loading={saving}>
            {rule ? 'Save changes' : 'Turn it on'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

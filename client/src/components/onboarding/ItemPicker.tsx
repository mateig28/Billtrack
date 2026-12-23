import type { LucideIcon } from 'lucide-react';
import { Chip } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AmountInput } from './AmountInput';
import type { Errors, Frequency, ItemDraft, Items } from './answers';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

interface ItemPickerProps<K extends string> {
  /** Used in field ids and errors: "income" or "costs". */
  prefix: 'income' | 'costs';
  presets: Record<K, { name: string }>;
  icons: Record<K, LucideIcon>;
  /** The likely ones, shown first and marked. */
  suggested: K[];
  rest: K[];
  value: Items<K>;
  onChange: (next: Items<K>) => void;
  errors: Errors;
  currency: string;
  /** Let people choose weekly and two-weekly too. */
  withFrequency?: boolean;
}

/** Tap what applies, then fill in how much and when. */
export function ItemPicker<K extends string>({ prefix, presets, icons, suggested, rest, value, onChange, errors, currency, withFrequency }: ItemPickerProps<K>) {
  const order = [...suggested, ...rest];
  const toggle = (key: K) => {
    const next = { ...value };
    if (next[key]) delete next[key];
    else next[key] = { name: key === 'other' ? '' : presets[key].name, amount: '', frequency: 'monthly', day: 1 };
    onChange(next);
  };
  const patch = (key: K, p: Partial<ItemDraft>) => onChange({ ...value, [key]: { ...value[key]!, ...p } });

  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-label={prefix === 'income' ? 'Where money comes from' : 'Fixed costs'} className="flex flex-wrap gap-2">
        {order.map((key) => {
          const Icon: LucideIcon = icons[key];
          return (
            <Chip key={key} selected={!!value[key]} onClick={() => toggle(key)} icon={<Icon aria-hidden="true" />} className={suggested.includes(key) && !value[key] ? 'h-11 border-brand-soft/40 text-text' : 'h-11'}>
              {key === 'other' ? 'Something else' : presets[key].name}
            </Chip>
          );
        })}
      </div>

      {order
        .filter((key) => value[key])
        .map((key) => {
          const item = value[key]!;
          const id = `${prefix}-${key}`;
          const weekly = item.frequency !== 'monthly';
          return (
            <fieldset key={key} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface-2 p-3.5 animate-in fade-in-0 slide-in-from-top-1 motion-reduce:animate-none">
              <legend className="sr-only">{item.name || presets[key].name}</legend>
              {key === 'other' ? (
                <Field label="What is it?" htmlFor={`${id}-name`}>
                  <Input id={`${id}-name`} value={item.name} maxLength={60} placeholder={prefix === 'income' ? 'e.g. Tutoring' : 'e.g. Insurance'} onChange={(e) => patch(key, { name: e.target.value })} />
                </Field>
              ) : (
                <p className="text-sm font-semibold text-text" aria-hidden="true">
                  {presets[key].name}
                </p>
              )}
              {withFrequency && (
                <Segmented<Frequency>
                  label={`How often: ${item.name || presets[key].name}`}
                  block
                  size="sm"
                  value={item.frequency}
                  onChange={(frequency) => patch(key, { frequency, day: frequency === 'monthly' ? 1 : weekly ? item.day : 5 })}
                  options={[
                    { value: 'weekly', label: 'Weekly' },
                    { value: 'biweekly', label: '2 weeks' },
                    { value: 'monthly', label: 'Monthly' },
                  ]}
                />
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="How much" htmlFor={`${id}-amount`}>
                  <AmountInput id={`${id}-amount`} value={item.amount} onChange={(amount) => patch(key, { amount })} currency={currency} invalid={!!errors[id]} />
                </Field>
                <Field label={prefix === 'income' ? 'Arrives on' : 'Leaves on'} htmlFor={`${id}-day`}>
                  <Select value={String(item.day)} onValueChange={(d) => patch(key, { day: Number(d) })}>
                    <SelectTrigger id={`${id}-day`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper" className="max-h-72">
                      {weekly
                        ? [1, 2, 3, 4, 5, 6, 0].map((d) => (
                            <SelectItem key={d} value={String(d)}>
                              {WEEKDAYS[d]}
                            </SelectItem>
                          ))
                        : Array.from({ length: 31 }, (_, i) => (
                            <SelectItem key={i + 1} value={String(i + 1)}>
                              The {ordinal(i + 1)}
                            </SelectItem>
                          ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              {errors[id] && (
                <p role="alert" className="text-caption text-negative">
                  {errors[id]}
                </p>
              )}
            </fieldset>
          );
        })}
    </div>
  );
}

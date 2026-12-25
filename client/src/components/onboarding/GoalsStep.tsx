import { Chip } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/input';
import { listNames } from '@/lib/personalize-copy';
import { AmountInput } from './AmountInput';
import { todayIso, type StepProps } from './answers';
import { GOALS, MAX_GOALS } from './options';

/** Pick a few goals, then say how much and by when. `existing` are the ones already set up. */
export function GoalsStep({ answers, errors, set, existing }: StepProps & { existing: string[] }) {
  return (
    <div className="flex flex-col gap-5">
      {!!existing.length && <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-text-2">You already have {listNames(existing)}. Add more here, or skip.</p>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Goal ideas">
        {GOALS.map(({ key, name: goalName, icon: Icon, label }) => {
          const selected = answers.goals.some((g) => g.key === key);
          return (
            <Chip
              key={key}
              selected={selected}
              disabled={!selected && answers.goals.length >= MAX_GOALS}
              onClick={() => set({ goals: selected ? answers.goals.filter((g) => g.key !== key) : [...answers.goals, { key, name: goalName, target: '', deadline: '' }] })}
              icon={<Icon aria-hidden="true" />}
              className="h-11 disabled:opacity-45"
            >
              {label}
            </Chip>
          );
        })}
      </div>
      {answers.goals.map((g, i) => {
        const patch = (p: Partial<typeof g>) => set({ goals: answers.goals.map((x, j) => (j === i ? { ...x, ...p } : x)) });
        return (
          <fieldset key={g.key} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface-2 p-3.5">
            <legend className="sr-only">Goal {i + 1}</legend>
            <Field label="Goal" htmlFor={`goal-${g.key}-name`} error={errors[`goal-${i}-name`]}>
              <Input id={`goal-${g.key}-name`} value={g.name} maxLength={60} placeholder="e.g. Concert tickets" onChange={(e) => patch({ name: e.target.value })} />
            </Field>
            <div className="grid gap-3 min-[420px]:grid-cols-2">
              <Field label="How much" htmlFor={`goal-${g.key}-target`} error={errors[`goal-${i}-target`]}>
                <AmountInput id={`goal-${g.key}-target`} value={g.target} onChange={(target) => patch({ target })} currency={answers.currency} invalid={!!errors[`goal-${i}-target`]} />
              </Field>
              <Field label="By when? (optional)" htmlFor={`goal-${g.key}-deadline`} error={errors[`goal-${i}-deadline`]}>
                <Input id={`goal-${g.key}-deadline`} type="date" min={todayIso()} value={g.deadline} onChange={(e) => patch({ deadline: e.target.value })} />
              </Field>
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

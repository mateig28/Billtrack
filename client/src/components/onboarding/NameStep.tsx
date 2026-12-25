import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { ADULTS_ONLY } from '@/lib/age';
import type { StepProps } from './answers';

/** Name and birth year. Under 18, setup stops here and a new account can be deleted on the spot. */
export function NameStep({ answers, errors, set, again, underage, onDelete }: StepProps & { again: boolean; underage: boolean; onDelete: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      <Field label="Your name" htmlFor="onb-name" hint="A nickname works. It’s just for the greetings.">
        <Input id="onb-name" value={answers.displayName} onChange={(e) => set({ displayName: e.target.value })} placeholder="e.g. Sam" maxLength={40} autoComplete="given-name" className="h-14 font-display text-xl" />
      </Field>
      <Field label="Birth year" htmlFor="onb-birth" error={errors.birthYear} hint="Vireo is for adults 18+, so we need it. Never shown to anyone.">
        <Input
          id="onb-birth"
          inputMode="numeric"
          autoComplete="bday-year"
          maxLength={4}
          value={answers.birthYear}
          onChange={(e) => set({ birthYear: e.target.value.replace(/\D/g, '') })}
          placeholder={String(new Date().getFullYear() - 20)}
          className="tabular max-w-40"
          aria-invalid={!!errors.birthYear || underage || undefined}
        />
      </Field>
      {underage && (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-md border border-caution/40 bg-caution/10 px-4 py-3 text-sm text-text">
          <p>
            <strong className="font-semibold">{ADULTS_ONLY}</strong> We can’t set you up with that birth year. Typo? Fix it above. If it’s right, come back when you’re 18.
            {!again && ' We can delete this account now so nothing is kept.'}
          </p>
          {!again && (
            <Button type="button" variant="secondary" size="sm" className="h-11" onClick={onDelete}>
              Delete this account
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

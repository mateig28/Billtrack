import { ADULTS_ONLY, latestAdultBirthYear } from '@/lib/age';
import { useState, type FormEvent } from 'react';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiErrorField, apiErrorMessage } from '@/lib/api';
import { MAX_AMOUNT, parseAmount } from '@/lib/amount';
import { currencySymbol } from '@/lib/format';
import type { ProfilePatch, User } from '@/types';
import { CurrencyPicker } from './CurrencyPicker';

type FormState = {
  displayName: string;
  currency: string;
  birthYear: string;
  monthlyIncome: string;
  payday: string;
  hourlyRate: string;
};

type Errors = Partial<Record<keyof FormState, string>>;

const toStr = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

function fromUser(u: User): FormState {
  return {
    displayName: u.displayName ?? '',
    currency: u.currency,
    birthYear: toStr(u.birthYear),
    monthlyIncome: toStr(u.monthlyIncome),
    payday: toStr(u.payday),
    hourlyRate: toStr(u.hourlyRate),
  };
}

const num = (s: string) => Number(s);

/** Mirrors the server's profileSchema so most mistakes are caught before saving. */
function validate(f: FormState): Errors {
  const e: Errors = {};
  if (f.displayName.trim().length > 40) e.displayName = 'Keep your name under 40 characters';
  {
    const y = num(f.birthYear);
    if (!f.birthYear.trim()) e.birthYear = 'Add your birth year';
    else if (!Number.isInteger(y) || y < 1900) e.birthYear = 'Check that birth year';
    else if (y > latestAdultBirthYear()) e.birthYear = ADULTS_ONLY;
  }
  if (f.monthlyIncome.trim()) {
    const v = parseAmount(f.monthlyIncome);
    if (!Number.isFinite(v) || v < 0) e.monthlyIncome = 'Use a positive amount';
    else if (v > MAX_AMOUNT) e.monthlyIncome = 'That amount is too large';
  }
  if (f.payday.trim()) {
    const v = num(f.payday);
    if (!Number.isInteger(v) || v < 1 || v > 31) e.payday = 'Payday is a day of the month (1–31)';
  }
  if (f.hourlyRate.trim()) {
    const v = parseAmount(f.hourlyRate);
    if (!Number.isFinite(v) || v < 0) e.hourlyRate = 'Use a positive amount';
    else if (v > MAX_AMOUNT) e.hourlyRate = 'That amount is too large';
  }
  return e;
}

function toPatch(f: FormState): ProfilePatch {
  const opt = (s: string, read = num) => (s.trim() ? read(s) : null);
  return {
    displayName: f.displayName.trim() || null,
    currency: f.currency,
    birthYear: opt(f.birthYear),
    monthlyIncome: opt(f.monthlyIncome, parseAmount),
    payday: opt(f.payday),
    hourlyRate: opt(f.hourlyRate, parseAmount),
  };
}

export function ProfileCard({ user }: { user: User }) {
  const { updateProfile } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState<FormState>(() => fromUser(user));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const initial = fromUser(user);
  const dirty = (Object.keys(form) as (keyof FormState)[]).some((k) => form[k] !== initial[k]);
  const sym = currencySymbol(form.currency);

  const set = (key: keyof FormState) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const updated = await updateProfile(toPatch(form));
      setForm(fromUser(updated));
      showToast('Profile saved');
    } catch (err) {
      const field = apiErrorField(err) as keyof FormState | undefined;
      const msg = apiErrorMessage(err, "Couldn't save your profile. Try again.");
      if (field && field in form) setErrors({ [field]: msg });
      else showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardTitle>Profile</CardTitle>
        <CardDescription>Vireo uses this to talk to you and to plan around your payday.</CardDescription>
      </div>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Display name" htmlFor="pf-name" error={errors.displayName} hint="What we call you.">
            <Input
              id="pf-name"
              value={form.displayName}
              onChange={(e) => set('displayName')(e.target.value)}
              placeholder={user.username}
              maxLength={60}
              autoComplete="nickname"
              aria-invalid={!!errors.displayName}
            />
          </Field>
          <Field label="Currency" htmlFor="pf-currency" hint="Changes how amounts are shown, not the amounts.">
            <CurrencyPicker id="pf-currency" value={form.currency} onChange={set('currency')} />
          </Field>
          <Field label="Birth year" htmlFor="pf-birth" error={errors.birthYear}>
            <Input
              id="pf-birth"
              inputMode="numeric"
              value={form.birthYear}
              onChange={(e) => set('birthYear')(e.target.value)}
              placeholder="e.g. 2007"
              aria-invalid={!!errors.birthYear}
            />
          </Field>
          <Field label={`Typical monthly money in (${sym})`} htmlFor="pf-income" error={errors.monthlyIncome} hint="Wages, family support, whatever lands each month.">
            <Input
              id="pf-income"
              inputMode="decimal"
              className="tabular"
              value={form.monthlyIncome}
              onChange={(e) => set('monthlyIncome')(e.target.value)}
              placeholder="0"
              aria-invalid={!!errors.monthlyIncome}
            />
          </Field>
          <Field label="Payday (day of month)" htmlFor="pf-payday" error={errors.payday}>
            <Input
              id="pf-payday"
              inputMode="numeric"
              className="tabular"
              value={form.payday}
              onChange={(e) => set('payday')(e.target.value)}
              placeholder="1–31"
              aria-invalid={!!errors.payday}
            />
          </Field>
          <Field label={`Hourly rate (${sym})`} htmlFor="pf-rate" error={errors.hourlyRate} hint="Lets Vireo say what a purchase costs in hours of work.">
            <Input
              id="pf-rate"
              inputMode="decimal"
              className="tabular"
              value={form.hourlyRate}
              onChange={(e) => set('hourlyRate')(e.target.value)}
              placeholder="0"
              aria-invalid={!!errors.hourlyRate}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {dirty && (
            <Button type="button" variant="ghost" onClick={() => { setForm(initial); setErrors({}); }}>
              Discard
            </Button>
          )}
          <Button type="submit" loading={saving} disabled={!dirty}>
            Save profile
          </Button>
        </div>
      </form>
    </Card>
  );
}

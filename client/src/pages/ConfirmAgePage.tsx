import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import api, { apiErrorMessage } from '@/lib/api';
import { ADULTS_ONLY, isAdultYear, isUnderageYear, needsAgeCheck } from '@/lib/age';
import { AuthShell } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import type { User } from '@/types';

type Errors = Partial<Record<'birthYear' | 'adult' | 'form', string>>;

/** Asked once of accounts that haven't confirmed they're adults. */
export default function ConfirmAgePage() {
  const { user, setUserData, logout, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [birthYear, setBirthYear] = useState(user?.birthYear ? String(user.birthYear) : '');
  const [adult, setAdult] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!user) return null;
  if (!needsAgeCheck(user) && !saving) return <Navigate to="/" replace />;
  const underage = isUnderageYear(birthYear);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (underage) return;
    const found: Errors = {};
    if (!birthYear.trim()) found.birthYear = 'Add your birth year to carry on.';
    else if (!isAdultYear(birthYear)) found.birthYear = 'That year looks off. Try four digits, like 2004.';
    if (!adult) found.adult = 'Tick the box to confirm you’re 18 or older.';
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(found.birthYear ? 'age-year' : 'age-adult')?.focus();
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post<User>('/auth/confirm-age', { adult, birthYear: Number(birthYear) });
      setUserData(data);
      navigate(data.onboardingCompleted ? '/' : '/onboarding', { replace: true });
    } catch (err) {
      setErrors({ form: apiErrorMessage(err, 'We couldn’t save that. Try again in a moment.') });
      setSaving(false);
    }
  };

  return (
    <AuthShell
      title="One quick check"
      subtitle={`${ADULTS_ONLY} We ask once.`}
      backLink={false}
      footer={
        <Button type="button" variant="ghost" size="sm" className="h-11" onClick={() => logout('/login')}>
          Log out
        </Button>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field label="Birth year" htmlFor="age-year" error={errors.birthYear} hint="Never shown to anyone.">
          <Input
            id="age-year"
            inputMode="numeric"
            autoComplete="bday-year"
            maxLength={4}
            placeholder="e.g. 2004"
            value={birthYear}
            onChange={(e) => {
              setBirthYear(e.target.value.replace(/\D/g, ''));
              setErrors({});
              setConfirmDelete(false);
            }}
            className="tabular"
            aria-invalid={Boolean(errors.birthYear) || underage || undefined}
          />
        </Field>
        <div>
          <label htmlFor="age-adult" className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-text">
            <input
              id="age-adult"
              type="checkbox"
              checked={adult}
              onChange={(e) => {
                setAdult(e.target.checked);
                setErrors({});
              }}
              className="size-5 shrink-0 accent-brand"
              aria-invalid={Boolean(errors.adult) || undefined}
              aria-describedby={errors.adult ? 'age-adult-error' : undefined}
            />
            I’m 18 or older
          </label>
          {errors.adult && (
            <p id="age-adult-error" role="alert" className="text-caption text-negative">
              {errors.adult}
            </p>
          )}
        </div>

        {underage && (
          <div role="alert" className="flex flex-col items-start gap-3 rounded-md border border-caution/40 bg-caution/10 px-4 py-3 text-sm text-text">
            <p>
              <strong className="font-semibold">{ADULTS_ONLY}</strong> We can’t let you in with that birth year. Typo? Fix it above. If it’s right, you
              can delete your account and everything in it.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-11"
              onClick={() => {
                // There may be real data in here, so it takes a second tap.
                if (!confirmDelete) setConfirmDelete(true);
                else void deleteAccount().catch(() => setErrors({ form: 'We couldn’t delete the account. Try again in a moment.' }));
              }}
            >
              {confirmDelete ? 'Yes, delete everything for good' : 'Delete my account'}
            </Button>
          </div>
        )}

        {errors.form && (
          <p role="alert" className="rounded-md border border-negative/30 bg-negative/10 px-3.5 py-2.5 text-caption text-negative">
            {errors.form}
          </p>
        )}

        <Button type="submit" size="lg" block loading={saving} disabled={underage}>
          Continue
        </Button>
      </form>
    </AuthShell>
  );
}

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { apiErrorField, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { AuthShell, OrDivider } from '@/components/auth/AuthShell';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { DemoButton } from '@/components/auth/DemoButton';
import { pendingInvite } from '@/components/friends/invite';

type Errors = Partial<Record<'username' | 'password' | 'confirm' | 'adult' | 'form', string>>;

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

function validate(username: string, password: string, confirm: string, adult: boolean): Errors {
  const errors: Errors = {};
  if (!username) errors.username = 'Pick a username.';
  else if (!USERNAME_RE.test(username)) errors.username = 'Usernames are 3–20 characters: lowercase letters, numbers and _.';
  if (!password) errors.password = 'Pick a password.';
  else if (password.length < 8) errors.password = 'Passwords need at least 8 characters.';
  if (password && confirm !== password) errors.confirm = "Those passwords don't match.";
  if (!adult) errors.adult = 'Tick the box to confirm you’re 18 or older. Vireo is for adults.';
  return errors;
}

export default function SignupPage() {
  const { signup } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [adult, setAdult] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [isLoading, setIsLoading] = useState(false);

  const invite = pendingInvite();
  const clear = (key: keyof Errors) => setErrors((e) => (e[key] || e.form ? { ...e, [key]: undefined, form: undefined } : e));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validate(username, password, confirm, adult);
    setErrors(found);
    if (Object.keys(found).length) {
      const first = (['username', 'password', 'confirm', 'adult'] as const).find((k) => found[k]);
      if (first) document.getElementById(`signup-${first}`)?.focus();
      return;
    }
    setIsLoading(true);
    try {
      await signup(username, password, adult);
    } catch (err) {
      const message = apiErrorMessage(err, "Couldn't create your account. Give it another go.");
      const field = apiErrorField(err);
      setErrors(field === 'username' || field === 'password' ? { [field]: message } : { form: message });
      if (field === 'username' || field === 'password') document.getElementById(`signup-${field}`)?.focus();
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title="Make it yours"
      subtitle={invite ? `${invite.name} invited you. Make an account and we’ll send them your friend request.` : 'Thirty seconds now. A lot less typing later.'}
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-brand-soft underline-offset-4 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <Field label="Username" htmlFor="signup-username" hint="3–20 characters, lowercase letters, numbers and _" error={errors.username}>
          <Input
            id="signup-username"
            name="username"
            placeholder="e.g. alex_saves"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value.toLowerCase().replace(/\s/g, ''));
              clear('username');
            }}
            maxLength={20}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={Boolean(errors.username) || undefined}
          />
        </Field>
        <Field label="Password" htmlFor="signup-password" hint="At least 8 characters" error={errors.password}>
          <PasswordInput
            id="signup-password"
            name="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              clear('password');
            }}
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password) || undefined}
          />
        </Field>
        <Field label="Confirm password" htmlFor="signup-confirm" error={errors.confirm}>
          <PasswordInput
            id="signup-confirm"
            name="confirm"
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              clear('confirm');
            }}
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirm) || undefined}
          />
        </Field>

        <div>
          <label htmlFor="signup-adult" className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-text">
            <input
              id="signup-adult"
              name="adult"
              type="checkbox"
              checked={adult}
              onChange={(e) => {
                setAdult(e.target.checked);
                clear('adult');
              }}
              className="size-5 shrink-0 accent-brand"
              aria-invalid={Boolean(errors.adult) || undefined}
              aria-describedby={errors.adult ? 'signup-adult-error' : undefined}
            />
            I’m 18 or older
          </label>
          {errors.adult && (
            <p id="signup-adult-error" role="alert" className="text-caption text-negative">
              {errors.adult}
            </p>
          )}
        </div>

        {errors.form && (
          <p role="alert" className="rounded-md border border-negative/30 bg-negative/10 px-3.5 py-2.5 text-caption text-negative">
            {errors.form}
          </p>
        )}

        <Button type="submit" size="lg" block loading={isLoading} className="mt-1">
          Create account
        </Button>
      </form>

      <OrDivider />
      <DemoButton variant="secondary" block label="Just looking? Try the demo" />
    </AuthShell>
  );
}

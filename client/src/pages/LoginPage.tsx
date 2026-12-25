import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { AuthShell, OrDivider } from '@/components/auth/AuthShell';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { DemoButton } from '@/components/auth/DemoButton';
import { sendPendingInvite } from '@/components/friends/invite';
import { useToast } from '@/context/ToastContext';

export function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { showToast } = useToast();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Fill in your username and password.');
      return;
    }
    setIsLoading(true);
    try {
      await login(username.trim(), password);
      // Came here from an invite link: send that request now.
      void sendPendingInvite().then((sent) => sent && showToast(sent.message, sent.ok ? 'success' : 'error'));
    } catch (err) {
      setError(apiErrorMessage(err, "Couldn't sign you in. Give it another go."));
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Your money missed you. Probably."
      footer={
        <>
          New here?{' '}
          <Link to="/signup" className="font-medium text-brand-soft underline-offset-4 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <Field label="Username" htmlFor="username">
          <Input
            id="username"
            name="username"
            placeholder="e.g. alex"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={Boolean(error) || undefined}
          />
        </Field>
        <Field label="Password" htmlFor="password">
          <PasswordInput
            id="password"
            name="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? 'login-error' : undefined}
          />
        </Field>

        {error && (
          <p id="login-error" role="alert" className="rounded-md border border-negative/30 bg-negative/10 px-3.5 py-2.5 text-caption text-negative">
            {error}
          </p>
        )}

        <Button type="submit" size="lg" block loading={isLoading} className="mt-1">
          Log in
        </Button>
      </form>

      <OrDivider />
      <DemoButton variant="secondary" block />
    </AuthShell>
  );
}

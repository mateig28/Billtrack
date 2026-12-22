import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '@/components/ui/logo';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { ADULTS_ONLY } from '@/lib/age';

/** Soft brand glow behind public pages. Token colors only. */
export function BrandGlow() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-48 left-1/2 size-144 -translate-x-1/2 rounded-full bg-brand-soft/12 blur-3xl dark:bg-brand/25" />
      <div className="absolute -right-40 top-1/3 size-96 rounded-full bg-brand-soft/8 blur-3xl dark:bg-brand-soft/10" />
    </div>
  );
}

/** Public top bar: logo home link + theme toggle (+ optional right-side slot). */
export function PublicTopBar({ children, logo = 'lockup' }: { children?: ReactNode; logo?: 'lockup' | 'mark' }) {
  return (
    <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
      <Link to="/welcome" className="inline-flex min-h-11 items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Vireo home">
        <Logo variant={logo} className={logo === 'mark' ? 'h-9' : 'h-8'} title="Vireo" />
      </Link>
      <div className="flex items-center gap-1">
        {children}
        <ThemeToggle />
      </div>
    </header>
  );
}

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Off for screens a signed-in person can't leave yet. */
  backLink?: boolean;
}

/** Shared layout for /login and /signup: branded card centered on a quiet glow. */
export function AuthShell({ title, subtitle, children, footer, backLink = true }: AuthShellProps) {
  return (
    <div className="relative flex min-h-dvh shrink-0 flex-col bg-bg text-text">
      <BrandGlow />
      <PublicTopBar />
      <main className="relative z-10 flex flex-1 items-start justify-center px-5 pb-10 pt-4 sm:items-center sm:px-8">
        <div className="w-full max-w-md">
          <div className="rounded-xl border border-border bg-surface/90 p-6 backdrop-blur-sm sm:p-8">
            <div className="mb-6 flex flex-col items-center text-center">
              <Logo variant="mark" className="mb-4 h-12" title="Vireo" />
              <h1 className="font-display-tight text-2xl text-text sm:text-3xl">{title}</h1>
              <p className="mt-2 text-sm text-text-2">{subtitle}</p>
            </div>
            {children}
          </div>
          {footer && <div className="mt-6 text-center text-sm text-text-2">{footer}</div>}
          {backLink && <div className="mt-4 flex justify-center">
            <Link
              to="/welcome"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-caption text-text-3 outline-none transition-colors hover:text-text focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Back to the start
            </Link>
          </div>}
          <p className="text-center text-caption text-text-3">{ADULTS_ONLY}</p>
        </div>
      </main>
    </div>
  );
}

/** "or" hairline divider between the form and the demo button. */
export function OrDivider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wider text-text-3" role="separator">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

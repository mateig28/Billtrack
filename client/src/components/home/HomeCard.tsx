import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, RotateCw } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HomeCardProps {
  title: string;
  /** Optional "See all"-style link in the header. */
  link?: { to: string; label: string };
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Card frame shared by every Home section: title row + optional link, hairline border. */
export function HomeCard({ title, link, action, children, className }: HomeCardProps) {
  return (
    <section className={cn('@container flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5', className)}>
      <header className="flex min-h-10 items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-text">{title}</h2>
        {link && (
          <Link
            to={link.to}
            className="-mr-2 inline-flex min-h-11 items-center gap-0.5 rounded-sm px-2 text-caption font-medium text-brand-soft outline-none transition-colors hover:text-text focus-visible:ring-2 focus-visible:ring-ring"
          >
            {link.label}
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        )}
        {action}
      </header>
      {children}
    </section>
  );
}

/** Friendly inline error with a retry button, used inside a card. */
export function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-md bg-surface-2 p-4">
      <p className="text-sm text-text-2">
        <span className="font-medium text-text">Couldn't load this bit.</span> {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-border-strong px-3 text-caption font-medium text-text outline-none transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <RotateCw className="size-3.5" aria-hidden="true" /> Try again
      </button>
    </div>
  );
}

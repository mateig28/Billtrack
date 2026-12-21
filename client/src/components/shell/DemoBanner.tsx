import { Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

/** Slim banner shown on every page while exploring the demo as Alex. */
export function DemoBanner() {
  const { isDemo, firstName, logout } = useAuth();
  if (!isDemo) return null;
  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-brand/30 bg-brand-soft/10 px-3 py-2 text-caption text-text-2"
    >
      <Sparkles className="size-4 shrink-0 text-brand-soft" aria-hidden="true" />
      <span>
        You’re exploring a demo as <strong className="font-semibold text-text">{firstName || 'Alex'}</strong>
        <span aria-hidden="true"> · </span>
        Changes reset in 24h
      </span>
      <button
        type="button"
        onClick={() => logout('/signup')}
        className="ml-auto font-semibold text-brand-soft underline-offset-4 hover:underline"
      >
        Create your own account
      </button>
    </div>
  );
}

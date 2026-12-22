import { Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

/** Slim banner shown on every page while exploring the demo as Alex. */
export function DemoBanner() {
  const { isDemo, firstName, logout } = useAuth();
  if (!isDemo) return null;
  const name = firstName || 'Alex';
  return (
    <div
      role="status"
      data-demo-banner
      className="mb-5 flex items-center gap-2 rounded-md border border-brand/30 bg-brand-soft/10 px-3 py-2 text-caption text-text-2"
    >
      <Sparkles className="size-4 shrink-0 text-brand-soft" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">
        <span className="sm:hidden">
          Demo as <strong className="font-semibold text-text">{name}</strong> · resets in 24h
        </span>
        <span className="hidden sm:inline">
          You’re exploring a demo as <strong className="font-semibold text-text">{name}</strong> · Changes reset in 24h
        </span>
      </span>
      <button
        type="button"
        onClick={() => logout('/signup')}
        className="relative shrink-0 py-1 font-semibold text-brand-soft underline-offset-4 after:absolute after:-inset-2 after:content-[''] hover:underline"
      >
        <span className="sm:hidden">Sign up</span>
        <span className="hidden sm:inline">Create your own account</span>
      </button>
    </div>
  );
}

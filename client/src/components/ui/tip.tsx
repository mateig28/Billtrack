import type { ReactNode } from 'react';
import { Lightbulb, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useDismissed } from '@/lib/dismissed';
import { Button } from './button';

/** One line of help on a screen's first visit. Closing it is forever; the demo doesn't need it. */
export function Tip({ id, children }: { id: string; children: ReactNode }) {
  const { user } = useAuth();
  const { dismissed, dismiss } = useDismissed(`tip_${id}`);
  if (dismissed || !user || user.isDemo) return null;
  return (
    <aside aria-label="Tip" className="flex items-center gap-3 rounded-lg bg-brand-tint py-1.5 pr-1.5 pl-4 text-sm text-text">
      <Lightbulb className="size-4.5 shrink-0 text-brand-soft" strokeWidth={1.75} aria-hidden="true" />
      <p className="flex-1 py-1.5">{children}</p>
      <Button variant="ghost" size="icon" aria-label="Got it, hide this tip" onClick={dismiss}>
        <X />
      </Button>
    </aside>
  );
}

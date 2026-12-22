import { Camera, FileUp, Repeat, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ActivityTransaction } from './shared';

const BADGES: Record<string, { icon: LucideIcon; label: string }> = {
  recurring: { icon: Repeat, label: 'Repeats' },
  csv: { icon: FileUp, label: 'Imported' },
  snap: { icon: Camera, label: 'Snapped' },
};

/** Which subtle badge a transaction gets: recurring → "Repeats", csv → "Imported", snap → "Snapped". */
export function badgeFor(t: Pick<ActivityTransaction, 'source' | 'recurringRuleId'>) {
  if (t.source && BADGES[t.source]) return BADGES[t.source];
  if (t.recurringRuleId) return BADGES.recurring;
  return null;
}

/** Small, quiet origin badge for rows and the detail sheet. Renders nothing for hand-added transactions. */
export function SourceBadge({ transaction, className }: { transaction: Pick<ActivityTransaction, 'source' | 'recurringRuleId'>; className?: string }) {
  const badge = badgeFor(transaction);
  if (!badge) return null;
  const Icon = badge.icon;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-pill border border-border px-1.5 py-px text-xs leading-4 font-medium text-text-3',
        className,
      )}
    >
      <Icon className="size-3" strokeWidth={2} aria-hidden="true" />
      {badge.label}
    </span>
  );
}

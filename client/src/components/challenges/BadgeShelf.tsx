import { Lock } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Icon } from './shared';
import type { Badge } from './types';

/** Every badge: the earned ones lit, the rest saying how to get them. */
export function BadgeShelf({ badges }: { badges: Badge[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {badges.map((b) => (
        <li key={b.key} className={cn('flex flex-col items-center gap-2 rounded-md border p-3 text-center', b.unlockedAt ? 'border-border bg-surface' : 'border-dashed border-border-strong')}>
          <span className={cn('grid size-12 place-items-center rounded-full', b.unlockedAt ? 'bg-brand-tint text-brand-soft' : 'bg-surface-3 text-text-3')}>
            {b.unlockedAt ? <Icon name={b.icon} /> : <Lock className="size-4.5" aria-hidden="true" />}
          </span>
          <span className={cn('text-caption font-semibold', b.unlockedAt ? 'text-text' : 'text-text-3')}>{b.name}</span>
          <span className="text-xs text-text-3">{b.unlockedAt ? formatDate(b.unlockedAt) : b.description}</span>
        </li>
      ))}
    </ul>
  );
}

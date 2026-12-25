import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Icon } from './shared';
import type { Badge } from './types';

const SEEN = 'vireo_seen_badges';
const RECENT_MS = 10 * 60_000;

function readSeen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** A short celebration for badges unlocked in the last few minutes, once each. */
export function BadgeUnlock({ badges }: { badges: Badge[] }) {
  const [queue, setQueue] = useState<Badge[]>([]);

  useEffect(() => {
    const seen = readSeen();
    // Keyed by unlock time, so another account on this device still gets its own moment.
    const fresh = badges.filter((b) => b.unlockedAt && Date.now() - Date.parse(b.unlockedAt) < RECENT_MS && !seen.includes(`${b.key}:${b.unlockedAt}`));
    if (!fresh.length) return;
    localStorage.setItem(SEEN, JSON.stringify([...seen, ...fresh.map((b) => `${b.key}:${b.unlockedAt}`)].slice(-50)));
    setQueue(fresh);
  }, [badges]);

  const badge = queue[0];
  if (!badge) return null;
  const next = () => setQueue((q) => q.slice(1));

  return (
    <Sheet open onOpenChange={(open) => !open && next()} title="Badge unlocked" hideTitle>
      <div key={badge.key} className="flex flex-col items-center gap-4 py-4 text-center" role="status">
        <span className="grid size-28 place-items-center rounded-full border border-brand-soft/40 bg-brand-tint text-brand-soft motion-safe:animate-in motion-safe:zoom-in-50 motion-safe:spin-in-12 motion-safe:duration-700">
          <Icon name={badge.icon} className="size-12" />
        </span>
        <div className="flex flex-col gap-1">
          <p className="label-caps">Badge unlocked</p>
          <p className="font-display-tight text-2xl text-text">{badge.name}</p>
          <p className="text-sm text-text-2">{badge.description}</p>
        </div>
        <Button block onClick={next}>
          Nice
        </Button>
      </div>
    </Sheet>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import api from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BadgeUnlock } from './BadgeUnlock';
import { Icon, StreakStrip } from './shared';
import type { Badge, Streak } from './types';

export function BadgeShelf() {
  const [data, setData] = useState<{ badges: Badge[]; streak: Streak } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api
      .get<{ badges: Badge[]; streak: Streak }>('/challenges/badges')
      .then((res) => setData(res.data))
      .catch(() => setFailed(true));
  }, []);

  const earned = data?.badges.filter((b) => b.unlockedAt).length ?? 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-1">
          <CardTitle>Badges</CardTitle>
          <p className="text-sm text-text-2">{data ? `${earned} of ${data.badges.length} on the shelf.` : 'Proof you showed up.'}</p>
        </div>
        <Link to="/goals?tab=challenges" className="inline-flex min-h-11 items-center text-caption font-medium text-brand-soft hover:text-text">
          Challenges
        </Link>
      </CardHeader>
      {failed ? (
        <p className="text-sm text-text-3">Couldn’t load your badges. Refresh to try again.</p>
      ) : !data ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <StreakStrip streak={data.streak} />
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {data.badges.map((b) => (
              <li key={b.key} className={cn('flex flex-col items-center gap-2 rounded-md border p-3 text-center', b.unlockedAt ? 'border-border bg-surface-2' : 'border-dashed border-border-strong')}>
                <span className={cn('grid size-12 place-items-center rounded-full', b.unlockedAt ? 'bg-brand-tint text-brand-soft' : 'bg-surface-3 text-text-3')}>
                  {b.unlockedAt ? <Icon name={b.icon} /> : <Lock className="size-4.5" aria-hidden="true" />}
                </span>
                <span className={cn('text-caption font-semibold', b.unlockedAt ? 'text-text' : 'text-text-3')}>{b.name}</span>
                <span className="text-xs text-text-3">{b.unlockedAt ? formatDate(b.unlockedAt) : b.description}</span>
              </li>
            ))}
          </ul>
          <BadgeUnlock badges={data.badges} />
        </>
      )}
    </Card>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HomeCard } from '@/components/home/HomeCard';
import { ProgressRing } from '@/components/ui/progress-ring';
import api from '@/lib/api';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import { Icon, ringTone, timeLeft, todayText } from './shared';
import type { ChallengeView } from './types';

/** Home's glance at the challenge that needs attention. Nothing running, nothing shown. */
export function ActiveChallengeCard() {
  const [data, setData] = useState<{ challenge: ChallengeView | null; more: number } | null>(null);

  const load = useCallback(() => {
    api
      .get<{ challenge: ChallengeView | null; more: number }>('/challenges/summary')
      .then((res) => setData(res.data))
      // A glance card: if it can't load, Home carries on without it.
      .catch(() => setData(null));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(DATA_CHANGED_EVENT, load);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, load);
  }, [load]);

  const c = data?.challenge;
  if (!c) return null;
  const invited = c.status === 'invited';
  const others = c.participants.filter((p) => !p.isMe && p.status !== 'invited');

  return (
    <HomeCard title={invited ? 'Challenge invite' : 'Challenge'} link={{ to: '/goals?tab=challenges', label: data.more ? `${data.more + 1} on` : 'All' }}>
      <Link
        to={`/goals?tab=challenges&challenge=${c.id}`}
        className="-mx-2 flex items-center gap-3.5 rounded-md p-2 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ProgressRing value={c.progress} size={56} thickness={5} tone={ringTone(c)} label={`${c.title}: ${c.progress}%`}>
          <Icon name={c.icon} className="text-text-2" />
        </ProgressRing>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-medium text-text">{c.title}</span>
          <span className="text-caption text-text-3">{invited ? `${c.invitedBy} wants you in` : timeLeft(c)}</span>
          <span className="truncate text-caption text-text-2">
            {invited ? 'Tap to answer' : others.length ? `You ${c.progress}% · ${others[0].name.split(' ')[0]} ${others[0].progress}%` : todayText(c)}
          </span>
        </span>
      </Link>
    </HomeCard>
  );
}

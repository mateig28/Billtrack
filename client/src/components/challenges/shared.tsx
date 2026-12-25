import {
  Bike, CalendarCheck, CalendarOff, Coffee, Flame, HandCoins, Medal, NotebookPen, PiggyBank, Repeat, ShieldCheck, SlidersHorizontal, Split, Target, Trophy, Users, Utensils,
  type LucideIcon,
} from 'lucide-react';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ChallengeView, Streak } from './types';

const ICONS: Record<string, LucideIcon> = {
  Bike, CalendarCheck, CalendarOff, Coffee, Flame, HandCoins, Medal, NotebookPen, PiggyBank, Repeat, ShieldCheck, SlidersHorizontal, Split, Target, Trophy, Users, Utensils,
};

export function Icon({ name, className }: { name: string; className?: string }) {
  const Glyph = ICONS[name] ?? Trophy;
  return <Glyph className={cn('size-5', className)} strokeWidth={1.75} aria-hidden="true" />;
}

export const ringTone = (c: ChallengeView) => (c.status === 'won' ? 'positive' : c.status === 'lost' ? 'negative' : 'brand');

/** The day it was decided: the last day, or earlier if it was won or lost before then. */
export function endedOn(c: ChallengeView): string {
  const finished = c.finishedAt?.slice(0, 10);
  return finished && finished < c.endDate ? finished : c.endDate;
}

export function timeLeft(c: ChallengeView): string {
  if (c.status === 'won' || c.status === 'lost') return `Ended ${formatDate(endedOn(c), { day: 'numeric', month: 'short' })}`;
  if (c.startsIn > 0) return c.startsIn === 1 ? 'Starts tomorrow' : `Starts in ${c.startsIn} days`;
  return c.daysLeft <= 1 ? 'Last day' : `${c.daysLeft} days left`;
}

export function todayText(c: ChallengeView): string {
  if (c.status === 'won') return 'Done and dusted.';
  if (c.status === 'lost') return 'Not this time.';
  if (c.today === 'upcoming') return 'Warming up. Nothing counts yet.';
  if (c.today === 'todo') return c.key === 'log_week' ? 'Today: nothing logged yet.' : 'Still to go.';
  if (c.today === 'broken') return 'Today broke the rule.';
  return 'Today: on track.';
}

/** "€12 of €40", "1 of 2" */
export function measureText(c: ChallengeView): string | null {
  const m = c.measure;
  if (!m) return null;
  if (m.unit === 'money') return m.target === 0 ? `${formatMoney(m.value)} spent` : `${formatMoney(m.value)} of ${formatMoney(m.target)}`;
  return `${m.value} of ${m.target}${m.unit === 'days' ? ' days logged' : ''}`;
}

export function StreakStrip({ streak }: { streak: Streak }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4">
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-full', streak.days > 0 ? 'bg-brand-tint text-brand-soft' : 'bg-surface-3 text-text-3')}>
        <Icon name="Flame" />
      </span>
      <p className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-text">{streak.days > 0 ? `${streak.days}-day logging streak` : 'No streak yet'}</span>
        <span className="text-caption text-text-3">
          {streak.days === 0
            ? 'Log one thing today and it starts.'
            : !streak.loggedToday
              ? 'Log something today to keep it going.'
              : streak.freezeUsed
                ? 'This week’s freeze covered a gap. Phew.'
                : 'One missed day a week is on us.'}
        </span>
      </p>
    </div>
  );
}

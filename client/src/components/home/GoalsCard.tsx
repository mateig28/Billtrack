import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, PiggyBank, Target, Trophy } from 'lucide-react';
import { ringTone, timeLeft, todayText } from '@/components/challenges/shared';
import { Money } from '@/components/ui/money';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Skeleton } from '@/components/ui/skeleton';
import { HomeCard, SectionError } from './HomeCard';
import type { HomeData } from './useHomeData';

const MAX_GOALS = 3;

function Row({ to, lead, title, detail }: { to: string; lead: ReactNode; title: ReactNode; detail: ReactNode }) {
  return (
    <Link to={to} className="-mx-2 flex min-h-14 items-center gap-3.5 rounded-md p-2 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring">
      {lead}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium text-text">{title}</span>
        <span className="truncate text-caption text-text-3">{detail}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-text-3" strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );
}

function Disc({ icon: Icon }: { icon: typeof Target }) {
  return (
    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

function ChallengeRow({ challenge }: { challenge: HomeData['challenge'] }) {
  // A side dish: if it can't load, the goals still show.
  if (challenge.status !== 'ok') return null;
  const c = challenge.data.challenge;
  if (!c) return <Row to="/goals?tab=challenges" lead={<Disc icon={Trophy} />} title="Start a challenge" detail="Small, short, oddly satisfying" />;
  const rival = c.participants.find((p) => !p.isMe && p.status !== 'invited');
  return (
    <Row
      to={`/goals?tab=challenges&challenge=${c.id}`}
      lead={
        <ProgressRing value={c.progress} size={56} thickness={5} tone={ringTone(c)} label={`${c.title}: ${c.progress}%`}>
          <span className="tabular text-xs font-semibold text-text">{c.progress}%</span>
        </ProgressRing>
      }
      title={c.title}
      detail={
        c.status === 'invited' ? `${c.invitedBy} wants you in` : rival ? `You ${c.progress}% · ${rival.name.split(' ')[0]} ${rival.progress}% · ${timeLeft(c)}` : `${todayText(c)} ${timeLeft(c)}`
      }
    />
  );
}

function AutoSaveRow({ autosave, hasGoals }: { autosave: HomeData['autosave']; hasGoals: boolean }) {
  if (autosave.status !== 'ok') return null;
  const { rules, active, monthTotal } = autosave.data;
  // Rules need a goal to save into.
  if (!rules) return hasGoals ? <Row to="/goals?tab=autosave" lead={<Disc icon={PiggyBank} />} title="Save on autopilot" detail="A little on payday, change from every coffee" /> : null;
  return (
    <Row
      to="/goals?tab=autosave"
      lead={<Disc icon={PiggyBank} />}
      title={
        <>
          <Money amount={monthTotal} /> auto-saved this month
        </>
      }
      detail={active ? `${active} ${active === 1 ? 'rule' : 'rules'} on duty` : 'All rules are paused'}
    />
  );
}

/** Everything you're building: goals first, then the challenge and the auto-save rules that feed them. */
export function GoalsCard({ goals, challenge, autosave, onRetry }: Pick<HomeData, 'goals' | 'challenge' | 'autosave'> & { onRetry: () => void }) {
  const active = goals.status === 'ok' ? goals.data.filter((g) => !g.isCompleted).sort((a, b) => a.priority - b.priority) : [];
  const completed = goals.status === 'ok' ? goals.data.length - active.length : 0;

  return (
    <HomeCard title="Goals and habits" link={{ to: '/goals', label: 'All goals' }} className="gap-3">
      {goals.status === 'loading' ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3.5">
              <Skeleton className="size-14 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-36" />
              </div>
            </div>
          ))}
        </div>
      ) : goals.status === 'error' ? (
        <SectionError message={goals.message} onRetry={onRetry} />
      ) : (
        <div className="flex flex-col divide-y divide-border">
          <div className="flex flex-col pb-1">
            {active.slice(0, MAX_GOALS).map((g) => {
              const pct = Math.round(g.progressPercent);
              return (
                <Row
                  key={g.id}
                  to="/goals"
                  lead={
                    <ProgressRing value={pct} size={56} thickness={5} tone={pct >= 100 ? 'positive' : 'brand'} label={`${g.name}: ${pct}% saved`}>
                      <span className="tabular text-xs font-semibold text-text">{pct}%</span>
                    </ProgressRing>
                  }
                  title={g.name}
                  detail={
                    <>
                      <Money amount={g.currentAmount} decimals={0} className="text-text-2" /> of <Money amount={g.targetAmount} decimals={0} />
                    </>
                  }
                />
              );
            })}
            {active.length === 0 && (
              <Row
                to="/goals"
                lead={<Disc icon={Target} />}
                title={completed > 0 ? `${completed} goal${completed === 1 ? '' : 's'} done. What’s next?` : 'Nothing to save for yet?'}
                detail="Pick a thing you want. Vireo tracks the climb."
              />
            )}
          </div>
          <div className="flex flex-col pt-1 empty:hidden">
            <ChallengeRow challenge={challenge} />
            <AutoSaveRow autosave={autosave} hasGoals={active.length > 0} />
          </div>
        </div>
      )}
    </HomeCard>
  );
}

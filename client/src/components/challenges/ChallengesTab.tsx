import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Skeleton } from '@/components/ui/skeleton';
import api, { apiErrorMessage } from '@/lib/api';
import { useDataChanged } from '@/lib/events';
import { cn } from '@/lib/utils';
import { BadgeShelf } from './BadgeShelf';
import { BadgeUnlock } from './BadgeUnlock';
import { DetailSheet } from './DetailSheet';
import { Icon, StreakStrip, ringTone, timeLeft, todayText } from './shared';
import { StartSheet, type StartChoice } from './StartSheet';
import type { ChallengeView, FriendOption, Overview, StartConfig } from './types';

const rowClass = 'flex w-full items-center gap-3.5 rounded-lg border border-border bg-surface p-4 text-left outline-none transition-colors hover:border-border-strong hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring';

function Row({ c, onOpen }: { c: ChallengeView; onOpen: () => void }) {
  const done = c.status === 'won' || c.status === 'lost';
  return (
    <button type="button" onClick={onOpen} className={rowClass}>
      <ProgressRing value={c.progress} size={56} thickness={5} tone={ringTone(c)} label={`${c.title}: ${c.progress}%`}>
        <Icon name={c.status === 'won' ? 'Trophy' : c.icon} className="text-text-2" />
      </ProgressRing>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-semibold text-text">{c.title}</span>
        <span className="text-caption text-text-3">
          {timeLeft(c)}
          {c.participants.length > 0 && ` · with ${c.participants.length - 1} ${c.participants.length === 2 ? 'friend' : 'friends'}`}
        </span>
        <span className="text-caption text-text-2">{done ? (c.status === 'won' ? 'Won 🎉' : `Ended at ${c.progress}%`) : todayText(c)}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />
    </button>
  );
}

/** A section that starts closed: there when you want it, out of the way when you don't. */
function More({ title, hint, open, onToggle, children }: { title: string; hint: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-14 items-center gap-3 rounded-lg border border-border bg-surface px-4 py-2 text-left outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold text-text">{title}</span>
          <span className="text-caption text-text-3">{hint}</span>
        </span>
        <ChevronDown className={cn('size-5 shrink-0 text-text-3 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && children}
    </section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-text">{title}</h2>
      {children}
    </section>
  );
}

export function ChallengesTab() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Overview | null>(null);
  const [friends, setFriends] = useState<FriendOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [choice, setChoice] = useState<StartChoice | null>(null);
  const [answering, setAnswering] = useState<string | null>(null);
  const [showCatalog, setShowCatalog] = useState(false);
  const [showBadges, setShowBadges] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const withFriend = params.get('with');
  const linked = params.get('challenge');

  const load = useCallback(async () => {
    try {
      const [overview, people] = await Promise.all([api.get<Overview>('/challenges'), api.get<{ friends: FriendOption[] }>('/challenges/friends')]);
      setData(overview.data);
      setFriends(people.data.friends);
      setError(null);
    } catch (err) {
      setError(apiErrorMessage(err, 'Couldn’t load your challenges.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useDataChanged(load);

  // A notification or the Home card can point straight at one challenge.
  useEffect(() => {
    if (linked && data) setOpenId(linked);
  }, [linked, data]);

  const closeDetail = () => {
    setOpenId(null);
    if (linked) setParams({ tab: 'challenges' }, { replace: true });
  };

  const respond = async (id: string, accept: boolean) => {
    setAnswering(id);
    try {
      await api.post(`/challenges/${id}/respond`, { accept });
      if (accept) toast.success('You’re in. Show them how it’s done.');
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setAnswering(null);
    }
  };

  const pick = (key: string, config?: StartConfig) => {
    const entry = data?.catalog.find((e) => e.key === key);
    if (entry) setChoice({ entry, config });
  };

  if (!data) {
    return error ? (
      <EmptyState icon={Trophy} title="That didn’t load" description={error} action={<Button onClick={() => void load()}>Try again</Button>} />
    ) : (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-20 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
    );
  }

  const all = [...data.active, ...data.finished, ...data.invites];
  const friend = friends.find((f) => f.id === withFriend);
  const earned = data.badges.filter((b) => b.unlockedAt).length;

  return (
    <div className="flex flex-col gap-6">
      {friend && (
        <p className="rounded-lg bg-brand-tint p-4 text-sm text-brand-soft">
          Pick a challenge to take on with <span className="font-semibold">{friend.name}</span>.
        </p>
      )}

      {data.invites.length > 0 && (
        <Section title="Invites">
          {data.invites.map((c) => (
            <div key={c.id} className="flex flex-col gap-3 rounded-lg border border-brand-soft/40 bg-surface p-4">
              <p className="text-sm text-text">
                <span className="font-semibold">{c.invitedBy}</span> challenged you: <span className="font-semibold">{c.title}</span>
              </p>
              <ul className="flex flex-col gap-1 text-caption text-text-3">
                {c.rules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
              <p className="text-caption text-text-3">{timeLeft(c)}. They’ll see your progress, never your money.</p>
              <div className="flex gap-2">
                <Button className="flex-1" loading={answering === c.id} onClick={() => void respond(c.id, true)}>
                  I’m in
                </Button>
                <Button className="flex-1" variant="secondary" disabled={answering === c.id} onClick={() => void respond(c.id, false)}>
                  Not now
                </Button>
              </div>
            </div>
          ))}
        </Section>
      )}

      <Section title="On the go">
        {data.active.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {data.active.map((c) => (
              <Row key={c.id} c={c} onOpen={() => setOpenId(c.id)} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Trophy}
            title="Nothing running"
            description="Pick a small one. Winning a weekend beats planning a year."
            action={
              <Button
                onClick={() => {
                  setShowCatalog(true);
                  picker.current?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                Choose a challenge
              </Button>
            }
          />
        )}
      </Section>

      <StreakStrip streak={data.streak} />

      {data.suggestions.length > 0 && (
        <Section title="Picked for you">
          <div className="grid gap-3 md:grid-cols-3">
            {data.suggestions.map((s) => {
              const entry = data.catalog.find((e) => e.key === s.key)!;
              return (
                <div key={s.key} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-text">
                    <Icon name={entry.icon} className="text-brand-soft" />
                    {entry.title}
                  </p>
                  <p className="flex-1 text-sm text-text-2">{s.reason}</p>
                  <Button variant="secondary" onClick={() => pick(s.key, s.config)}>
                    Take it on
                  </Button>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      <div ref={picker} className="scroll-mt-20">
        <More title="See all challenges" hint={`${data.catalog.length} to pick from, a weekend to a month`} open={showCatalog || !!friend} onToggle={() => setShowCatalog((v) => !v)}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {data.catalog.map((e) => (
              <button
                key={e.key}
                type="button"
                onClick={() => pick(e.key)}
                className="flex flex-col items-start gap-2 rounded-lg border border-border bg-surface p-4 text-left outline-none transition-colors hover:border-border-strong hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="grid size-10 place-items-center rounded-full bg-brand-tint text-brand-soft">
                  <Icon name={e.icon} />
                </span>
                <span className="text-sm font-semibold text-text">{e.title}</span>
                <span className="text-caption text-text-3">{e.blurb}</span>
              </button>
            ))}
          </div>
        </More>
      </div>

      {data.finished.length > 0 && (
        <Section title="Finished">
          <div className="grid gap-3 lg:grid-cols-2">
            {data.finished.map((c) => (
              <Row key={c.id} c={c} onOpen={() => setOpenId(c.id)} />
            ))}
          </div>
        </Section>
      )}

      <More title="Badges" hint={`${earned} of ${data.badges.length} on the shelf`} open={showBadges} onToggle={() => setShowBadges((v) => !v)}>
        <BadgeShelf badges={data.badges} />
      </More>

      <DetailSheet
        challenge={all.find((c) => c.id === openId && c.status !== 'invited') ?? null}
        onClose={closeDetail}
        onChanged={() => void load()}
        onAgain={(key) => {
          closeDetail();
          pick(key);
        }}
      />
      <StartSheet
        choice={choice}
        friends={friends}
        preselected={friend?.id ?? null}
        onClose={() => setChoice(null)}
        onStarted={() => {
          setChoice(null);
          if (withFriend) setParams({ tab: 'challenges' }, { replace: true });
          void load();
        }}
      />
      <BadgeUnlock badges={data.badges} />
    </div>
  );
}

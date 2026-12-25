import { useEffect, useState } from 'react';
import { Check, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Sheet } from '@/components/ui/sheet';
import api, { apiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { ResultCard } from './ResultCard';
import { measureText, ringTone, timeLeft, todayText } from './shared';
import type { ChallengeView, Participant } from './types';

const STATUS: Record<Participant['status'], string> = { invited: 'Invited', active: 'In it', won: 'Won', lost: 'Out' };

interface Props {
  challenge: ChallengeView | null;
  onClose: () => void;
  onChanged: () => void;
  onAgain: (key: string) => void;
}

export function DetailSheet({ challenge: c, onClose, onChanged, onAgain }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setConfirming(false), [c?.id]);

  const act = async (run: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    try {
      await run();
      after?.();
      onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const finished = c?.status === 'won' || c?.status === 'lost';

  return (
    <Sheet open={!!c} onOpenChange={(open) => !open && onClose()} title={c?.title ?? 'Challenge'} description={c ? timeLeft(c) : undefined}>
      {c && (
        <div className="flex flex-col gap-5">
          {finished ? (
            <ResultCard challenge={c} />
          ) : (
            <div className="flex flex-col items-center gap-2 text-center">
              <ProgressRing value={c.progress} size={132} thickness={10} tone={ringTone(c)} label={`${c.title}: ${c.progress}%`}>
                <span className="tabular text-2xl font-semibold text-text">{c.progress}%</span>
              </ProgressRing>
              <p className="text-sm font-medium text-text">{todayText(c)}</p>
              {measureText(c) && <p className="tabular text-caption text-text-3">{measureText(c)}</p>}
            </div>
          )}

          {c.participants.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-text">Leaderboard</h3>
              <ul className="flex flex-col gap-2">
                {c.participants.map((p) => (
                  <li key={p.id} className={cn('flex flex-col gap-2 rounded-md p-3', p.isMe ? 'bg-brand-tint' : 'bg-surface-2')}>
                    <div className="flex items-center gap-3">
                      <Avatar name={p.name} size="sm" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium text-text">
                          {p.isMe ? 'You' : p.name}
                          {p.isBot && <span className="text-text-3"> · test friend</span>}
                        </span>
                        <span className="text-caption text-text-3">{STATUS[p.status]}</span>
                      </span>
                      <span className="tabular text-sm font-semibold text-text">{p.progress}%</span>
                    </div>
                    <ProgressBar value={p.progress} aria-label={`${p.name}: ${p.progress}%`} />
                    <div className="flex gap-2">
                      {p.reactions.map((r) =>
                        p.isMe && !r.count ? null : (
                          <button
                            key={r.emoji}
                            type="button"
                            disabled={p.isMe || busy || p.status === 'invited'}
                            aria-pressed={r.mine}
                            aria-label={`${r.emoji} for ${p.name}`}
                            onClick={() => void act(() => api.post(`/challenges/${c.id}/react`, { participantId: p.id, emoji: r.emoji }))}
                            className={cn(
                              'inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default',
                              r.mine ? 'border-brand-soft/60 bg-brand-tint' : 'border-border bg-surface',
                            )}
                          >
                            <span aria-hidden="true">{r.emoji}</span>
                            {r.count > 0 && <span className="tabular text-caption text-text-2">{r.count}</span>}
                          </button>
                        ),
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="text-caption text-text-3">Friends see names, progress and status. Never amounts or purchases.</p>
            </section>
          )}

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-text">What counts</h3>
            <ul className="flex flex-col gap-2">
              {c.rules.map((rule) => (
                <li key={rule} className="flex gap-2 text-sm text-text-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-soft" aria-hidden="true" />
                  <span className="min-w-0">{rule}</span>
                </li>
              ))}
            </ul>
          </section>

          {finished ? (
            <Button variant="ghost" onClick={() => onAgain(c.key)}>
              <RotateCw /> {c.status === 'won' ? 'Go again' : 'Try again'}
            </Button>
          ) : (
            <Button
              variant={confirming ? 'danger' : 'ghost'}
              loading={busy}
              onClick={() => (confirming ? void act(() => api.post(`/challenges/${c.id}/leave`), onClose) : setConfirming(true))}
            >
              {confirming ? 'Yes, stop this challenge' : 'Stop challenge'}
            </Button>
          )}
        </div>
      )}
    </Sheet>
  );
}

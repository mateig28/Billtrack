import { useState } from 'react';
import { formatDelay } from '@/lib/format';
import { ExternalLink, Target, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { AskButton } from '@/components/future/chat/AskButton';
import { askAbout } from '@/lib/coach-questions';
import { ProgressRing } from '@/components/ui/progress-ring';
import type { Verdict, Wish } from './types';

const VERDICT_TONE: Record<Verdict, 'positive' | 'caution' | 'negative'> = {
  comfortable: 'positive',
  tight: 'caution',
  not_yet: 'negative',
};

/** "12 min left", "31h left", "3d 4h left". */
function timeLeft(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return `${minutes} min left`;
  const hours = Math.ceil(minutes / 60);
  if (hours <= 48) return `${hours}h left`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h left`;
}

interface WishCardProps {
  item: Wish;
  now: number;
  busy: boolean;
  onBuy: (item: Wish) => void;
  onSkip: (item: Wish) => void;
  onRemove: (item: Wish) => void;
}

export function WishCard({ item, now, busy, onBuy, onSkip, onRemove }: WishCardProps) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const start = new Date(item.createdAt).getTime();
  const end = new Date(item.cooldownEndsAt).getTime();
  const ready = item.status === 'ready' || end <= now;
  const percent = ready ? 100 : Math.min(99, Math.max(2, ((now - start) / Math.max(1, end - start)) * 100));
  const left = ready ? 'Cooldown done' : timeLeft(end - now);

  return (
    <article aria-label={item.name} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-start gap-3.5">
        <ProgressRing value={percent} size={68} thickness={5} tone={ready ? 'positive' : 'brand'} label={`${item.name}: ${left}`}>
          <span className="text-2xl" aria-hidden="true">
            {item.emoji || '🎁'}
          </span>
        </ProgressRing>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="text-base font-semibold break-words text-text">{item.name}</h3>
          <Money amount={item.price} display className="text-xl text-text" />
          <span className={ready ? 'text-caption font-medium text-positive' : 'text-caption text-text-3'}>{ready ? 'Ready to decide' : left}</span>
        </div>
        {confirmRemove ? (
          <Button variant="danger" size="sm" autoFocus disabled={busy} onClick={() => onRemove(item)} onBlur={() => setConfirmRemove(false)}>
            Remove?
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${item.name}`} onClick={() => setConfirmRemove(true)}>
            <Trash2 aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-2 text-sm text-text-2">
        {item.effort && <p>= {item.effort}</p>}
        {item.goalImpact && (
          <p className="flex items-start gap-2">
            <Target className="mt-0.5 size-4 shrink-0 text-text-3" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Buying it pushes {item.goalImpact.name} back {formatDelay(item.goalImpact.days)}.
            </span>
          </p>
        )}
        {item.reason && <p className="break-words text-text-3 italic">“{item.reason}”</p>}
        <div className="flex flex-wrap items-center gap-2">
          {item.verdict && (
            <Badge tone={VERDICT_TONE[item.verdict.verdict]}>
              <span className="sr-only">Can you afford it? </span>
              {item.verdict.title}
            </Badge>
          )}
          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-sm text-caption font-medium text-brand-soft underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              View item <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      <AskButton question={askAbout.wish(item.name, item.price)} label="Ask Future You about this" className="mt-auto -ml-3 self-start" />

      {ready ? (
        <div className="flex gap-2">
          <Button className="flex-1" disabled={busy} onClick={() => onSkip(item)}>
            Let it go
          </Button>
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => onBuy(item)}>
            Buy it
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <span className="text-caption text-text-3">Buy unlocks when the timer ends.</span>
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => onSkip(item)}>
            Let it go
          </Button>
        </div>
      )}
    </article>
  );
}

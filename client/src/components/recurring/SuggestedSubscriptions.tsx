import { useState } from 'react';
import { Radar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { relativeDay } from './shared';
import type { DetectionState, Suggestion } from './SuggestedData';

const EVERY = { weekly: 'a week', monthly: 'a month', yearly: 'a year' } as const;

interface SuggestedSubscriptionsProps {
  state: DetectionState;
  onRetry: () => void;
  /** A suggestion was tracked or waved off. */
  onSorted: (key: string, action: 'track' | 'dismiss') => void;
}

/** Charges that keep coming back: track them, or say they aren't subscriptions. */
export function SuggestedSubscriptions({ state, onRetry, onSorted }: SuggestedSubscriptionsProps) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState<{ key: string; action: 'track' | 'dismiss' } | null>(null);

  if (state.status === 'loading')
    return (
      <div aria-busy="true" aria-label="Looking for subscriptions">
        <Skeleton className="h-32 w-full rounded-lg" />
      </div>
    );
  if (state.status === 'error')
    return (
      <p className="flex flex-wrap items-center gap-x-2 rounded-md border border-dashed border-border-strong px-3 py-2.5 text-caption text-text-3">
        Couldn’t check your history for subscriptions.
        <Button variant="link" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </p>
    );

  const { suggestions } = state.data;
  if (suggestions.length === 0) return null;
  const yearly = suggestions.reduce((sum, s) => sum + s.yearly, 0);

  const act = async (s: Suggestion, action: 'track' | 'dismiss') => {
    setBusy({ key: s.key, action });
    try {
      await api.post(`/subscriptions/${action}`, { key: s.key });
      showToast(action === 'track' ? `Tracking ${s.name}. No more surprises.` : `Got it. ${s.name} isn’t a subscription.`);
      onSorted(s.key, action);
    } catch (err) {
      showToast(apiErrorMessage(err, 'That didn’t save. Try again.'), 'error');
      onRetry();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="spotted-heading" className="flex flex-col gap-3 rounded-lg border border-brand-soft/30 bg-surface p-3 sm:p-4">
      <header className="flex items-start gap-3 px-1">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
          <Radar className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="spotted-heading" className="text-base font-semibold text-text">
            Spotted {suggestions.length} possible {suggestions.length === 1 ? 'subscription' : 'subscriptions'}
          </h2>
          <p className="text-sm text-text-2">
            About <span className="font-semibold text-text tabular">{formatMoney(yearly)}</span> a year you aren’t tracking yet.
          </p>
        </div>
      </header>
      <ul className="flex flex-col gap-2">
        {suggestions.map((s) => {
          const mine = busy?.key === s.key ? busy.action : null;
          return (
            <li key={s.key} className="flex flex-col gap-3 rounded-md border border-border bg-surface-2 p-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-sm font-semibold text-text">{s.name}</span>
                  <span className="text-caption text-text-2">
                    <Money amount={s.amount} /> {EVERY[s.frequency]} · seen {s.count} times
                    {s.was !== null && (
                      <>
                        {' '}
                        · was <Money amount={s.was} />
                      </>
                    )}
                  </span>
                  <span className="text-caption text-text-3">Next one likely {relativeDay(s.nextDate, true)}</span>
                </div>
                <span className="flex shrink-0 flex-col items-end">
                  <Money amount={s.yearly} className="text-sm font-semibold text-text" />
                  <span className="text-caption text-text-3">a year</span>
                </span>
              </div>
              <div className="flex gap-2 sm:shrink-0">
                <Button size="sm" className="flex-1 sm:flex-none" loading={mine === 'track'} disabled={busy !== null} onClick={() => act(s, 'track')} aria-label={`Track it: ${s.name}`}>
                  Track it
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="flex-1 sm:flex-none"
                  loading={mine === 'dismiss'}
                  disabled={busy !== null}
                  onClick={() => act(s, 'dismiss')}
                  aria-label={`Not a subscription: ${s.name}`}
                >
                  Not a subscription
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

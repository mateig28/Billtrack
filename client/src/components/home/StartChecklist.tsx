import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, X } from 'lucide-react';
import type { Friends } from '@/components/friends/api';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress';
import api from '@/lib/api';
import { useDataChanged } from '@/lib/events';
import { cn } from '@/lib/utils';

interface Step {
  title: string;
  hint: string;
  done: boolean;
  /** Where to go, or what to open right here. */
  go: string | (() => void);
}

interface Props {
  firstName: string | null | undefined;
  hasTransactions: boolean;
  hasGoals: boolean;
  onAdd: () => void;
  onDismiss: () => void;
}

/** A new account's next steps. Ticks itself off, and leaves when it's done or not wanted. */
export function StartChecklist({ firstName, hasTransactions, hasGoals, onAdd, onDismiss }: Props) {
  const [setup, setSetup] = useState<{ repeating: boolean; friends: boolean } | null>(null);
  const load = () => {
    Promise.all([api.get<{ rules: unknown[] }>('/recurring'), api.get<Friends>('/social/friends')])
      .then(([recurring, friends]) => setSetup({ repeating: recurring.data.rules.length > 0, friends: friends.data.friends.length + friends.data.guests.length > 0 }))
      // Without an answer there is no way to tell what's done, so stay out of the way.
      .catch(() => undefined);
  };
  useEffect(load, []);
  useDataChanged(load);

  if (!setup) return null;
  const steps: Step[] = [
    { title: 'Log your first expense', hint: 'Coffee counts. Type it, say it or snap it.', done: hasTransactions, go: onAdd },
    { title: 'Add your pay and your rent', hint: 'Then Vireo knows what’s safe to spend.', done: setup.repeating, go: '/activity?tab=recurring' },
    { title: 'Pick something to save for', hint: 'A trip, a laptop, a cushion.', done: hasGoals, go: '/goals' },
    { title: 'Add a friend', hint: 'Split bills and see who owes who. Vee, our test friend, is always in.', done: setup.friends, go: '/friends?add=1' },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;

  return (
    <section aria-labelledby="start-title" className="flex flex-col gap-3 rounded-lg border border-brand-soft/40 bg-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="start-title" className="font-display-tight text-xl text-text">
            {done === 0 ? `Fresh start${firstName ? `, ${firstName}` : ''}.` : 'Getting set up'}
          </h2>
          <p className="text-sm text-text-2">{done === 0 ? 'Four small steps, any order. Each one makes Vireo smarter.' : `${done} of ${steps.length} done. Nice.`}</p>
        </div>
        <Button variant="ghost" size="icon" className="-mt-2 -mr-2" aria-label="Hide these steps" onClick={onDismiss}>
          <X />
        </Button>
      </div>
      <ProgressBar value={(done / steps.length) * 100} aria-label={`${done} of ${steps.length} steps done`} />
      <ul className="-mx-2 flex flex-col">
        {steps.map((s, i) => {
          const body = (
            <>
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold', s.done ? 'bg-brand-tint text-positive' : 'border border-border-strong text-text-2')} aria-hidden="true">
                {s.done ? <Check className="size-4" strokeWidth={2.5} /> : i + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col text-left">
                <span className={cn('text-sm font-medium', s.done ? 'text-text-3 line-through' : 'text-text')}>
                  {s.title}
                  {s.done && <span className="sr-only"> (done)</span>}
                </span>
                {!s.done && <span className="text-caption text-text-3">{s.hint}</span>}
              </span>
              {!s.done && <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden="true" />}
            </>
          );
          const row = 'flex min-h-12 w-full items-center gap-3 rounded-md px-2 py-1.5';
          const active = 'outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring';
          return (
            <li key={s.title}>
              {s.done ? (
                <div className={row}>{body}</div>
              ) : typeof s.go === 'string' ? (
                <Link to={s.go} className={cn(row, active)}>
                  {body}
                </Link>
              ) : (
                <button type="button" onClick={s.go} className={cn(row, active)}>
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

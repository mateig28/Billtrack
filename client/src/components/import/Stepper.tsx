import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

const STEPS = ['Upload', 'Columns', 'Review', 'Done'] as const;

/** Four-step progress indicator. `current` is 0-based. */
export function Stepper({ current }: { current: number }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Import steps">
      {STEPS.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className={cn('flex min-w-0 items-center gap-2', i < STEPS.length - 1 && 'flex-1')} aria-current={active ? 'step' : undefined}>
            <span
              className={cn(
                'grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular transition-colors duration-(--dur) ease-vireo',
                done && 'border-brand bg-brand text-on-brand',
                active && 'border-brand-soft bg-brand-tint text-brand-soft',
                !done && !active && 'border-border-strong text-text-3',
              )}
            >
              {done ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn('text-caption font-medium', active ? 'shrink-0 text-text' : 'truncate text-text-3', !active && 'hidden sm:inline')}>
              {label}
            </span>
            {i < STEPS.length - 1 && <span aria-hidden="true" className={cn('h-px min-w-3 flex-1', done ? 'bg-brand' : 'bg-border')} />}
          </li>
        );
      })}
    </ol>
  );
}

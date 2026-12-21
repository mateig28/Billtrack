import { cn } from '@/lib/utils';

interface ProgressDotsProps {
  total: number;
  current: number;
  className?: string;
}

/** Step indicator: done steps are filled, the current one stretches into a pill. */
export function ProgressDots({ total, current, className }: ProgressDotsProps) {
  return (
    <div
      className={cn('flex items-center gap-1.5', className)}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={current + 1}
      aria-label={`Step ${current + 1} of ${total}`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-1.5 rounded-full transition-all duration-(--dur-slow) ease-vireo motion-reduce:transition-none',
            i === current ? 'w-6 bg-brand-soft' : 'w-1.5',
            i < current && 'bg-brand-soft/60',
            i > current && 'bg-border-strong',
          )}
        />
      ))}
    </div>
  );
}

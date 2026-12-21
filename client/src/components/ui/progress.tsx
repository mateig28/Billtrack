import * as React from 'react';
import { Progress as ProgressPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

type Tone = 'brand' | 'positive' | 'caution' | 'negative';
const fill: Record<Tone, string> = {
  brand: 'bg-brand-soft',
  positive: 'bg-positive',
  caution: 'bg-caution',
  negative: 'bg-negative',
};

/** Thin linear progress. `value` is 0–100 (clamped). */
function ProgressBar({
  className,
  value = 0,
  tone = 'brand',
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root> & { tone?: Tone }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={v}
      className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-surface-3', className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className={cn('h-full rounded-full transition-[width] duration-(--dur-slow) ease-vireo', fill[tone])}
        style={{ width: `${v}%` }}
      />
    </ProgressPrimitive.Root>
  );
}

export { ProgressBar };

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold [&>svg]:size-3',
  {
    variants: {
      tone: {
        neutral: 'bg-surface-3 text-text-2',
        brand: 'bg-brand-tint text-brand-soft',
        positive: 'bg-positive/12 text-positive',
        caution: 'bg-caution/14 text-caution',
        negative: 'bg-negative/14 text-negative',
        outline: 'border border-border-strong text-text-2',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

function Badge({ className, tone, ...props }: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export { Badge, badgeVariants };

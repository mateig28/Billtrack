import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium outline-none transition-[background-color,border-color,color,transform,opacity] duration-(--dur-fast) ease-vireo active:scale-98 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-on-brand hover:bg-brand-strong',
        secondary: 'border border-border-strong bg-surface-2 text-text hover:bg-surface-3',
        ghost: 'text-text-2 hover:bg-surface-3 hover:text-text',
        danger: 'border border-negative/40 bg-transparent text-negative hover:bg-negative/10',
        link: 'h-auto px-0 text-brand-soft underline-offset-4 hover:underline',
      },
      size: {
        // Small buttons look small but keep a 44px touch area.
        sm: "h-9 rounded-sm px-3 text-caption after:absolute after:-inset-1 after:content-[''] [&_svg]:size-4",
        md: 'h-11 rounded-md px-4 text-sm [&_svg]:size-4.5',
        lg: 'h-13 rounded-lg px-6 text-base [&_svg]:size-5',
        icon: 'size-11 rounded-md [&_svg]:size-5',
        'icon-sm': "size-9 rounded-sm after:absolute after:-inset-1 after:content-[''] [&_svg]:size-4",
      },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type ButtonProps = React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
  };

function Button({ className, variant, size, block, asChild = false, loading = false, disabled, children, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, block }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 className="absolute animate-spin" aria-hidden="true" />}
          <span className={cn('inline-flex items-center gap-2', loading && 'invisible')}>{children}</span>
        </>
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
export type { ButtonProps };

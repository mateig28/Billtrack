import * as React from 'react';
import { cn } from '@/lib/utils';

/** Surface card: hairline border, no shadow (borders do the work). */
function Card({ className, interactive, ...props }: React.ComponentProps<'div'> & { interactive?: boolean }) {
  return (
    <div
      data-slot="card"
      className={cn(
        'flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 text-text',
        interactive && 'cursor-pointer transition-colors duration-(--dur-fast) ease-vireo hover:border-border-strong hover:bg-surface-2',
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-header" className={cn('flex items-start justify-between gap-3', className)} {...props} />;
}

function CardTitle({ className, ...props }: React.ComponentProps<'h3'>) {
  return <h3 data-slot="card-title" className={cn('text-base font-semibold leading-tight text-text', className)} {...props} />;
}

function CardLabel({ className, ...props }: React.ComponentProps<'p'>) {
  return <p data-slot="card-label" className={cn('label-caps', className)} {...props} />;
}

function CardDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return <p data-slot="card-description" className={cn('text-sm text-text-2', className)} {...props} />;
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('flex flex-col gap-3', className)} {...props} />;
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-footer" className={cn('flex items-center gap-2 border-t border-border pt-4', className)} {...props} />;
}

export { Card, CardHeader, CardTitle, CardLabel, CardDescription, CardContent, CardFooter };

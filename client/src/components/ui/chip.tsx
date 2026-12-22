import * as React from 'react';
import { cn } from '@/lib/utils';

interface ChipProps extends React.ComponentProps<'button'> {
  selected?: boolean;
  icon?: React.ReactNode;
}

/** Pill toggle for filters and quick choices. */
export function Chip({ selected = false, icon, className, children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'inline-flex h-9 pointer-coarse:min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-caption font-medium whitespace-nowrap outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4',
        selected
          ? 'border-brand-soft/50 bg-brand-tint text-brand-soft'
          : 'border-border bg-surface text-text-2 hover:border-border-strong hover:text-text',
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}

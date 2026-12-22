import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  /** Accessible group name. */
  label: string;
  size?: 'sm' | 'md';
  block?: boolean;
  className?: string;
}

/** Compact single-choice toggle (radio group semantics). */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md', block, className }: SegmentedProps<T>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex gap-1 rounded-md border border-border bg-surface-2 p-1', block && 'flex w-full', className)}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <label
            key={opt.value}
            className={cn(
              'relative flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-3 font-medium transition-colors duration-(--dur-fast) ease-vireo has-focus-visible:ring-2 has-focus-visible:ring-ring',
              size === 'sm' ? 'h-8 text-caption pointer-coarse:h-10' : 'h-9 text-sm pointer-coarse:h-11',
              active ? 'bg-surface-3 text-text' : 'text-text-3 hover:text-text-2',
            )}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={active}
              onChange={() => onChange(opt.value)}
              className="sr-only"
            />
            {opt.label}
          </label>
        );
      })}
    </div>
  );
}

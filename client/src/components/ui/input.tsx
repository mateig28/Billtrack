import * as React from 'react';
import { cn } from '@/lib/utils';

const fieldBase =
  'w-full min-w-0 rounded-md border border-border bg-surface-2 px-3.5 text-base text-text outline-none transition-[border-color,background-color] duration-(--dur-fast) ease-vireo placeholder:text-text-3 hover:border-border-strong focus-visible:border-brand-soft focus-visible:bg-surface disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-negative';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return <input type={type} data-slot="input" className={cn(fieldBase, 'h-11', className)} {...props} />;
}

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(fieldBase, 'min-h-24 py-2.5', className)} {...props} />;
}

interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

/** Label + control + hint/error, consistently spaced. */
function Field({ label, htmlFor, hint, error, children, className }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-caption font-medium text-text-2">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-caption text-negative" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-caption text-text-3">{hint}</p>
      ) : null}
    </div>
  );
}

export { Input, Textarea, Field, fieldBase };

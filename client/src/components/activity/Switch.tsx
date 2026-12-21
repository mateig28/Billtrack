import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface SwitchRowProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

/** A full-width row with a label, optional hint and an on/off switch. The whole row is the tap target. */
export function SwitchRow({ checked, onChange, label, hint, icon, disabled }: SwitchRowProps) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={hint ? `${id}-hint` : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-md border border-border bg-surface-2 px-3.5 py-2.5 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
        disabled ? 'cursor-not-allowed opacity-60' : 'hover:border-border-strong',
      )}
    >
      {icon && <span className="grid size-9 shrink-0 place-items-center rounded-sm bg-surface-3 text-text-2 [&_svg]:size-4.5">{icon}</span>}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium text-text">{label}</span>
        {hint && (
          <span id={`${id}-hint`} className="text-caption text-text-3">
            {hint}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'relative h-6 w-10 shrink-0 rounded-full border transition-colors duration-(--dur-fast) ease-vireo',
          checked ? 'border-brand bg-brand' : 'border-border-strong bg-surface-3',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 size-4.5 rounded-full transition-transform duration-(--dur-fast) ease-vireo',
            checked ? 'translate-x-4 bg-on-brand' : 'bg-text-3',
          )}
        />
      </span>
    </button>
  );
}

import type { LucideIcon } from 'lucide-react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface OptionCardProps {
  icon: LucideIcon;
  label: string;
  hint?: string;
  selected: boolean;
  onSelect: () => void;
  /** One answer (radio) or several (checkbox). */
  multi?: boolean;
  disabled?: boolean;
}

/** A big tappable answer. */
export function OptionCard({ icon: Icon, label, hint, selected, onSelect, multi, disabled }: OptionCardProps) {
  return (
    <button
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex min-h-15 w-full items-center gap-3.5 rounded-lg border p-3 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45',
        selected ? 'border-brand-soft/60 bg-brand-tint' : 'border-border bg-surface-2 hover:border-border-strong',
      )}
    >
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', selected ? 'bg-brand text-on-brand' : 'bg-surface-3 text-text-2')}>
        <Icon className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold text-text">{label}</span>
        {hint && <span className="text-caption text-text-2">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={cn('grid size-5 shrink-0 place-items-center border', multi ? 'rounded-xs' : 'rounded-full', selected ? 'border-brand bg-brand text-on-brand' : 'border-border-strong')}
      >
        {selected && <Check className="size-3.5" strokeWidth={2.5} />}
      </span>
    </button>
  );
}

import { useState } from 'react';
import { ChevronDown, Sparkles } from 'lucide-react';
import type { Category } from '@/types';
import { Sheet } from '@/components/ui/sheet';
import { CategoryIcon, categoryTint } from '@/lib/categories';
import { iconColor } from '@/components/activity/shared';
import { cn } from '@/lib/utils';

interface Props {
  categories: Category[];
  type: 'income' | 'expense';
  value: string;
  onChange: (id: string) => void;
  /** Shows a small sparkle when the current pick came from a suggestion. */
  suggested?: boolean;
  /** Used in the sheet title, e.g. the merchant or item name. */
  forLabel?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
}

/** A category chip that opens a picker sheet. */
export function CategoryPicker({ categories, type, value, onChange, suggested, forLabel, size = 'md', disabled }: Props) {
  const [open, setOpen] = useState(false);
  const current = categories.find((c) => c.id === value);
  const options = categories.filter((c) => c.type === type);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-label={`Category: ${current?.name ?? 'pick one'}${forLabel ? ` for ${forLabel}` : ''}. Change`}
        className={cn(
          'inline-flex max-w-full min-w-0 items-center self-start gap-1.5 rounded-full border border-border bg-surface-2 pr-2.5 pl-1 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
          size === 'sm' ? 'h-11 text-caption' : 'h-11 text-sm',
        )}
      >
        <span
          className={cn('grid shrink-0 place-items-center rounded-full', size === 'sm' ? 'size-7' : 'size-8')}
          style={current ? { backgroundColor: categoryTint(current.color, 22), color: iconColor(current.color) } : undefined}
        >
          <CategoryIcon icon={current?.icon ?? null} size={size === 'sm' ? 14 : 16} />
        </span>
        <span className="truncate font-medium text-text">{current?.name ?? 'Pick a category'}</span>
        {suggested && <Sparkles className="size-3.5 shrink-0 text-brand-soft" aria-hidden="true" />}
        <ChevronDown className="size-4 shrink-0 text-text-3" aria-hidden="true" />
      </button>

      <Sheet open={open} onOpenChange={setOpen} title="Pick a category" description={forLabel ? `For ${forLabel}` : undefined}>
        <div role="radiogroup" aria-label="Categories" className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {options.map((c) => {
            const active = c.id === value;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  onChange(c.id);
                  setOpen(false);
                }}
                className={cn(
                  'flex min-h-19 flex-col items-center justify-start gap-1.5 rounded-md border px-1 pt-2 pb-1.5 outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
                  active ? 'border-brand-soft bg-brand-tint' : 'border-transparent hover:bg-surface-2',
                )}
              >
                <span
                  className="grid size-9 place-items-center rounded-full"
                  style={{ backgroundColor: categoryTint(c.color, active ? 28 : 16), color: iconColor(c.color) }}
                >
                  <CategoryIcon icon={c.icon} size={18} />
                </span>
                <span className={cn('line-clamp-2 text-center text-xs leading-tight', active ? 'font-semibold text-text' : 'text-text-2')}>
                  {c.name}
                </span>
              </button>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}

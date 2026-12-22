import { Check } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { CategoryIcon, categoryTint } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { iconColor } from '@/components/activity/shared';
import type { ImportCategory } from './types';

interface CategoryPickerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  merchant: string;
  count: number;
  type: 'income' | 'expense';
  categories: ImportCategory[];
  selected: string | null;
  onPick: (categoryId: string) => void;
}

/** Pick a category for every row of one merchant. Vireo remembers the choice next time. */
export function CategoryPickerSheet({ open, onOpenChange, merchant, count, type, categories, selected, onPick }: CategoryPickerSheetProps) {
  const options = categories.filter((c) => c.type === type);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={merchant}
      description={count > 1 ? `Applies to all ${count} ${merchant} rows. We’ll remember it next time.` : 'We’ll remember it next time.'}
    >
      <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
        {options.map((c) => {
          const active = c.id === selected;
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onPick(c.id)}
                className={cn(
                  'flex min-h-12 w-full items-center gap-3 rounded-md px-2 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
                  active ? 'bg-brand-tint' : 'hover:bg-surface-2',
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ backgroundColor: categoryTint(c.color, 18), color: iconColor(c.color) }}>
                  <CategoryIcon icon={c.icon} size={17} />
                </span>
                <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', active ? 'text-brand-soft' : 'text-text')}>{c.name}</span>
                {active && <Check className="size-4 text-brand-soft" strokeWidth={2.25} aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

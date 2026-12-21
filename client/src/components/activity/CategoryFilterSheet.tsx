import { Check } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { CategoryIcon, categoryTint } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { iconColor } from './shared';

export interface FilterCategory {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  count: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: FilterCategory[];
  selected: string[];
  onChange: (ids: string[]) => void;
}

/** Multi-select category filter (categories used this month). */
export function CategoryFilterSheet({ open, onOpenChange, categories, selected, onChange }: Props) {
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Filter by category"
      description="Only categories you used this month."
      footer={
        <>
          <Button variant="secondary" className="flex-1 shrink" onClick={() => onChange([])} disabled={selected.length === 0}>
            Clear
          </Button>
          <Button className="flex-1 shrink" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </>
      }
    >
      {categories.length === 0 ? (
        <p className="py-6 text-center text-sm text-text-2">No categories this month yet.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {categories.map((c) => {
            const active = selected.includes(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={active}
                  onClick={() => toggle(c.id)}
                  className={cn(
                    'flex min-h-12 w-full items-center gap-3 rounded-md px-2 text-left outline-none transition-colors duration-(--dur-fast) ease-vireo focus-visible:ring-2 focus-visible:ring-ring',
                    active ? 'bg-brand-tint' : 'hover:bg-surface-2',
                  )}
                >
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-full"
                    style={{ backgroundColor: categoryTint(c.color, 18), color: iconColor(c.color) }}
                  >
                    <CategoryIcon icon={c.icon} size={17} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">{c.name}</span>
                  <span className="tabular text-caption text-text-3">{c.count}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-5 place-items-center rounded-xs border',
                      active ? 'border-brand bg-brand text-on-brand' : 'border-border-strong',
                    )}
                  >
                    {active && <Check className="size-3.5" strokeWidth={2.5} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}

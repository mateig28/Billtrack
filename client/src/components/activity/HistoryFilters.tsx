import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Chip } from '@/components/ui/chip';
import { cn } from '@/lib/utils';
import type { FilterCategory } from './CategoryFilterSheet';
import { paymentLabel, SOURCE_LABELS } from './shared';

export interface Filters {
  query: string;
  type: 'all' | 'income' | 'expense';
  pay: 'all' | 'card' | 'cash';
  sources: string[];
}

export const NO_FILTERS: Filters = { query: '', type: 'all', pay: 'all', sources: [] };

const TYPES: { value: Filters['type']; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'income', label: 'Money in' },
  { value: 'expense', label: 'Money out' },
];

interface Props {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  onClear: () => void;
  active: boolean;
  /** Category ids picked in the sheet, and the ones that can be. */
  picked: string[];
  categories: FilterCategory[];
  onPickCategories: () => void;
  sources: string[];
}

/** Search box and one scrolling row of filters. */
export function HistoryFilters({ filters, onChange, onClear, active, picked, categories, onPickCategories, sources }: Props) {
  const categoryLabel = picked.length === 0 ? 'Categories' : ((picked.length === 1 && categories.find((c) => c.id === picked[0])?.name) || `Categories · ${picked.length}`);
  const toggleSource = (s: string) => onChange({ sources: filters.sources.includes(s) ? filters.sources.filter((x) => x !== s) : [...filters.sources, s] });

  return (
    <div className="flex flex-col gap-2.5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-text-3" strokeWidth={1.75} aria-hidden="true" />
        <input
          type="search"
          value={filters.query}
          onChange={(e) => onChange({ query: e.target.value })}
          placeholder="Search your whole history"
          aria-label="Search transactions"
          className="h-11 w-full rounded-md border border-border bg-surface-2 pr-11 pl-10 text-base text-text outline-none transition-colors placeholder:text-text-3 hover:border-border-strong focus-visible:border-brand-soft focus-visible:bg-surface focus-visible:ring-1 focus-visible:ring-brand-soft [&::-webkit-search-cancel-button]:hidden"
        />
        {filters.query && (
          <button
            type="button"
            onClick={() => onChange({ query: '' })}
            aria-label="Clear search"
            className="absolute top-0 right-0 grid size-11 place-items-center rounded-md text-text-3 outline-none hover:text-text focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Filters">
        {active && (
          <Chip onClick={onClear} icon={<X strokeWidth={1.75} aria-hidden="true" />}>
            Clear
          </Chip>
        )}
        {TYPES.map((o) => (
          <Chip key={o.value} selected={filters.type === o.value} onClick={() => onChange({ type: o.value })}>
            {o.label}
          </Chip>
        ))}
        <span className="w-px shrink-0 self-stretch bg-border" aria-hidden="true" />
        <Chip
          selected={picked.length > 0}
          className={cn(picked.length > 0 && 'order-first')}
          onClick={onPickCategories}
          icon={<SlidersHorizontal strokeWidth={1.75} aria-hidden="true" />}
          aria-haspopup="dialog"
        >
          {categoryLabel}
        </Chip>
        {(['card', 'cash'] as const).map((p) => (
          <Chip key={p} selected={filters.pay === p} onClick={() => onChange({ pay: filters.pay === p ? 'all' : p })}>
            {paymentLabel(p)}
          </Chip>
        ))}
        {sources.length > 1 &&
          sources.map((s) => (
            <Chip key={s} selected={filters.sources.includes(s)} onClick={() => toggleSource(s)}>
              {SOURCE_LABELS[s] ?? s}
            </Chip>
          ))}
      </div>
    </div>
  );
}

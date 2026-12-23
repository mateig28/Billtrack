import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { Chip } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const QUICK_CURRENCIES = ['EUR', 'USD', 'GBP', 'RON', 'CHF', 'PLN'] as const;

interface CurrencyOption {
  code: string;
  name: string;
}

let allCurrencies: CurrencyOption[] | null = null;

/** Every ISO currency the browser knows, with an English name, sorted by name. */
function getAllCurrencies(): CurrencyOption[] {
  if (allCurrencies) return allCurrencies;
  let codes: string[] = [...QUICK_CURRENCIES];
  try {
    codes = Intl.supportedValuesOf('currency');
  } catch {
    /* very old browser: quick list only */
  }
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(['en'], { type: 'currency' });
  } catch {
    names = null;
  }
  allCurrencies = codes
    .map((code) => ({ code, name: names?.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return allCurrencies;
}

export function currencyName(code: string): string {
  return getAllCurrencies().find((c) => c.code === code)?.name ?? code;
}

interface CurrencyPickerProps {
  value: string;
  onChange: (code: string) => void;
  labelledBy: string;
}

export function CurrencyPicker({ value, onChange, labelledBy }: CurrencyPickerProps) {
  const [query, setQuery] = useState('');
  const all = useMemo(() => getAllCurrencies(), []);
  const q = query.trim().toLowerCase();
  const results = useMemo(
    () => (q ? all.filter((c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)).slice(0, 60) : []),
    [all, q],
  );
  const quick: string[] = [...QUICK_CURRENCIES];
  if (!quick.includes(value)) quick.push(value);

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
        {quick.map((code) => (
          <Chip key={code} selected={value === code} onClick={() => onChange(code)} className="h-11 px-4 text-sm">
            {code}
          </Chip>
        ))}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-3" aria-hidden="true" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search all currencies"
          aria-label="Search all currencies"
          className="pl-10"
          autoComplete="off"
        />
      </div>

      {q && (
        <div className="max-h-56 overflow-y-auto rounded-md border border-border bg-surface" role="listbox" aria-label="Currencies">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-text-3">No currency matches “{query.trim()}”.</p>
          ) : (
            results.map((c) => {
              const active = c.code === value;
              return (
                <button
                  key={c.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(c.code);
                    setQuery('');
                  }}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm outline-none transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:bg-surface-2',
                    active ? 'text-brand-soft' : 'text-text',
                  )}
                >
                  <span className="w-10 shrink-0 font-medium text-text-2">{c.code}</span>
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  {active && <Check className="size-4 shrink-0" aria-hidden="true" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

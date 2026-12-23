import { useMemo, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const POPULAR = ['EUR', 'USD', 'GBP', 'RON', 'CHF', 'PLN'];

interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
}

function buildOptions(): CurrencyOption[] {
  let codes: string[] = POPULAR;
  try {
    codes = Intl.supportedValuesOf('currency');
  } catch {
    /* very old browser: popular list only */
  }
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(['en'], { type: 'currency' });
  } catch {
    names = null;
  }
  const symbolOf = (code: string) => {
    try {
      return (
        new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' })
          .formatToParts(0)
          .find((p) => p.type === 'currency')?.value ?? code
      );
    } catch {
      return code;
    }
  };
  return codes.map((code) => ({ code, name: names?.of(code) ?? code, symbol: symbolOf(code) }));
}

function currencyName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'currency' }).of(code) ?? code;
  } catch {
    return code;
  }
}

interface CurrencyPickerProps {
  id?: string;
  value: string;
  onChange: (code: string) => void;
}

/** Button that opens a searchable sheet of every currency the browser knows. */
export function CurrencyPicker({ id, value, onChange }: CurrencyPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const options = useMemo(() => buildOptions(), []);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter((o) => o.code.toLowerCase().includes(q) || o.name.toLowerCase().includes(q))
    : options;
  const popular = q ? [] : POPULAR.map((c) => options.find((o) => o.code === c)).filter((o): o is CurrencyOption => !!o);
  const rest = q ? filtered : filtered.filter((o) => !POPULAR.includes(o.code));

  const pick = (code: string) => {
    onChange(code);
    setOpen(false);
    setQuery('');
  };

  const row = (o: CurrencyOption) => {
    const selected = o.code === value;
    return (
      <li key={o.code}>
        <button
          type="button"
          onClick={() => pick(o.code)}
          className={cn(
            'flex h-12 w-full items-center gap-3 rounded-md px-3 text-left text-sm outline-none transition-colors hover:bg-surface-3 focus-visible:bg-surface-3',
            selected && 'bg-brand-tint',
          )}
        >
          <span className="tabular w-10 shrink-0 font-semibold text-text">{o.code}</span>
          <span className="min-w-0 flex-1 truncate text-text-2">{o.name}</span>
          <span className="shrink-0 text-text-3">{o.symbol}</span>
          {selected && <Check className="size-4 shrink-0 text-brand-soft" aria-hidden="true" />}
        </button>
      </li>
    );
  };

  return (
    <>
      <button
        id={id}
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-md border border-border bg-surface-2 px-3.5 text-left text-base text-text outline-none transition-colors hover:border-border-strong focus-visible:border-brand-soft"
        aria-haspopup="dialog"
      >
        <span className="truncate">
          <span className="font-semibold">{value}</span>
          <span className="text-text-2"> · {currencyName(value)}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-text-3" aria-hidden="true" />
      </button>

      <Sheet open={open} onOpenChange={setOpen} title="Pick your currency" description="Every amount in Vireo shows in this.">
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-3" aria-hidden="true" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search: euro, USD, yen…"
              aria-label="Search currencies"
              className="pl-10"
            />
          </div>
          <div className="max-h-[50vh] overflow-y-auto">
            {popular.length > 0 && (
              <>
                <p className="label-caps px-3 pt-1 pb-2">Popular</p>
                <ul className="flex flex-col">{popular.map(row)}</ul>
                <p className="label-caps px-3 pt-4 pb-2">All currencies</p>
              </>
            )}
            {rest.length ? (
              <ul className="flex flex-col">{rest.map(row)}</ul>
            ) : (
              <p className="px-3 py-6 text-center text-sm text-text-3">No currency matches “{query}”.</p>
            )}
          </div>
        </div>
      </Sheet>
    </>
  );
}

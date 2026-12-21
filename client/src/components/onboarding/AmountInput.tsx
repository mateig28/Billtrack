import { currencySymbol } from '@/lib/format';
import { cn } from '@/lib/utils';

interface AmountInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  currency: string;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  size?: 'md' | 'lg';
  autoFocus?: boolean;
}

/** Decimal amount field with the currency symbol as a prefix. Keeps the raw string; parse with parseAmount(). */
export function AmountInput({ id, value, onChange, currency, placeholder = '0', invalid, describedBy, size = 'md', autoFocus }: AmountInputProps) {
  const symbol = currencySymbol(currency);
  return (
    <div
      className={cn(
        'flex w-full items-center gap-2 rounded-md border border-border bg-surface-2 px-3.5 transition-[border-color,background-color] duration-(--dur-fast) ease-vireo hover:border-border-strong focus-within:border-brand-soft focus-within:bg-surface',
        size === 'lg' ? 'h-16' : 'h-11',
        invalid && 'border-negative hover:border-negative',
      )}
    >
      <span className={cn('shrink-0 text-text-3', size === 'lg' ? 'font-display text-2xl' : 'text-base')} aria-hidden="true">
        {symbol}
      </span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
        className={cn(
          'tabular h-full w-full min-w-0 rounded-none border-0 bg-transparent p-0 shadow-none focus:shadow-none text-text outline-none placeholder:text-text-3 focus-visible:outline-none',
          size === 'lg' ? 'font-display text-3xl' : 'text-base',
        )}
      />
      <span className="shrink-0 text-caption font-medium text-text-3">{currency}</span>
    </div>
  );
}

/** "1.234,5" / "1234.50" → number; '' → null; garbage → NaN. */
export function parseAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Treat the last separator as the decimal point; drop the others (thousands separators).
  const lastSep = Math.max(trimmed.lastIndexOf('.'), trimmed.lastIndexOf(','));
  const normalized =
    lastSep === -1
      ? trimmed
      : trimmed.slice(0, lastSep).replace(/[.,]/g, '') + '.' + trimmed.slice(lastSep + 1).replace(/[.,]/g, '');
  const n = Number(normalized);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

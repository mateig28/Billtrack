import { forwardRef, type ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { currencySymbol } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Amount input with the user's currency symbol as a prefix. Value stays a string; parse with `parseAmount`. */
export const MoneyInput = forwardRef<HTMLInputElement, Omit<ComponentProps<'input'>, 'type'> & { large?: boolean }>(
  function MoneyInput({ className, large, ...props }, ref) {
    return (
      <div className="relative">
        <span
          className={cn(
            'pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-text-3',
            large ? 'font-display-tight text-xl' : 'text-base',
          )}
          aria-hidden="true"
        >
          {currencySymbol()}
        </span>
        <Input
          ref={ref}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          className={cn('tabular pl-8', large && 'h-14 pl-9 font-display-tight text-2xl', className)}
          {...props}
        />
      </div>
    );
  },
);

/** "12,50" / "12.5" → 12.5. Returns NaN when it isn't a number. */
export function parseAmount(raw: string): number {
  const clean = raw.replace(/\s/g, '').replace(',', '.');
  if (!/^\d*\.?\d{0,2}$/.test(clean) || clean === '' || clean === '.') return NaN;
  return Number(clean);
}

import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/format';
import { useCountUp } from '@/hooks/use-count-up';

type MoneyKind = 'income' | 'expense' | 'neutral' | 'savings';

interface MoneyProps {
  amount: number;
  currency?: string;
  /** income → +, positive color · expense → −, text color (never red) · neutral → as is */
  kind?: MoneyKind;
  decimals?: 0 | 2;
  countUp?: boolean;
  /** Large hero-number style (sans-serif, semibold, tabular). */
  display?: boolean;
  /** Use --negative (only for genuinely bad states: over budget, projected below zero). */
  warn?: boolean;
  className?: string;
}

export function Money({ amount, currency, kind = 'neutral', decimals = 2, countUp = false, display = false, warn = false, className }: MoneyProps) {
  const animated = useCountUp(Math.abs(amount), { enabled: countUp });
  const shown = countUp ? animated : Math.abs(amount);

  const sign = kind === 'income' ? '+' : kind === 'expense' ? '−' : amount < 0 ? '−' : '';
  const text = sign + formatMoney(shown, currency, { decimals });

  return (
    <span
      data-money
      className={cn(
        'tabular whitespace-nowrap',
        display && 'font-numeric',
        kind === 'income' && 'text-positive',
        kind === 'expense' && 'text-text',
        kind === 'savings' && 'text-brand-soft',
        warn && 'text-negative',
        className,
      )}
      aria-label={sign + formatMoney(Math.abs(amount), currency, { decimals })}
    >
      {text}
    </span>
  );
}

import { Check, PiggyBank } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/format';
import { suggestBudgets } from '@/lib/personalize';
import { toggle, type StepProps } from './answers';
import { OptionCard } from './OptionCard';
import { STRUGGLES } from './options';

/** Up to two money struggles, with matching budgets on offer. */
export function StrugglesStep({ answers, set, income }: Omit<StepProps, 'errors'> & { income: number }) {
  const budgets = suggestBudgets(answers.struggles, income);
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Biggest money struggle" className="flex flex-col gap-2">
        {STRUGGLES.map((o) => {
          const selected = answers.struggles.includes(o.value);
          return (
            <OptionCard key={o.value} multi {...o} selected={selected} disabled={!selected && answers.struggles.length >= 2} onSelect={() => set({ struggles: toggle(answers.struggles, o.value), budgets: false })} />
          );
        })}
      </div>
      {budgets.length > 0 && (
        <div className="flex flex-col gap-3 rounded-lg border border-brand-soft/40 bg-brand-tint p-4">
          <p className="text-sm text-text">
            Want a limit to go with that?{' '}
            {budgets.map((b, i) => (
              <span key={b.category}>
                {i > 0 && (i === budgets.length - 1 ? ' and ' : ', ')}
                {b.category} <span className="tabular font-semibold">{formatMoney(b.amount, answers.currency, { decimals: 0 })}</span>
              </span>
            ))}{' '}
            a month, based on what comes in.
          </p>
          <Button type="button" variant={answers.budgets ? 'primary' : 'secondary'} aria-pressed={answers.budgets} className="self-start" onClick={() => set({ budgets: !answers.budgets })}>
            {answers.budgets ? <Check /> : <PiggyBank />} {answers.budgets ? 'Budgets added' : budgets.length === 1 ? 'Set this budget' : 'Set these budgets'}
          </Button>
        </div>
      )}
    </div>
  );
}

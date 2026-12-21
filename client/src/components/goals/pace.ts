import { formatDate, formatMoney } from '@/lib/format';
import type { Goal } from './types';

function monthsBetween(from: Date, to: Date) {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

/** Round a monthly amount up to something you'd actually set aside: €5 steps (€1 below €20). */
function friendly(n: number) {
  if (n <= 20) return Math.ceil(n);
  return Math.ceil(n / 5) * 5;
}

/**
 * A gentle hint on how to reach the goal, e.g. "€65/month gets you there by Jun 2027".
 * With no deadline we suggest a 6-month pace.
 */
export function paceHint(goal: Goal, now = new Date()): string {
  const left = goal.targetAmount - goal.currentAmount;
  if (left <= 0) return 'Fully funded. Treat yourself, you earned it.';

  if (goal.deadline) {
    const deadline = new Date(goal.deadline);
    const months = monthsBetween(now, deadline);
    if (deadline.getTime() < now.getTime()) {
      return `The deadline passed — ${formatMoney(left, undefined, { decimals: 0 })} to go. Pick a new date?`;
    }
    if (months < 1) {
      return `${formatMoney(left, undefined, { decimals: 0 })} to go before ${formatDate(deadline, { day: 'numeric', month: 'short' })}. Sprint time.`;
    }
    const perMonth = friendly(left / months);
    return `${formatMoney(perMonth, undefined, { decimals: 0 })}/month gets you there by ${formatDate(deadline, { month: 'short', year: 'numeric' })}.`;
  }

  const perMonth = friendly(left / 6);
  const months = Math.max(1, Math.ceil(left / perMonth));
  const eta = new Date(now.getFullYear(), now.getMonth() + months, 1);
  return `${formatMoney(perMonth, undefined, { decimals: 0 })}/month gets you there by ${formatDate(eta, { month: 'short', year: 'numeric' })}.`;
}

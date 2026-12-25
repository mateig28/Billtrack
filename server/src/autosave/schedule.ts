// Set-asides that haven't happened yet but will, for the calendar and the forecast.
import { prisma } from '../db';
import { atNoon, todayUtcNoon } from '../lib/dates';
import { occurrencesUntil } from '../recurring/engine';
import { planSetAsides, type RuleConfig, type RuleType, type SetAside } from './plan';
import { usedThisMonth } from './run';

/**
 * Future fixed and percentage set-asides tied to repeating income, between `from` and `to` (inclusive, after today).
 * Estimates: monthly caps apply, the safety buffer is only checked when the money actually arrives.
 */
export async function scheduledSetAsides(userId: string, from: Date, to: Date, now = new Date()): Promise<SetAside[]> {
  const rules = await prisma.autoRule.findMany({ where: { userId, active: true, type: { in: ['payday_percent', 'payday_fixed'] } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  if (!rules.length) return [];
  const [goals, incomeRules, used] = await Promise.all([
    prisma.savingGoal.findMany({ where: { userId, isCompleted: false }, select: { id: true, name: true } }),
    prisma.recurringRule.findMany({ where: { userId, active: true, type: 'income' } }),
    usedThisMonth(userId, now),
  ]);
  const today = todayUtcNoon(now);
  const incomes = incomeRules.flatMap((r) =>
    occurrencesUntil(r, atNoon(to))
      .filter((date) => date > today)
      .map((date) => ({ id: r.id, date, amount: r.amount })),
  );
  const names = new Map(goals.map((g) => [g.id, g.name]));
  return planSetAsides(
    rules
      .filter((r) => r.goalId && names.has(r.goalId))
      .map((r) => ({
        type: r.type as RuleType,
        config: r.config as unknown as RuleConfig,
        capMonthly: r.capMonthly,
        name: `Auto-save → ${names.get(r.goalId!)}`,
        usedThisMonth: used.get(r.id) ?? 0,
      })),
    incomes,
    now,
  ).filter((s) => s.date >= atNoon(from));
}

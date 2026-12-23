import { prisma } from '../db';

/** Buying a finished goal records an expense whose note starts like this. */
export const GOAL_PURCHASE = 'Goal completed: ';
export const goalPurchases = { type: 'expense', isPending: false, note: { startsWith: GOAL_PURCHASE } };

/**
 * A goal purchase is paid from savings as far as savings go; anything beyond that came out of everyday money.
 * `savings` is what's left in the pot, `covered` is how much of the purchases the pot paid for.
 */
export function splitSavings(deposits: number, purchases: number): { savings: number; covered: number } {
  const covered = Math.min(deposits, purchases);
  return { savings: deposits - covered, covered };
}

export interface GoalLike {
  id: string;
  targetAmount: number;
}

/** Deposits marked for a goal count for that goal first; the rest of the pot fills goals in the order given. */
export function fillGoals<G extends GoalLike>(goals: G[], deposits: { amount: number; goalId: string | null }[], purchases: number) {
  let pool = splitSavings(deposits.reduce((sum, d) => sum + d.amount, 0), purchases).savings;

  const earmarked = new Map<string, number>();
  for (const g of goals) {
    const tagged = deposits.filter((d) => d.goalId === g.id).reduce((sum, d) => sum + d.amount, 0);
    const take = Math.min(tagged, g.targetAmount, pool);
    earmarked.set(g.id, take);
    pool -= take;
  }

  return goals.map((goal) => {
    const base = earmarked.get(goal.id) ?? 0;
    const extra = Math.min(pool, goal.targetAmount - base);
    pool -= extra;
    // Cents only: summed deposits like 0.1 + 0.2 must still reach a target of 0.3.
    const currentAmount = Math.round((base + extra) * 100) / 100;
    // 99.6% is not "fully funded" yet.
    const percent = goal.targetAmount > 0 ? (currentAmount / goal.targetAmount) * 100 : 0;
    const progressPercent = percent >= 100 ? 100 : Math.min(99, Math.round(percent));
    return { ...goal, currentAmount, progressPercent };
  });
}

/** Active goals, most important first, with how far savings get each of them. */
export async function calculateGoalProgress(userId: string) {
  const [deposits, goals, bought] = await Promise.all([
    prisma.savingsDeposit.findMany({ where: { userId }, select: { amount: true, goalId: true } }),
    prisma.savingGoal.findMany({ where: { userId, isCompleted: false }, orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }] }),
    prisma.transaction.aggregate({ where: { userId, ...goalPurchases }, _sum: { amount: true } }),
  ]);
  return fillGoals(goals, deposits, bought._sum.amount ?? 0);
}

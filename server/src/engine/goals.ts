import { prisma } from '../db';

/**
 * Active goals with progress from the savings pool: deposits marked for a goal count for that goal first,
 * the rest of the pool fills goals in priority order.
 */
export async function calculateGoalProgress(userId: string) {
  const [deposits, goals, completed] = await Promise.all([
    prisma.savingsDeposit.findMany({ where: { userId }, select: { amount: true, goalId: true } }),
    prisma.savingGoal.findMany({ where: { userId, isCompleted: false }, orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }] }),
    prisma.savingGoal.findMany({ where: { userId, isCompleted: true }, select: { targetAmount: true } }),
  ]);
  const totalDeposits = deposits.reduce((sum, d) => sum + d.amount, 0);
  let pool = Math.max(0, totalDeposits - completed.reduce((sum, g) => sum + g.targetAmount, 0));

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
    const currentAmount = base + extra;
    const progressPercent = goal.targetAmount > 0 ? Math.min(100, Math.round((currentAmount / goal.targetAmount) * 100)) : 0;
    return { ...goal, currentAmount, progressPercent };
  });
}

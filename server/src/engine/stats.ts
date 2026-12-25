import { prisma } from '../db';
import { buildMonthlyStats, round2, typicalMonth, type MonthStat } from './math';

/** Income, expenses, net and per-category totals for the last `months` calendar months (current one included). */
export async function getMonthlyStats(userId: string, months = 6, now = new Date()): Promise<MonthStat[]> {
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  const rows = await prisma.transaction.findMany({
    where: { userId, isPending: false, date: { gte: from } },
    select: { date: true, type: true, amount: true, category: { select: { name: true } } },
  });
  return buildMonthlyStats(rows.map((r) => ({ ...r, category: r.category.name })), months, now);
}

/** What a typical month looks like. `net` is what gets saved (savings deposits are part of it, not a cost). */
export async function getTypicalMonth(userId: string, declaredIncome: number | null = null) {
  return typicalMonth(await getMonthlyStats(userId, 4), declaredIncome);
}

/** Everything the user has right now, spendable and set aside together. */
export async function getMoneyOnHand(userId: string): Promise<number> {
  const totals = await prisma.transaction.groupBy({ by: ['type'], where: { userId, isPending: false }, _sum: { amount: true } });
  const sum = (type: string) => totals.find((t) => t.type === type)?._sum.amount ?? 0;
  return round2(Math.max(0, sum('income') + sum('transfer_in') - sum('expense') - sum('transfer_out')));
}

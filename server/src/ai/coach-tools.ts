// The only way the coach sees the user's money: small read-only lookups that return aggregates.
// Never usernames, never raw account data.
import { tool } from 'ai';
import { z } from 'zod';
import { prisma } from '../db';
import { calculateGoalProgress } from '../engine/goals';
import { projectSavings, round2 } from '../engine/math';
import { getMoneyOnHand, getMonthlyStats } from '../engine/stats';
import { monthlyAmount } from '../recurring/engine';

const periodSchema = z
  .string()
  .describe('"this_month", "last_month", "last_3_months", "last_6_months" or one month as "YYYY-MM"');

export function periodRange(period: string, now = new Date()): { from: Date; to: Date; label: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const at = (year: number, month: number) => new Date(Date.UTC(year, month, 1));
  const exact = /^(\d{4})-(\d{2})$/.exec(period);
  if (exact) return { from: at(+exact[1], +exact[2] - 1), to: at(+exact[1], +exact[2]), label: period };
  if (period === 'last_month') return { from: at(y, m - 1), to: at(y, m), label: 'last month' };
  if (period === 'last_3_months') return { from: at(y, m - 2), to: at(y, m + 1), label: 'the last 3 months (current one included)' };
  if (period === 'last_6_months') return { from: at(y, m - 5), to: at(y, m + 1), label: 'the last 6 months (current one included)' };
  return { from: at(y, m), to: at(y, m + 1), label: 'this month so far' };
}

const expensesIn = (userId: string, from: Date, to: Date) =>
  prisma.transaction.findMany({
    where: { userId, type: 'expense', isPending: false, date: { gte: from, lt: to } },
    select: { amount: true, merchant: true, note: true, date: true, category: { select: { name: true } } },
  });

function topTotals(rows: { key: string; amount: number }[], limit: number) {
  const map = new Map<string, { total: number; count: number }>();
  for (const r of rows) {
    const e = map.get(r.key) ?? { total: 0, count: 0 };
    map.set(r.key, { total: e.total + r.amount, count: e.count + 1 });
  }
  return [...map]
    .map(([name, v]) => ({ name, total: round2(v.total), count: v.count }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

export function coachTools(userId: string) {
  return {
    get_spending_summary: tool({
      description: 'Total spent in a period, grouped by category or merchant, plus the biggest single purchases.',
      inputSchema: z.object({ period: periodSchema, group_by: z.enum(['category', 'merchant']) }),
      execute: async ({ period, group_by }) => {
        const { from, to, label } = periodRange(period);
        const rows = await expensesIn(userId, from, to);
        return {
          period: label,
          total_spent: round2(rows.reduce((s, r) => s + r.amount, 0)),
          groups: topTotals(rows.map((r) => ({ key: group_by === 'category' ? r.category.name : r.merchant || r.note || 'Unnamed', amount: r.amount })), 12),
          biggest: [...rows]
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 5)
            .map((r) => ({ what: r.note || r.merchant || r.category.name, amount: r.amount, category: r.category.name, date: r.date.toISOString().slice(0, 10) })),
        };
      },
    }),
    get_top_merchants: tool({
      description: 'Where the most money went in a period.',
      inputSchema: z.object({ period: periodSchema, limit: z.number().int().min(1).max(10) }),
      execute: async ({ period, limit }) => {
        const { from, to, label } = periodRange(period);
        const rows = await expensesIn(userId, from, to);
        return { period: label, merchants: topTotals(rows.filter((r) => r.merchant).map((r) => ({ key: r.merchant!, amount: r.amount })), limit) };
      },
    }),
    get_monthly_trend: tool({
      description: 'Money in, money out and what was left, month by month.',
      inputSchema: z.object({ months: z.number().int().min(1).max(12) }),
      execute: async ({ months }) =>
        (await getMonthlyStats(userId, months)).map((s) => ({ month: s.month, money_in: s.income, money_out: s.expenses, left_over: s.net, complete: s.full })),
    }),
    get_balance_and_forecast: tool({
      description: 'Money the user has right now, and planned or repeating money in and out over the next days.',
      inputSchema: z.object({ days: z.number().int().min(1).max(90) }),
      execute: async ({ days }) => {
        const until = new Date(Date.now() + days * 86_400_000);
        const [have, deposits, spentGoals, upcoming] = await Promise.all([
          getMoneyOnHand(userId),
          prisma.savingsDeposit.aggregate({ where: { userId }, _sum: { amount: true } }),
          prisma.savingGoal.aggregate({ where: { userId, isCompleted: true }, _sum: { targetAmount: true } }),
          prisma.recurringRule.findMany({ where: { userId, active: true, nextDate: { lte: until } }, select: { name: true, type: true, amount: true, nextDate: true } }),
        ]);
        return {
          money_now: have,
          of_which_set_aside_for_goals: round2(Math.max(0, (deposits._sum.amount ?? 0) - (spentGoals._sum.targetAmount ?? 0))),
          next_repeating: upcoming.map((r) => ({ name: r.name, type: r.type, amount: r.amount, date: r.nextDate.toISOString().slice(0, 10) })),
          note: 'Everyday spending is not included in this view.',
        };
      },
    }),
    get_goals: tool({
      description: 'Saving goals with what is saved so far.',
      inputSchema: z.object({}),
      execute: async () =>
        (await calculateGoalProgress(userId)).map((g) => ({
          name: g.name,
          target: g.targetAmount,
          saved: g.currentAmount,
          deadline: g.deadline?.toISOString().slice(0, 10) ?? null,
        })),
    }),
    get_recurring: tool({
      description: 'Repeating money in and out, including subscriptions.',
      inputSchema: z.object({}),
      execute: async () =>
        (await prisma.recurringRule.findMany({ where: { userId, active: true } })).map((r) => ({
          name: r.name,
          type: r.type,
          amount: r.amount,
          every: r.frequency,
          per_month: monthlyAmount(r),
          subscription: r.isSubscription,
        })),
    }),
    get_wishlist: tool({
      description: 'Things the user wants to buy and is thinking about.',
      inputSchema: z.object({}),
      execute: async () =>
        (await prisma.wishlistItem.findMany({ where: { userId } })).map((w) => ({ name: w.name, price: w.price, status: w.status })),
    }),
    simulate_savings: tool({
      description: 'What a monthly amount grows into. annual_return is a percentage from 0 to 8 and is only an assumption.',
      inputSchema: z.object({ monthly: z.number().min(0).max(100_000), years: z.number().int().min(1).max(30), annual_return: z.number().min(0).max(8) }),
      execute: async ({ monthly, years, annual_return }) => {
        const last = projectSavings({ monthly, years, annualReturn: annual_return / 100 }).at(-1)!;
        return { final_amount: last.total, put_in: last.contributed, growth: last.growth, assumed_annual_return_percent: annual_return };
      },
    }),
  };
}

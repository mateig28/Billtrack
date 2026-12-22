// The only way the coach sees the user's money: small read-only lookups that return aggregates.
// Never usernames, never raw account data.
import { tool } from 'ai';
import { z } from 'zod';
import { prisma } from '../db';
import { calculateGoalProgress } from '../engine/goals';
import { projectSavings, round2 } from '../engine/math';
import { loadForecast } from '../engine/context';
import { dayKey, lowestPoint } from '../engine/forecast';
import { getMonthlyStats } from '../engine/stats';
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
      description: 'Spendable money now, the expected balance over the next days (includes everyday spending), what is safe to spend before money next arrives, and planned or repeating items.',
      inputSchema: z.object({ days: z.number().int().min(1).max(90) }),
      execute: async ({ days }) => {
        const f = await loadForecast(userId);
        const window = f.points.slice(0, days + 1);
        const last = window[window.length - 1];
        return {
          spendable_now: f.balance,
          expected_balance: { date: last.date, amount: last.balance },
          lowest_expected: lowestPoint(window),
          safe_to_spend_before_next_money: f.safeToSpend,
          next_money_date: dayKey(f.nextIncomeDate),
          upcoming: f.events.filter((e) => dayKey(e.date) <= last.date).slice(0, 15).map((e) => ({ name: e.name, amount: e.amount, date: dayKey(e.date) })),
          note: 'Money set aside for goals is not counted as spendable.',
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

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
import { debtStatus, nextDue, remaining } from '../engine/shared';
import { friendBalances, openDebts, partyInfo } from '../social/service';
import { monthlyAmount } from '../recurring/engine';
import { loadCalendar } from '../calendar/load';

const periodSchema = z
  .string()
  .describe('"this_month", "last_month", "last_3_months", "last_6_months", "last_12_months", "all_time", one month as "YYYY-MM", or a range of months as "YYYY-MM..YYYY-MM"');

function periodRange(period: string, now = new Date()): { from: Date; to: Date; label: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const at = (year: number, month: number) => new Date(Date.UTC(year, month, 1));
  const range = /^(\d{4})-(\d{2})\.\.(\d{4})-(\d{2})$/.exec(period);
  if (range) return { from: at(+range[1], +range[2] - 1), to: at(+range[3], +range[4]), label: period };
  if (period === 'last_12_months') return { from: at(y, m - 11), to: at(y, m + 1), label: 'the last 12 months (current one included)' };
  if (period === 'all_time') return { from: at(2000, 0), to: at(y, m + 1), label: 'everything so far' };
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

/** Monthly averages for a run of months, so stretches of different length can be compared fairly. */
async function averages(userId: string, period: string, first: Date | null) {
  const { from, to } = periodRange(period);
  const now = new Date();
  // Months before the first transaction and after the current one hold nothing: they would only water down the average.
  const start = first && first > from ? new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1)) : from;
  const end = new Date(Math.min(to.getTime(), Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)));
  const months = Math.max(1, (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth());
  const [groups, categories] = await Promise.all([
    prisma.transaction.groupBy({ by: ['type', 'categoryId'], where: { userId, isPending: false, date: { gte: start, lt: end } }, _sum: { amount: true } }),
    prisma.category.findMany({ select: { id: true, name: true } }),
  ]);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const sum = (type: string) => groups.filter((g) => g.type === type).reduce((s, g) => s + (g._sum.amount ?? 0), 0);
  const [income, spent] = [sum('income'), sum('expense')];
  return {
    period,
    months,
    money_in_per_month: round2(income / months),
    money_out_per_month: round2(spent / months),
    left_over_percent: income > 0 ? Math.round(((income - spent) / income) * 100) : null,
    spending_per_month: Object.fromEntries(
      groups
        .filter((g) => g.type === 'expense')
        .map((g) => [names.get(g.categoryId) ?? 'Other', round2((g._sum.amount ?? 0) / months)] as const)
        .sort((a, b) => b[1] - a[1]),
    ),
  };
}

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
      inputSchema: z.object({ months: z.number().int().min(1).max(24) }),
      execute: async ({ months }) =>
        (await getMonthlyStats(userId, months)).map((s) => ({ month: s.month, money_in: s.income, money_out: s.expenses, left_over: s.net, complete: s.full })),
    }),
    compare_periods: tool({
      description: 'Two stretches of time side by side, as averages per month: this year against last year, first year of university against now, one month against the same month a year ago.',
      inputSchema: z.object({
        earlier: z.string().describe('"YYYY-MM" or "YYYY-MM..YYYY-MM"'),
        later: z.string().describe('"YYYY-MM" or "YYYY-MM..YYYY-MM"'),
      }),
      execute: async ({ earlier, later }) => {
        const first = await prisma.transaction.findFirst({ where: { userId, isPending: false }, orderBy: { date: 'asc' }, select: { date: true } });
        const [a, b] = await Promise.all([averages(userId, earlier, first?.date ?? null), averages(userId, later, first?.date ?? null)]);
        return { history_starts: first ? dayKey(first.date) : null, earlier: a, later: b };
      },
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
          expected_from_friends: f.expectedIn.map((e) => ({ name: e.name, amount: e.amount, date: dayKey(e.date) })),
          upcoming: f.events.filter((e) => dayKey(e.date) <= last.date).slice(0, 15).map((e) => ({ name: e.name, amount: e.amount, date: dayKey(e.date) })),
          note: 'Money set aside for goals is not counted as spendable.',
        };
      },
    }),
    get_goals: tool({
      description: 'Saving goals with what is saved so far, plus the ones already reached and when.',
      inputSchema: z.object({}),
      execute: async () => {
        const [active, reached] = await Promise.all([
          calculateGoalProgress(userId),
          prisma.savingGoal.findMany({ where: { userId, isCompleted: true }, orderBy: { completedAt: 'desc' }, take: 10 }),
        ]);
        return {
          active: active.map((g) => ({ name: g.name, target: g.targetAmount, saved: g.currentAmount, deadline: g.deadline ? dayKey(g.deadline) : null })),
          reached: reached.map((g) => ({ name: g.name, target: g.targetAmount, reached_on: g.completedAt ? dayKey(g.completedAt) : null })),
        };
      },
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
    get_friend_balances: tool({
      description: 'Who owes the user money and whom the user owes, per friend (net).',
      inputSchema: z.object({}),
      execute: async () => {
        const b = await friendBalances(userId);
        return { owed_to_you: b.owedToYou, you_owe: b.youOwe, people: b.people.map((p) => ({ name: p.name, they_owe_you: p.net > 0 ? p.net : 0, you_owe_them: p.net < 0 ? -p.net : 0 })) };
      },
    }),
    get_debts: tool({
      description: 'Open debts one by one: who, what for, how much is left, the due date and whether it is late.',
      inputSchema: z.object({ status: z.enum(['all', 'overdue']) }),
      execute: async ({ status }) => {
        const debts = await openDebts(userId);
        const names = await partyInfo(debts.map((d) => (d.creditor === userId ? d.debtor : d.creditor)));
        return debts
          .filter((d) => status === 'all' || debtStatus(d) === 'overdue')
          .slice(0, 30)
          .map((d) => ({
            with: names.get(d.creditor === userId ? d.debtor : d.creditor)?.name ?? 'Someone',
            direction: d.creditor === userId ? 'owes_you' : 'you_owe',
            left: remaining(d),
            reason: d.reason,
            due: nextDue(d)?.date ?? null,
            status: debtStatus(d),
          }));
      },
    }),
    get_challenges: tool({
      description: 'Saving challenges the user is in or has finished, with progress.',
      inputSchema: z.object({}),
      execute: async () =>
        (await prisma.challengeParticipant.findMany({ where: { userId, status: { in: ['active', 'won', 'lost'] } }, include: { challenge: true }, orderBy: { challenge: { startDate: 'desc' } }, take: 10 })).map((p) => ({
          title: p.challenge.title,
          status: p.status,
          progress_percent: p.progress,
          from: dayKey(p.challenge.startDate),
          to: dayKey(p.challenge.endDate),
        })),
    }),
    get_savings_rules: tool({
      description: 'Auto-save rules and what each has set aside in the last 3 months. The user creates or changes rules under Goals, Auto-save.',
      inputSchema: z.object({}),
      execute: async () => {
        const since = new Date(Date.now() - 92 * 86_400_000);
        const [rules, goals] = await Promise.all([
          prisma.autoRule.findMany({ where: { userId }, include: { runs: { where: { status: 'applied', createdAt: { gte: since } } } } }),
          prisma.savingGoal.findMany({ where: { userId }, select: { id: true, name: true } }),
        ]);
        return rules.map((r) => ({ type: r.type, settings: r.config, goal: goals.find((g) => g.id === r.goalId)?.name ?? null, active: r.active, set_aside_last_3_months: round2(r.runs.reduce((s, x) => s + x.amount, 0)) }));
      },
    }),
    get_calendar: tool({
      description: 'What happened or is due day by day between two dates: spending, bills, paydays, debt due dates, challenges, auto-saves. At most 45 days.',
      inputSchema: z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
      execute: async ({ from, to }) => {
        const start = new Date(`${from}T12:00:00Z`);
        const end = new Date(`${to}T12:00:00Z`);
        const span = (end.getTime() - start.getTime()) / 86_400_000;
        if (!(span >= 0 && span <= 45)) return { error: 'Ask for up to 45 days, starting before the end.' };
        const { days } = await loadCalendar(userId, start, end);
        return days.filter((d) => d.items.length).map((d) => ({ date: d.date, forecast_balance: d.balance, items: d.items.map((i) => ({ what: i.title, amount: i.amount, kind: i.marker })) }));
      },
    }),
    get_wishlist: tool({
      description: 'Things the user wants to buy: cooling down, skipped or bought, and when they were added.',
      inputSchema: z.object({}),
      execute: async () =>
        (await prisma.wishlistItem.findMany({ where: { userId } })).map((w) => ({ name: w.name, price: w.price, status: w.status, added: dayKey(w.createdAt) })),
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

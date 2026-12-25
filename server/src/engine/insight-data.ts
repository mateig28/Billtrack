// Gathers what the Home feed needs for one user and turns it into insights.
import { prisma } from '../db';
import { addDays, todayUtcNoon } from '../lib/dates';
import { readPreferences } from '../lib/preferences';
import { liveStatus } from '../lib/wish-status';
import { loadSubscriptions } from './context';
import { calculateGoalProgress } from './goals';
import { buildInsights, type Insight } from './insights';
import { DISCRETIONARY } from './math';
import { getMonthlyStats, getTypicalMonth } from './stats';
import { debtStatus, nextDue, remaining } from './shared';
import { openDebts, partyInfo } from '../social/service';

export async function loadInsights(userId: string): Promise<Insight[]> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const threeDaysAgo = addDays(todayUtcNoon(now), -3);

  const [user, typical, stats, history, spent, budgets, goals, subs, income, wishlist, lastImpulse, dismissals] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true, monthlyIncome: true, preferences: true } }),
    getTypicalMonth(userId),
    getMonthlyStats(userId, 1),
    loadYearAgo(userId, now),
    prisma.transaction.findMany({ where: { userId, type: 'expense', isPending: false, date: { gte: monthStart } }, select: { amount: true, date: true, category: { select: { name: true } } } }),
    prisma.monthlyBudget.findMany({ where: { userId, month: now.getUTCMonth() + 1, year: now.getUTCFullYear() }, include: { category: true } }),
    calculateGoalProgress(userId),
    loadSubscriptions(userId),
    prisma.transaction.findFirst({ where: { userId, type: 'income', isPending: false, date: { gte: threeDaysAgo, lte: now }, amount: { gte: 30 } }, orderBy: { date: 'desc' }, select: { amount: true, date: true, createdAt: true } }),
    prisma.wishlistItem.findMany({ where: { userId } }),
    prisma.transaction.findFirst({ where: { userId, type: 'expense', isPending: false, category: { name: { in: DISCRETIONARY.filter((c) => c !== 'Subscriptions') } } }, orderBy: { date: 'desc' }, select: { date: true } }),
    prisma.dismissal.findMany({ where: { userId }, select: { key: true } }),
  ]);

  const savedSinceIncome = income ? (await prisma.savingsDeposit.count({ where: { userId, date: { gte: income.date } } })) > 0 : false;
  const month = stats[stats.length - 1];
  const skipped = wishlist.filter((w) => w.status === 'skipped');

  const [debts, autoSaved] = await Promise.all([
    openDebts(userId),
    prisma.autoRuleRun.aggregate({ where: { userId, status: 'applied', createdAt: { gte: monthStart } }, _sum: { amount: true } }),
  ]);
  const late = debts.filter((x) => debtStatus(x, now) === 'overdue').sort((a, b) => remaining(b) - remaining(a))[0];
  const other = late && (late.creditor === userId ? late.debtor : late.creditor);
  const overdue = late
    ? {
        id: late.id,
        name: (await partyInfo([other!])).get(other!)?.name.split(' ')[0] ?? 'Someone',
        amount: nextDue(late)!.amount,
        days: Math.max(1, Math.round((todayUtcNoon(now).getTime() - new Date(`${nextDue(late)!.date}T12:00:00Z`).getTime()) / 86_400_000)),
        owedToYou: late.creditor === userId,
      }
    : null;

  return buildInsights(
    {
      overdue,
      autoSaved: autoSaved._sum.amount ?? 0,
      currency: user.currency,
      now,
      monthlyIncome: user.monthlyIncome ?? typical.income,
      monthlyNet: typical.net,
      spentThisMonth: spent.map((t) => ({ category: t.category.name, amount: t.amount, date: t.date })),
      typical: typical.estimate ? {} : typical.byCategory,
      budgets: budgets.map((b) => ({ category: b.category.name, limit: b.amount, spent: month.byCategory[b.category.name] ?? 0 })),
      goals: goals.map((g) => ({ id: g.id, name: g.name, target: g.targetAmount, saved: g.currentAmount, deadline: g.deadline })),
      newSubscriptions: subs.found.map((s) => ({ name: s.name, yearly: s.yearly })),
      priceIncreases: subs.increases,
      recentIncome: income ? { amount: income.amount, date: income.date } : null,
      savedSinceIncome,
      wishlist: {
        ready: wishlist.filter((w) => liveStatus(w, now) === 'ready').map((w) => ({ name: w.name, price: w.price })),
        savedTotal: skipped.reduce((s, w) => s + w.price, 0),
        savedCount: skipped.length,
      },
      yearAgo: history && yearAgoFrom(history, stats[stats.length - 1].byCategory),
      struggles: readPreferences(user.preferences)?.struggles,
      quietDays: lastImpulse ? Math.floor((now.getTime() - lastImpulse.date.getTime()) / 86_400_000) : null,
    },
    new Set(dismissals.map((d) => d.key)),
  );
}

const sumOf = (rows: { type: string; _sum: { amount: number | null } }[], type: string) => rows.filter((r) => r.type === type).reduce((s, r) => s + (r._sum.amount ?? 0), 0);

/** The same days last year, and how much of the income was kept in the last three full months, then and now. */
async function loadYearAgo(userId: string, now: Date) {
  const [y, m] = [now.getUTCFullYear(), now.getUTCMonth()];
  const start = new Date(Date.UTC(y - 1, m, 1));
  if (!(await prisma.transaction.findFirst({ where: { userId, isPending: false, date: { lt: new Date(Date.UTC(y - 1, m - 2, 1)) } }, select: { id: true } }))) return null;
  const flows = (gte: Date, lt: Date) => prisma.transaction.groupBy({ by: ['type'], where: { userId, isPending: false, date: { gte, lt } }, _sum: { amount: true } });
  const [spent, then, recent, categories] = await Promise.all([
    prisma.transaction.groupBy({ by: ['categoryId'], where: { userId, type: 'expense', isPending: false, date: { gte: start, lt: addDays(start, now.getUTCDate()) } }, _sum: { amount: true } }),
    flows(new Date(Date.UTC(y - 1, m - 3, 1)), start),
    flows(new Date(Date.UTC(y, m - 3, 1)), new Date(Date.UTC(y, m, 1))),
    prisma.category.findMany({ select: { id: true, name: true } }),
  ]);
  return { spent, then, recent, categories };
}

function yearAgoFrom(h: NonNullable<Awaited<ReturnType<typeof loadYearAgo>>>, thisMonth: Record<string, number>) {
  const byName = h.spent.map((s) => ({ name: h.categories.find((c) => c.id === s.categoryId)?.name ?? '', then: s._sum.amount ?? 0 }));
  const total = byName.reduce((s, c) => s + c.then, 0);
  const now = Object.values(thisMonth).reduce((s, n) => s + n, 0);
  const [top] = byName
    .filter((c) => DISCRETIONARY.includes(c.name))
    .map((c) => ({ ...c, now: thisMonth[c.name] ?? 0 }))
    // The category that moved most in the same direction as the total.
    .sort((a, b) => (now < total ? a.now - a.then - (b.now - b.then) : b.now - b.then - (a.now - a.then)));
  const rate = (rows: typeof h.then) => (sumOf(rows, 'income') > 0 ? 1 - sumOf(rows, 'expense') / sumOf(rows, 'income') : null);
  return { spent: total, topCategory: top && (now < total ? top.now < top.then : top.now > top.then) ? top : null, rateThen: rate(h.then), rateNow: rate(h.recent) };
}

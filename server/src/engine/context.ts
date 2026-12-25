// Loads what the planning math needs for one user.
import { prisma } from '../db';
import { addDays, atNoon, nextMonthlyDate, todayUtcNoon } from '../lib/dates';
import { scheduledSetAsides } from '../autosave';
import { openDebts } from '../social/service';
import { nextDue } from './shared';
import { merchantKey } from '../import/normalize';
import { materializeDueThrottled, occurrencesUntil } from '../recurring/engine';
import { dailyBaseline, projectBalance, lowestPoint, safeToSpend, HORIZON, type FlowEvent } from './forecast';
import { calculateGoalProgress, GOAL_PURCHASE, goalPurchases, splitSavings } from './goals';
import { round2 } from './math';
import { getTypicalMonth } from './stats';
import { detectSubscriptions, priceIncrease, type Charge } from './subscriptions';

/** The same "available" figure Home shows: money in, minus money out and money moved to savings. */
async function getAvailable(userId: string): Promise<number> {
  const [totals, deposits, bought] = await Promise.all([
    prisma.transaction.groupBy({ by: ['type'], where: { userId, isPending: false }, _sum: { amount: true } }),
    prisma.savingsDeposit.aggregate({ where: { userId }, _sum: { amount: true } }),
    // A goal purchase comes out of savings, so it isn't taken from the available money twice.
    prisma.transaction.aggregate({ where: { userId, ...goalPurchases }, _sum: { amount: true } }),
  ]);
  const sum = (type: string) => totals.find((t) => t.type === type)?._sum.amount ?? 0;
  const saved = deposits._sum.amount ?? 0;
  return round2(sum('income') + sum('transfer_in') - sum('transfer_out') - saved - sum('expense') + splitSavings(saved, bought._sum.amount ?? 0).covered);
}

/** The next 90 days: today's balance, known money in and out, and everyday spending. */
export async function loadForecast(userId: string, now = new Date()) {
  await materializeDueThrottled(userId);
  const today = todayUtcNoon(now);
  const end = addDays(today, HORIZON);
  const since = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 3, 1));

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true, monthlyIncome: true, payday: true, hourlyRate: true, cooldownHours: true } });
  const [balance, rules, pending, past, typical, goals, count, debts, setAsides] = await Promise.all([
    getAvailable(userId),
    prisma.recurringRule.findMany({ where: { userId, active: true } }),
    prisma.transaction.findMany({ where: { userId, isPending: true, date: { lte: end } }, select: { type: true, amount: true, date: true, note: true, merchant: true } }),
    prisma.transaction.findMany({
      where: {
        userId,
        isPending: false,
        date: { gte: since },
        recurringRuleId: null,
        source: { not: 'recurring' },
        OR: [{ note: null }, { NOT: { note: { startsWith: GOAL_PURCHASE } } }],
      },
      select: { date: true, type: true, amount: true, merchant: true, categoryId: true, category: { select: { name: true } } },
    }),
    getTypicalMonth(userId, user.monthlyIncome),
    calculateGoalProgress(userId),
    prisma.transaction.count({ where: { userId } }),
    openDebts(userId),
    scheduledSetAsides(userId, today, end, now),
  ]);

  const dated = debts.flatMap((d) => {
    const due = nextDue(d);
    if (!due || d.disputeNote) return [];
    const on = atNoon(new Date(due.date));
    return on > end ? [] : [{ debtor: d.debtor, reason: d.reason, amount: due.amount, date: on < today ? today : on }];
  });

  const events: FlowEvent[] = [
    ...rules.flatMap((r) =>
      occurrencesUntil(r, end)
        .filter((date) => date > today)
        .map((date): FlowEvent => ({ date, amount: r.type === 'income' ? r.amount : -r.amount, name: r.name, kind: r.type === 'income' ? 'income' : 'bill' })),
    ),
    ...pending.map((p): FlowEvent => ({ date: p.date < today ? today : p.date, amount: p.type === 'income' ? p.amount : -p.amount, name: p.note || p.merchant || 'Planned', kind: 'planned' })),
    // What they owe on a date leaves the balance; an overdue amount is taken as leaving today.
    ...dated.filter((d) => d.debtor === userId).map((d): FlowEvent => ({ date: d.date, amount: -d.amount, name: d.reason, kind: 'debt' })),
    ...setAsides.map((s): FlowEvent => ({ date: s.date, amount: -s.amount, name: s.name, kind: 'autosave' })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());

  // Older payments typed in by hand that a repeating rule now covers must not be counted twice.
  const ruleKeys = rules.map((r) => ({ ...r, key: merchantKey(r.merchant || r.name) }));
  const everyday = past.filter((t) => {
    const key = merchantKey(t.merchant || '');
    return !ruleKeys.some((r) => r.type === t.type && ((key && key === r.key) || (r.categoryId === t.categoryId && Math.abs(t.amount - r.amount) <= r.amount * 0.02)));
  });
  const base = dailyBaseline(everyday.map((t) => ({ date: t.date, type: t.type, amount: t.amount, category: t.category.name })), today);
  const points = projectBalance({ start: balance, today, events, dailySpend: base.dailySpend, dailyIncome: base.dailyIncome, sigma: base.sigma });
  const monthlyIncome = user.monthlyIncome ?? typical.income;
  const buffer = Math.round(monthlyIncome * 0.1);
  const nextIncomeDate = events.find((e) => e.kind === 'income' && e.date > today)?.date ?? nextMonthlyDate(user.payday ?? 1, addDays(today, 1));
  const daysToIncome = Math.max(1, Math.round((nextIncomeDate.getTime() - today.getTime()) / 86_400_000));
  const safe = safeToSpend(balance, events, nextIncomeDate, buffer);

  return {
    user,
    goals: goals.map((g) => ({ id: g.id, name: g.name, target: g.targetAmount, saved: g.currentAmount, remaining: round2(g.targetAmount - g.currentAmount), deadline: g.deadline })),
    monthlyIncome,
    monthlyNet: typical.net,
    today,
    balance,
    events,
    /** Money friends owe with a date on it: likely, so shown apart and not counted in the balance. */
    expectedIn: dated.filter((d) => d.debtor !== userId).map((d) => ({ date: d.date, amount: d.amount, name: d.reason })),
    points,
    buffer,
    lowest: lowestPoint(points),
    nextIncomeDate,
    daysToIncome,
    safeToSpend: safe,
    perDay: round2(safe / daysToIncome),
    dailySpend: base.dailySpend,
    dailyIncome: base.dailyIncome,
    enoughData: count > 0,
  };
}

export type Forecast = Awaited<ReturnType<typeof loadForecast>>;

/** Repeating charges found in the last 6 months, and price rises on the ones already tracked. */
export async function loadSubscriptions(userId: string, now = new Date()) {
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6, 1));
  const [rows, rules, dismissals] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, type: 'expense', isPending: false, date: { gte: since } },
      select: { id: true, amount: true, date: true, merchant: true, note: true, recurringRuleId: true, source: true, categoryId: true, category: { select: { name: true } } },
      orderBy: { date: 'asc' },
    }),
    prisma.recurringRule.findMany({ where: { userId, type: 'expense' }, select: { id: true, name: true, merchant: true, active: true, isSubscription: true } }),
    prisma.dismissal.findMany({ where: { userId, key: { startsWith: 'sub:' } }, select: { key: true } }),
  ]);

  const charges: (Charge & { ruleId: string | null })[] = rows.map((r) => ({
    id: r.id,
    key: merchantKey(r.merchant || r.note || ''),
    name: r.merchant || r.note || '',
    amount: r.amount,
    date: r.date,
    categoryId: r.categoryId,
    category: r.category.name,
    ruleId: r.recurringRuleId,
  }));
  const exclude = new Set<string>([
    ...dismissals.map((d) => d.key.slice(4)),
    ...rules.flatMap((r) => [r.merchant, r.name].filter(Boolean).map((v) => merchantKey(v!))),
    ...charges.filter((c) => c.ruleId).map((c) => c.key),
  ]);
  const found = detectSubscriptions(charges, exclude, now);

  const increases = rules
    .filter((r) => r.active && r.isSubscription)
    .flatMap((r) => {
      const keys = new Set([r.merchant, r.name].filter(Boolean).map((v) => merchantKey(v!)));
      const change = priceIncrease(charges.filter((c) => c.ruleId === r.id || keys.has(c.key)).map((c) => c.amount));
      return change ? [{ ruleId: r.id, name: r.name, ...change }] : [];
    });

  return { found, increases };
}

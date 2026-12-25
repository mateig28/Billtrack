// Everything the monthly PDF shows. Fetching and assembling are split, so the maths can be tested without a database.
// Money in, out and saved follow the Reports page (routes/analytics.ts /report): planned rows and transfers don't count,
// and a month still running is compared with the same days of the earlier months.
import { prisma } from '../db';
import { calculateGoalProgress } from '../engine/goals';
import { debtStatus, nextDue, remaining } from '../engine/shared';
import { round2 } from '../engine/math';
import { addDays, monthRange } from '../lib/dates';
import { openDebts, partyInfo } from '../social/service';

export interface Period {
  month: number;
  year: number;
}

type Range = { gte: Date; lt: Date };

/** A month up to and including `day` (all of it when the month is shorter). */
function partOfMonth(year: number, month: number, day: number): Range {
  const { gte, lt } = monthRange(year, month);
  const end = addDays(gte, day);
  return { gte, lt: end < lt ? end : lt };
}

export function comparisonRanges({ month, year }: Period, now: Date) {
  const isCurrent = year === now.getUTCFullYear() && month === now.getUTCMonth() + 1;
  const day = isCurrent ? now.getUTCDate() : 31;
  return {
    comparedToDay: isCurrent ? day : null,
    now: monthRange(year, month),
    prev: partOfMonth(year, month - 1, day),
    lastYear: partOfMonth(year - 1, month, day),
  };
}

export interface FlowRow {
  type: string;
  categoryId: string;
  _sum: { amount: number | null };
}

export interface RawReport {
  /** The viewer's id: debts and payments are read from their side. */
  userKey: string;
  period: Period;
  today: Date;
  user: { displayName: string | null; currency: string };
  firstDate: Date | null;
  flows: [FlowRow[], FlowRow[], FlowRow[]];
  saved: [number, number, number];
  categories: { id: string; name: string }[];
  budgets: { categoryId: string; amount: number }[];
  purchases: { amount: number; date: Date; merchant: string | null; note: string | null; categoryId: string }[];
  subscriptions: { name: string; amount: number; frequency: string; interval: number }[];
  subscriptionsCharged: number;
  skipped: { name: string; price: number }[];
  skippedEver: number;
  goals: { id: string; name: string; targetAmount: number; currentAmount: number; progressPercent: number }[];
  completedGoals: string[];
  goalDeposits: { goalId: string | null; amount: number }[];
  autoRuns: { amount: number; type: string; goalId: string | null }[];
  goalNames: { id: string; name: string }[];
  challenges: { title: string; status: string; progress: number }[];
  badges: string[];
  payments: { fromParty: string; toParty: string; amount: number; currency: string }[];
  debts: { creditor: string; debtor: string; amount: number; paid: number; forgiven: number; currency: string; reason: string; dueDate: Date | null; disputeNote: string | null; installments: unknown }[];
  names: Map<string, string>;
}

export interface Totals {
  income: number;
  expenses: number;
  savings: number;
}

export interface CategoryLine {
  name: string;
  total: number;
  prev: number;
  lastYear: number | null;
}

export interface ReportData {
  month: number;
  year: number;
  today: string;
  name: string;
  currency: string;
  comparedToDay: number | null;
  totals: Totals;
  net: number;
  prev: Totals;
  lastYear: Totals | null;
  categories: CategoryLine[];
  budgets: { name: string; amount: number; spent: number }[];
  purchases: { label: string; category: string; date: string; amount: number }[];
  subscriptions: { count: number; monthly: number; charged: number; top: { name: string; monthly: number }[] };
  impulse: { saved: number; items: { name: string; price: number }[]; count: number; savedEver: number };
  goals: { name: string; target: number; current: number; percent: number; addedThisMonth: number }[];
  completedGoals: string[];
  autoSave: { total: number; rules: { label: string; goal: string | null; total: number; runs: number }[] };
  challenges: { title: string; status: string; progress: number }[];
  badges: string[];
  friends: {
    settled: { name: string; received: number; paid: number; currency: string }[];
    open: { name: string; youOwe: boolean; amount: number; currency: string; reason: string; due: string | null; overdue: boolean }[];
    owedToYou: number;
    youOwe: number;
  };
}

const sum = (list: number[]) => round2(list.reduce((s, x) => s + x, 0));

const MONTHLY_FACTOR: Record<string, number> = { weekly: 52 / 12, monthly: 1, yearly: 1 / 12 };

const RULE_LABELS: Record<string, string> = {
  payday_percent: 'Payday percentage',
  payday_fixed: 'Payday set-aside',
  roundup: 'Round-ups',
  guilty_tax: 'Guilty-pleasure tax',
  sweep: 'Month-end sweep',
};

/** "no_spend_weekend" → "No spend weekend" */
export const humanize = (key: string) => {
  const words = key.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export function assembleReport(raw: RawReport): ReportData {
  const { period, today, user } = raw;
  const ranges = comparisonRanges(period, today);
  const category = new Map(raw.categories.map((c) => [c.id, c.name]));
  const totals = (i: 0 | 1 | 2): Totals => {
    const of = (type: string) => raw.flows[i].filter((r) => r.type === type).reduce((s, r) => s + (r._sum.amount ?? 0), 0);
    return { income: of('income'), expenses: of('expense'), savings: raw.saved[i] };
  };
  const spent = (i: 0 | 1 | 2, id: string) => raw.flows[i].find((r) => r.type === 'expense' && r.categoryId === id)?._sum.amount ?? 0;
  const hasLastYear = !!raw.firstDate && raw.firstDate < ranges.lastYear.lt;
  const current = totals(0);
  const categoryIds = [...new Set(raw.flows.flatMap((f, i) => (i === 2 && !hasLastYear ? [] : f.filter((r) => r.type === 'expense').map((r) => r.categoryId))))];

  const monthlyOf = (s: RawReport['subscriptions'][number]) => (s.amount * (MONTHLY_FACTOR[s.frequency] ?? 1)) / Math.max(1, s.interval);
  const goalName = new Map(raw.goalNames.map((g) => [g.id, g.name]));
  const rules = new Map<string, ReportData['autoSave']['rules'][number]>();
  for (const run of raw.autoRuns) {
    const key = `${run.type}|${run.goalId ?? ''}`;
    const line = rules.get(key) ?? { label: RULE_LABELS[run.type] ?? humanize(run.type), goal: run.goalId ? (goalName.get(run.goalId) ?? null) : null, total: 0, runs: 0 };
    rules.set(key, { ...line, total: round2(line.total + run.amount), runs: line.runs + 1 });
  }

  const me = raw.userKey;
  const nameOf = (party: string) => raw.names.get(party) ?? 'A friend';
  const settled = new Map<string, ReportData['friends']['settled'][number]>();
  for (const p of raw.payments) {
    const received = p.toParty === me;
    if (!received && p.fromParty !== me) continue;
    const other = received ? p.fromParty : p.toParty;
    const key = `${other}|${p.currency}`;
    const line = settled.get(key) ?? { name: nameOf(other), received: 0, paid: 0, currency: p.currency };
    if (received) line.received = round2(line.received + p.amount);
    else line.paid = round2(line.paid + p.amount);
    settled.set(key, line);
  }
  const open = raw.debts
    .filter((d) => (d.creditor === me || d.debtor === me) && remaining(d) > 0)
    .map((d) => {
      const youOwe = d.debtor === me;
      return { name: nameOf(youOwe ? d.creditor : d.debtor), youOwe, amount: remaining(d), currency: d.currency, reason: d.reason, due: nextDue(d)?.date ?? null, overdue: debtStatus(d, today) === 'overdue' };
    })
    // Dated ones first, soonest (so overdue) at the top.
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || b.amount - a.amount);

  return {
    month: period.month,
    year: period.year,
    today: today.toISOString().slice(0, 10),
    name: user.displayName?.trim() || 'there',
    currency: user.currency,
    comparedToDay: ranges.comparedToDay,
    totals: current,
    net: round2(current.income - current.expenses),
    prev: totals(1),
    lastYear: hasLastYear ? totals(2) : null,
    categories: categoryIds
      .map((id) => ({ name: category.get(id) ?? 'Unknown', total: spent(0, id), prev: spent(1, id), lastYear: hasLastYear ? spent(2, id) : null }))
      .sort((a, b) => b.total - a.total || b.prev - a.prev),
    budgets: raw.budgets
      .map((b) => ({ name: category.get(b.categoryId) ?? 'Unknown', amount: b.amount, spent: spent(0, b.categoryId) }))
      .sort((a, b) => b.spent / (b.amount || 1) - a.spent / (a.amount || 1)),
    purchases: raw.purchases.map((t) => {
      const name = category.get(t.categoryId) ?? 'Unknown';
      return { label: t.merchant?.trim() || t.note?.trim() || name, category: name, date: t.date.toISOString().slice(0, 10), amount: t.amount };
    }),
    subscriptions: {
      count: raw.subscriptions.length,
      monthly: sum(raw.subscriptions.map(monthlyOf)),
      charged: round2(raw.subscriptionsCharged),
      top: raw.subscriptions
        .map((s) => ({ name: s.name, monthly: round2(monthlyOf(s)) }))
        .sort((a, b) => b.monthly - a.monthly)
        .slice(0, 4),
    },
    impulse: {
      saved: sum(raw.skipped.map((s) => s.price)),
      items: [...raw.skipped].sort((a, b) => b.price - a.price).slice(0, 3),
      count: raw.skipped.length,
      savedEver: round2(raw.skippedEver),
    },
    goals: raw.goals.map((g) => ({
      name: g.name,
      target: g.targetAmount,
      current: g.currentAmount,
      percent: g.progressPercent,
      addedThisMonth: sum(raw.goalDeposits.filter((d) => d.goalId === g.id).map((d) => d.amount)),
    })),
    completedGoals: raw.completedGoals,
    autoSave: { total: sum(raw.autoRuns.map((r) => r.amount)), rules: [...rules.values()].sort((a, b) => b.total - a.total) },
    challenges: raw.challenges,
    badges: raw.badges.map(humanize),
    friends: {
      settled: [...settled.values()].sort((a, b) => b.received + b.paid - (a.received + a.paid)),
      open,
      owedToYou: sum(open.filter((d) => !d.youOwe && d.currency === user.currency).map((d) => d.amount)),
      youOwe: sum(open.filter((d) => d.youOwe && d.currency === user.currency).map((d) => d.amount)),
    },
  };
}

export async function loadReportData(userId: string, period: Period, today = new Date()): Promise<ReportData> {
  const ranges = comparisonRanges(period, today);
  const month = ranges.now;
  const flows = (date: Range) => prisma.transaction.groupBy({ by: ['type', 'categoryId'], where: { userId, date, isPending: false }, _sum: { amount: true } });
  const saved = async (date: Range) => (await prisma.savingsDeposit.aggregate({ where: { userId, date }, _sum: { amount: true } }))._sum.amount ?? 0;
  const spending = { userId, type: 'expense', isPending: false, date: month };
  const subscriptionRule = { userId, type: 'expense', isSubscription: true };

  const [money, activity, social] = await Promise.all([
    Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { displayName: true, currency: true } }),
      prisma.transaction.findFirst({ where: { userId, isPending: false }, orderBy: { date: 'asc' }, select: { date: true } }),
      Promise.all([flows(ranges.now), flows(ranges.prev), flows(ranges.lastYear)]),
      Promise.all([saved(ranges.now), saved(ranges.prev), saved(ranges.lastYear)]),
      prisma.category.findMany({ select: { id: true, name: true } }),
      prisma.monthlyBudget.findMany({ where: { userId, month: period.month, year: period.year }, select: { categoryId: true, amount: true } }),
      prisma.transaction.findMany({ where: spending, orderBy: [{ amount: 'desc' }, { date: 'asc' }], take: 5, select: { amount: true, date: true, merchant: true, note: true, categoryId: true } }),
      prisma.recurringRule.findMany({ where: { ...subscriptionRule, active: true }, select: { name: true, amount: true, frequency: true, interval: true } }),
      prisma.transaction.aggregate({ where: { ...spending, recurringRule: subscriptionRule }, _sum: { amount: true } }),
    ]),
    Promise.all([
      prisma.wishlistItem.findMany({ where: { userId, status: 'skipped', decidedAt: month }, select: { name: true, price: true } }),
      prisma.wishlistItem.aggregate({ where: { userId, status: 'skipped' }, _sum: { price: true } }),
      calculateGoalProgress(userId),
      prisma.savingGoal.findMany({ where: { userId }, select: { id: true, name: true, completedAt: true } }),
      prisma.savingsDeposit.findMany({ where: { userId, date: month }, select: { goalId: true, amount: true } }),
      prisma.autoRuleRun.findMany({ where: { userId, status: 'applied', createdAt: month }, select: { amount: true, rule: { select: { type: true, goalId: true } } } }),
      prisma.challengeParticipant.findMany({
        where: { userId, status: { in: ['active', 'won', 'lost'] }, challenge: { startDate: { lt: month.lt }, endDate: { gte: month.gte } } },
        select: { status: true, progress: true, challenge: { select: { title: true } } },
      }),
      prisma.badge.findMany({ where: { userId, unlockedAt: month }, orderBy: { unlockedAt: 'asc' }, select: { key: true } }),
    ]),
    Promise.all([
      prisma.payment.findMany({ where: { status: 'confirmed', confirmedAt: month, OR: [{ fromParty: userId }, { toParty: userId }] }, select: { fromParty: true, toParty: true, amount: true, currency: true } }),
      openDebts(userId),
    ]),
  ]);

  const [user, first, monthFlows, monthSaved, categories, budgets, purchases, subscriptions, charged] = money;
  const [skipped, skippedEver, goals, allGoals, goalDeposits, runs, participants, badges] = activity;
  const [payments, debts] = social;
  const parties = [...payments.flatMap((p) => [p.fromParty, p.toParty]), ...debts.flatMap((d) => [d.creditor, d.debtor])].filter((p) => p !== userId);
  const info = await partyInfo(parties);

  return assembleReport({
    userKey: userId,
    period,
    today,
    user,
    firstDate: first?.date ?? null,
    flows: monthFlows,
    saved: monthSaved,
    categories,
    budgets,
    purchases,
    subscriptions,
    subscriptionsCharged: charged._sum.amount ?? 0,
    skipped,
    skippedEver: skippedEver._sum.price ?? 0,
    goals,
    completedGoals: allGoals.filter((g) => g.completedAt && g.completedAt >= month.gte && g.completedAt < month.lt).map((g) => g.name),
    goalDeposits,
    autoRuns: runs.map((r) => ({ amount: r.amount, type: r.rule.type, goalId: r.rule.goalId })),
    goalNames: allGoals,
    challenges: participants.map((p) => ({ title: p.challenge.title, status: p.status, progress: p.progress })),
    badges: badges.map((b) => b.key),
    payments,
    debts,
    names: new Map([...info].map(([party, p]) => [party, p.name])),
  });
}

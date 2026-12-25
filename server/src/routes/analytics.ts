import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { monthQuery } from '../lib/fields';
import { addDays, monthRange } from '../lib/dates';
import { goalPurchases, splitSavings } from '../engine/goals';

const router = Router();

// GET /api/finance/balance — where the money is right now, all months together
// Available = money in − money out − money moved to savings; a goal bought from savings isn't taken off twice.
router.get(
  '/balance',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const [flows, deposits, purchases] = await Promise.all([
      prisma.transaction.groupBy({ by: ['type', 'paymentMethod', 'isPending'], where: { userId }, _sum: { amount: true } }),
      prisma.savingsDeposit.groupBy({ by: ['paymentMethod'], where: { userId }, _sum: { amount: true } }),
      prisma.transaction.groupBy({ by: ['paymentMethod'], where: { userId, ...goalPurchases }, _sum: { amount: true } }),
    ]);

    type Method = string | undefined;
    const flow = (type: string, isPending: boolean, method?: Method) =>
      flows.filter((f) => f.type === type && f.isPending === isPending && (!method || f.paymentMethod === method)).reduce((s, f) => s + (f._sum.amount ?? 0), 0);
    const by = (rows: { paymentMethod: string | null; _sum: { amount: number | null } }[], method?: Method) =>
      rows.filter((r) => !method || r.paymentMethod === method).reduce((s, r) => s + (r._sum.amount ?? 0), 0);

    const bought = by(purchases);
    const { savings, covered } = splitSavings(by(deposits), bought);
    const balance = (method?: Method) =>
      flow('income', false, method) + flow('transfer_in', false, method) - flow('transfer_out', false, method) - by(deposits, method) - flow('expense', false, method) + (bought > 0 ? (covered * by(purchases, method)) / bought : 0);

    res.json({
      totalIncome: flow('income', false),
      totalExpenses: flow('expense', false),
      totalDeposits: by(deposits),
      totalSavings: savings,
      completedGoalsAmount: covered,
      available: balance(),
      cashBalance: balance('cash'),
      cardBalance: balance('card'),
      pendingExpenses: flow('expense', true),
      pendingIncomes: flow('income', true),
    });
  }),
);

// GET /api/finance/summary?month=&year= — the month's totals, and spending by category for the donut
router.get(
  '/summary',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const q = parseOr400(monthQuery, req.query, res);
    if (!q) return;
    const userId = req.user!.userId;
    const date = monthRange(q.year, q.month);
    const [flows, deposits] = await Promise.all([
      prisma.transaction.groupBy({ by: ['type', 'categoryId'], where: { userId, date, isPending: false }, _sum: { amount: true } }),
      prisma.savingsDeposit.aggregate({ where: { userId, date }, _sum: { amount: true } }),
    ]);
    const expenses = flows.filter((f) => f.type === 'expense');
    const categories = new Map((await prisma.category.findMany({ where: { id: { in: expenses.map((e) => e.categoryId) } } })).map((c) => [c.id, c]));
    const sum = (type: string) => flows.filter((f) => f.type === type).reduce((s, f) => s + (f._sum.amount ?? 0), 0);

    const totalIncome = sum('income');
    const totalExpenses = sum('expense');
    const totalSavings = deposits._sum.amount ?? 0;
    res.json({
      totalIncome,
      totalExpenses,
      totalSavings,
      balance: totalIncome - totalExpenses - totalSavings,
      byCategory: expenses.map((e) => {
        const c = categories.get(e.categoryId);
        return { categoryId: e.categoryId, categoryName: c?.name ?? 'Unknown', categoryIcon: c?.icon ?? null, categoryColor: c?.color ?? null, total: e._sum.amount ?? 0 };
      }),
    });
  }),
);

/** Money in, out and to savings per time bucket. The database adds up each day first. */
async function flowsBy(userId: string, date: { gte: Date; lt: Date }, keyOf: (d: Date) => string) {
  const [transactions, deposits] = await Promise.all([
    prisma.transaction.groupBy({ by: ['type', 'date'], where: { userId, date, isPending: false }, _sum: { amount: true } }),
    prisma.savingsDeposit.groupBy({ by: ['date'], where: { userId, date }, _sum: { amount: true } }),
  ]);
  const buckets = new Map<string, { income: number; expenses: number; savings: number }>();
  const bucket = (d: Date) => {
    const key = keyOf(d);
    if (!buckets.has(key)) buckets.set(key, { income: 0, expenses: 0, savings: 0 });
    return buckets.get(key)!;
  };
  for (const t of transactions) {
    if (t.type === 'income') bucket(t.date).income += t._sum.amount ?? 0;
    else if (t.type === 'expense') bucket(t.date).expenses += t._sum.amount ?? 0;
  }
  for (const d of deposits) bucket(d.date).savings += d._sum.amount ?? 0;
  return (key: string) => buckets.get(key) ?? { income: 0, expenses: 0, savings: 0 };
}

// GET /api/finance/trends?months=6 — totals for the last N months, oldest first
router.get(
  '/trends',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const message = 'Months must be between 1 and 24';
    const q = parseOr400(z.object({ months: z.coerce.number({ error: message }).int(message).min(1, message).max(24, message).default(6) }), req.query, res);
    if (!q) return;
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth() + 1;
    const at = await flowsBy(req.user!.userId, { gte: monthRange(y, m - q.months + 1).gte, lt: monthRange(y, m).lt }, (d) => d.toISOString().slice(0, 7));
    res.json(
      Array.from({ length: q.months }, (_, i) => {
        const start = monthRange(y, m - q.months + 1 + i).gte;
        const { income, expenses, savings } = at(start.toISOString().slice(0, 7));
        return { month: start.getUTCMonth() + 1, year: start.getUTCFullYear(), totalIncome: income, totalExpenses: expenses, totalSavings: savings, balance: income - expenses - savings };
      }),
    );
  }),
);

// GET /api/finance/daily?month=&year= — the days of a month that had any money moving
router.get(
  '/daily',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const q = parseOr400(monthQuery, req.query, res);
    if (!q) return;
    const range = monthRange(q.year, q.month);
    const at = await flowsBy(req.user!.userId, range, (d) => String(d.getUTCDate()));
    const days = Math.round((range.lt.getTime() - range.gte.getTime()) / 86_400_000);
    res.json(
      Array.from({ length: days }, (_, i) => ({ day: i + 1, ...q, ...at(String(i + 1)) })).filter((d) => d.income > 0 || d.expenses > 0 || d.savings > 0),
    );
  }),
);

const MAX_MONTHS = 60;

/** Totals between two moments. */
async function totalsBetween(userId: string, date: { gte: Date; lt: Date }) {
  const [flows, deposits] = await Promise.all([
    prisma.transaction.groupBy({ by: ['type'], where: { userId, date, isPending: false }, _sum: { amount: true } }),
    prisma.savingsDeposit.aggregate({ where: { userId, date }, _sum: { amount: true } }),
  ]);
  const sum = (type: string) => flows.find((f) => f.type === type)?._sum.amount ?? 0;
  return { income: sum('income'), expenses: sum('expense'), savings: deposits._sum.amount ?? 0 };
}

const firstDate = async (userId: string) => (await prisma.transaction.findFirst({ where: { userId, isPending: false }, orderBy: { date: 'asc' }, select: { date: true } }))?.date ?? null;

// GET /api/finance/overview?range=3|6|12|all — totals per month for the range, next to the same stretch before it and a year earlier.
// The current month only counts up to today, so the other stretches stop at the same day.
router.get(
  '/overview',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const q = parseOr400(z.object({ range: z.enum(['3', '6', '12', 'all'], { error: 'Range must be 3, 6, 12 or all' }).default('6') }), req.query, res);
    if (!q) return;
    const userId = req.user!.userId;
    const now = new Date();
    const [y, m, day] = [now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()];
    const first = await firstDate(userId);
    const history = first ? (y - first.getUTCFullYear()) * 12 + m - first.getUTCMonth() : 1;
    const months = q.range === 'all' ? Math.min(MAX_MONTHS, Math.max(1, history)) : Number(q.range);
    /** The same stretch, `back` months earlier. */
    const stretch = (back: number) => ({ gte: monthRange(y, m - months + 1 - back).gte, lt: partOfMonth(y, m - back, day).lt });
    // Only compare with a stretch the history fully covers.
    const covered = (back: number) => !!first && first <= addDays(monthRange(y, m - months + 1 - back).gte, 7);

    const [at, totals, previous, lastYear] = await Promise.all([
      flowsBy(userId, { gte: monthRange(y, m - months + 1).gte, lt: monthRange(y, m).lt }, (d) => d.toISOString().slice(0, 7)),
      totalsBetween(userId, stretch(0)),
      covered(months) ? totalsBetween(userId, stretch(months)) : null,
      covered(12) ? totalsBetween(userId, stretch(12)) : null,
    ]);
    res.json({
      months,
      points: Array.from({ length: months }, (_, i) => {
        const start = monthRange(y, m - months + 1 + i).gte;
        const { income, expenses, savings } = at(start.toISOString().slice(0, 7));
        return { month: start.getUTCMonth() + 1, year: start.getUTCFullYear(), totalIncome: income, totalExpenses: expenses, totalSavings: savings, balance: income - expenses - savings };
      }),
      totals,
      previous,
      lastYear,
    });
  }),
);

/** A month up to and including `day` (all of it when the month is shorter). */
function partOfMonth(year: number, month: number, day: number) {
  const { gte, lt } = monthRange(year, month);
  const end = addDays(gte, day);
  return { gte, lt: end < lt ? end : lt };
}

// GET /api/finance/report?month=&year= — everything the month report shows, added up by the database.
// The month so far is compared with the same days of the month before and of the year before.
router.get(
  '/report',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const q = parseOr400(monthQuery, req.query, res);
    if (!q) return;
    const userId = req.user!.userId;
    const now = new Date();
    const isCurrent = q.year === now.getUTCFullYear() && q.month === now.getUTCMonth() + 1;
    const day = isCurrent ? now.getUTCDate() : 31;
    const ranges = { now: monthRange(q.year, q.month), prev: partOfMonth(q.year, q.month - 1, day), lastYear: partOfMonth(q.year - 1, q.month, day) };
    const flows = (date: { gte: Date; lt: Date }) => prisma.transaction.groupBy({ by: ['type', 'categoryId'], where: { userId, date, isPending: false }, _sum: { amount: true } });
    const saved = (date: { gte: Date; lt: Date }) => prisma.savingsDeposit.aggregate({ where: { userId, date }, _sum: { amount: true } });
    const spending = { userId, type: 'expense', isPending: false, date: ranges.now };

    const [f, s, places, subs, at, first, [allCategories, allSubcategories]] = await Promise.all([
      Promise.all([flows(ranges.now), flows(ranges.prev), flows(ranges.lastYear)]),
      Promise.all([saved(ranges.now), saved(ranges.prev), saved(ranges.lastYear)]),
      prisma.transaction.groupBy({ by: ['merchant', 'categoryId'], where: { ...spending, merchant: { not: null } }, _sum: { amount: true }, _count: true }),
      prisma.transaction.groupBy({ by: ['subcategoryId', 'categoryId'], where: { ...spending, subcategoryId: { not: null } }, _sum: { amount: true }, _count: true }),
      flowsBy(userId, ranges.now, (d) => String(d.getUTCDate())),
      firstDate(userId),
      Promise.all([prisma.category.findMany(), prisma.subcategory.findMany({ where: { OR: [{ userId: null }, { userId }] }, select: { id: true, name: true } })]),
    ]);
    const cats = new Map(allCategories.map((c) => [c.id, c]));
    const subNames = new Map(allSubcategories.map((x) => [x.id, x.name]));
    const total = (i: number, type: string) => f[i].filter((r) => r.type === type).reduce((sum, r) => sum + (r._sum.amount ?? 0), 0);
    const totals = (i: number) => ({ totalIncome: total(i, 'income'), totalExpenses: total(i, 'expense'), totalSavings: s[i]._sum.amount ?? 0 });
    const spentOn = (i: number, categoryId: string) => f[i].find((r) => r.type === 'expense' && r.categoryId === categoryId)?._sum.amount ?? 0;
    const hasLastYear = !!first && first < ranges.lastYear.lt;

    // "Bean Scene" and "bean scene" are the same place.
    const top = (rows: { key: string; name: string; categoryId: string; total: number; count: number }[]) => {
      const merged = new Map<string, { key: string; name: string; detail: string; icon: string | null; color: string | null; total: number; count: number }>();
      for (const r of rows.sort((a, b) => b.total - a.total)) {
        const c = cats.get(r.categoryId);
        const item = merged.get(r.key) ?? { key: r.key, name: r.name, detail: c?.name ?? '', icon: c?.icon ?? null, color: c?.color ?? null, total: 0, count: 0 };
        merged.set(r.key, { ...item, total: item.total + r.total, count: item.count + r.count });
      }
      return [...merged.values()].sort((a, b) => b.total - a.total).slice(0, 5);
    };
    const days = Math.round((ranges.now.lt.getTime() - ranges.now.gte.getTime()) / 86_400_000);
    const categoryIds = [...new Set(f.flat().filter((r) => r.type === 'expense').map((r) => r.categoryId))];

    res.json({
      ...totals(0),
      prev: totals(1),
      lastYear: hasLastYear ? totals(2) : null,
      /** The last day counted in the comparisons; null when whole months are compared. */
      comparedToDay: isCurrent ? day : null,
      byCategory: categoryIds.map((id) => {
        const c = cats.get(id);
        return { categoryId: id, categoryName: c?.name ?? 'Unknown', categoryIcon: c?.icon ?? null, categoryColor: c?.color ?? null, total: spentOn(0, id), prev: spentOn(1, id), lastYear: hasLastYear ? spentOn(2, id) : null };
      }),
      daily: Array.from({ length: days }, (_, i) => ({ day: i + 1, ...q, ...at(String(i + 1)) })).filter((d) => d.income > 0 || d.expenses > 0 || d.savings > 0),
      topMerchants: top(places.filter((p) => p.merchant?.trim()).map((p) => ({ key: p.merchant!.trim().toLowerCase(), name: p.merchant!.trim(), categoryId: p.categoryId, total: p._sum.amount ?? 0, count: p._count }))),
      topSubcategories: top(subs.map((x) => ({ key: x.subcategoryId!, name: subNames.get(x.subcategoryId!) ?? 'Other', categoryId: x.categoryId, total: x._sum.amount ?? 0, count: x._count }))),
    });
  }),
);

export default router;

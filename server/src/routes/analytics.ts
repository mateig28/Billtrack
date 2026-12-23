import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { monthQuery } from '../lib/fields';
import { monthRange } from '../lib/dates';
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
      flow('income', false, method) - by(deposits, method) - flow('expense', false, method) + (bought > 0 ? (covered * by(purchases, method)) / bought : 0);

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

/** Money in, out and to savings per time bucket, from one read of each table. */
async function flowsBy(userId: string, date: { gte: Date; lt: Date }, keyOf: (d: Date) => string) {
  const [transactions, deposits] = await Promise.all([
    prisma.transaction.findMany({ where: { userId, date, isPending: false }, select: { type: true, amount: true, date: true } }),
    prisma.savingsDeposit.findMany({ where: { userId, date }, select: { amount: true, date: true } }),
  ]);
  const buckets = new Map<string, { income: number; expenses: number; savings: number }>();
  const bucket = (d: Date) => {
    const key = keyOf(d);
    if (!buckets.has(key)) buckets.set(key, { income: 0, expenses: 0, savings: 0 });
    return buckets.get(key)!;
  };
  for (const t of transactions) {
    if (t.type === 'income') bucket(t.date).income += t.amount;
    else if (t.type === 'expense') bucket(t.date).expenses += t.amount;
  }
  for (const d of deposits) bucket(d.date).savings += d.amount;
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

export default router;

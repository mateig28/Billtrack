import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { materializeDueThrottled } from '../recurring/engine';
import { addDays, todayUtcNoon } from '../lib/dates';
import { calculateGoalProgress } from '../engine/goals';
import { buildInsights } from '../engine/insights';
import { DISCRETIONARY } from '../engine/math';
import { getMonthlyStats, getTypicalMonth } from '../engine/stats';
import { loadSubscriptions } from '../engine/context';
import { liveStatus } from './wishlist';

const router = Router();

// GET /api/insights — up to 5 cards for Home
router.get(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    await materializeDueThrottled(userId);
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const threeDaysAgo = addDays(todayUtcNoon(now), -3);

    const [user, typical, stats, spent, budgets, goals, subs, income, wishlist, lastImpulse, dismissals] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true, monthlyIncome: true } }),
      getTypicalMonth(userId),
      getMonthlyStats(userId, 1),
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

    const insights = buildInsights(
      {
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
        quietDays: lastImpulse ? Math.floor((now.getTime() - lastImpulse.date.getTime()) / 86_400_000) : null,
      },
      new Set(dismissals.map((d) => d.key)),
    );
    res.json({ insights });
  }),
);

// POST /api/insights/dismiss { id }
router.post(
  '/dismiss',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ id: z.string().min(1).max(200) }), req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    await prisma.dismissal.upsert({ where: { userId_key: { userId, key: body.id } }, create: { userId, key: body.id }, update: {} });
    res.json({ ok: true });
  }),
);

export default router;

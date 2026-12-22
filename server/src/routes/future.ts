import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle } from '../lib/http';
import { materializeDueThrottled, monthlyAmount } from '../recurring/engine';
import { DISCRETIONARY, round2 } from '../engine/math';
import { calculateGoalProgress } from '../engine/goals';
import { getMoneyOnHand, getTypicalMonth } from '../engine/stats';

const router = Router();

/** Ready-made What-if scenarios from the user's own numbers. Only the ones that make sense are returned. */
async function buildPresets(userId: string) {
  const from = new Date(Date.now() - 182 * 86_400_000);
  const [rows, subs, first] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, isPending: false, date: { gte: from }, category: { name: { in: ['Food Delivery', 'Gifts', 'Part-time Job'] } } },
      select: { amount: true, type: true, paymentMethod: true, category: { select: { name: true } } },
    }),
    prisma.recurringRule.findMany({ where: { userId, active: true, isSubscription: true, type: 'expense' } }),
    prisma.transaction.findFirst({ where: { userId, isPending: false }, orderBy: { date: 'asc' }, select: { date: true } }),
  ]);
  // Months of history behind these numbers (1–6)
  const months = first ? Math.min(6, Math.max(1, (Date.now() - first.date.getTime()) / (30.4 * 86_400_000))) : 1;
  const pick = (name: string, type: string) => rows.filter((r) => r.category.name === name && r.type === type);
  const total = (list: { amount: number }[]) => list.reduce((s, r) => s + r.amount, 0);

  const presets: { id: string; label: string; monthly: number; detail: string }[] = [];
  const delivery = pick('Food Delivery', 'expense');
  const averageDelivery = delivery.length ? round2(total(delivery) / delivery.length) : null;
  if (averageDelivery) {
    presets.push({ id: 'skip-delivery', label: 'Skip one delivery a week', monthly: round2((averageDelivery * 52) / 12), detail: 'Based on your average order' });
  }
  const top = [...subs].sort((a, b) => monthlyAmount(b) - monthlyAmount(a)).slice(0, 2);
  if (top.length) {
    presets.push({
      id: 'cancel-subs',
      label: top.length === 1 ? 'Cancel 1 subscription' : 'Cancel 2 subscriptions',
      monthly: round2(top.reduce((s, r) => s + monthlyAmount(r), 0)),
      detail: top.map((r) => r.name).join(' and '),
    });
  }
  const gifts = total(pick('Gifts', 'income'));
  if (gifts > 0) presets.push({ id: 'half-gifts', label: 'Save half of every gift', monthly: round2(gifts / 2 / months), detail: 'Spread over a typical month' });
  const coins = total(pick('Part-time Job', 'income').filter((r) => r.paymentMethod === 'cash'));
  if (coins > 0) presets.push({ id: 'shift-coins', label: 'Save every coin from shifts', monthly: round2(coins / months), detail: 'The cash you get paid' });

  return { presets: presets.filter((p) => p.monthly >= 1), averageDelivery };
}

// GET /api/future/overview — the numbers Future You and What-if start from
router.get(
  '/overview',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    await materializeDueThrottled(userId);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { birthYear: true, monthlyIncome: true, currency: true } });
    const [typical, startBalance, goals, extras, categories] = await Promise.all([
      getTypicalMonth(userId, user.monthlyIncome),
      getMoneyOnHand(userId),
      calculateGoalProgress(userId),
      buildPresets(userId),
      prisma.category.findMany({ where: { type: 'expense', name: { in: DISCRETIONARY } }, select: { name: true, icon: true, color: true } }),
    ]);

    res.json({
      currency: user.currency,
      age: user.birthYear ? new Date().getUTCFullYear() - user.birthYear : null,
      startBalance,
      monthlyIncome: typical.income,
      monthlyExpenses: typical.expenses,
      monthlyNet: typical.net,
      monthsUsed: typical.monthsUsed,
      estimate: typical.estimate,
      categories: categories
        .map((c) => ({ ...c, monthly: typical.byCategory[c.name] ?? 0 }))
        .filter((c) => c.monthly > 0)
        .sort((a, b) => b.monthly - a.monthly),
      goals: goals.map((g) => ({ id: g.id, name: g.name, targetAmount: g.targetAmount, saved: g.currentAmount, deadline: g.deadline })),
      presets: extras.presets,
      averageDelivery: extras.averageDelivery,
    });
  }),
);

export default router;

import { Router } from 'express';
import type { WishlistItem } from '@prisma/client';
import { inTransaction, prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { MAX_AMOUNT } from '../lib/fields';
import { handle, parseOr400, z } from '../lib/http';
import { money } from '../lib/money';
import { liveStatus } from '../lib/wish-status';
import { assessPurchase } from '../engine/forecast';
import { loadForecast, type Forecast } from '../engine/context';
import { VERDICT_TITLES } from './forecast';
import { undoToken } from '../lib/undo';

const router = Router();

const itemSchema = z.object({
  name: z.string().trim().min(1, 'What is it?').max(60, 'Keep the name under 60 characters'),
  price: z.number({ error: 'Enter a price' }).positive('The price should be more than zero').max(MAX_AMOUNT, 'That price is too large'),
  emoji: z.string().max(8).nullable().optional(),
  url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Links need to start with http:// or https://')
    .nullable()
    .optional(),
  reason: z.string().trim().max(200).nullable().optional(),
});

/** "16 hours of work" with an hourly rate, else "1.2 weeks of your money in". */
function effort(price: number, f: Forecast): string | null {
  if (f.user.hourlyRate) {
    const hours = price / f.user.hourlyRate;
    return hours < 1 ? 'Under an hour of work' : `${Math.round(hours)} ${Math.round(hours) === 1 ? 'hour' : 'hours'} of work`;
  }
  if (f.monthlyIncome > 0) {
    const weeks = Math.round((price / (f.monthlyIncome / 4.35)) * 10) / 10;
    return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} of your money in`;
  }
  return null;
}

function present(item: WishlistItem, f: Forecast, now = new Date()) {
  const status = liveStatus(item, now);
  const open = status === 'cooling' || status === 'ready';
  const assessment = open && f.enoughData ? assessPurchase({ points: f.points, amount: item.price, day: 0, buffer: f.buffer, monthlyNet: f.monthlyNet, goals: f.goals }) : null;
  return {
    id: item.id,
    name: item.name,
    price: item.price,
    emoji: item.emoji,
    url: item.url,
    reason: item.reason,
    status,
    createdAt: item.createdAt,
    cooldownEndsAt: item.cooldownEndsAt,
    decidedAt: item.decidedAt,
    effort: effort(item.price, f),
    goalImpact: assessment?.goalImpacts[0] ?? null,
    verdict: assessment ? { verdict: assessment.verdict, title: VERDICT_TITLES[assessment.verdict] } : null,
  };
}

async function totals(userId: string) {
  const skipped = await prisma.wishlistItem.aggregate({ where: { userId, status: 'skipped' }, _sum: { price: true }, _count: true });
  return { total: Math.round((skipped._sum.price ?? 0) * 100) / 100, count: skipped._count };
}

// GET /api/wishlist
router.get(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const [items, f, saved] = await Promise.all([prisma.wishlistItem.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }), loadForecast(userId), totals(userId)]);
    const list = items.map((i) => present(i, f));
    res.json({ items: list, saved, ready: list.filter((i) => i.status === 'ready').length, cooldownHours: f.user.cooldownHours });
  }),
);

// GET /api/wishlist/summary — just the badge count
router.get(
  '/summary',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const ready = await prisma.wishlistItem.count({ where: { userId: req.user!.userId, status: { in: ['cooling', 'ready'] }, cooldownEndsAt: { lte: new Date() } } });
    res.json({ ready });
  }),
);

// POST /api/wishlist — park something and start the cooldown
router.post(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(itemSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    if ((await prisma.wishlistItem.count({ where: { userId } })) >= 200) {
      res.status(400).json({ error: 'That is a very long wishlist. Remove a few first.' });
      return;
    }
    const f = await loadForecast(userId);
    const item = await prisma.wishlistItem.create({
      data: {
        userId,
        name: body.name,
        price: Math.round(body.price * 100) / 100,
        emoji: body.emoji || null,
        url: body.url || null,
        reason: body.reason || null,
        cooldownEndsAt: new Date(Date.now() + f.user.cooldownHours * 3_600_000),
      },
    });
    res.status(201).json({ item: present(item, f) });
  }),
);

const decideSchema = z.object({
  decision: z.enum(['bought', 'skipped']),
  categoryId: z.string().optional(),
  paymentMethod: z.enum(['cash', 'card']).default('card'),
});

// POST /api/wishlist/:id/decide — buy it (records the expense) or let it go (counts as saved)
router.post(
  '/:id/decide',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(decideSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const item = await prisma.wishlistItem.findFirst({ where: { id: req.params.id, userId } });
    if (!item) {
      res.status(404).json({ error: 'That item is gone' });
      return;
    }
    const status = liveStatus(item);
    if (status === 'bought' || status === 'skipped') {
      res.status(409).json({ error: 'You already decided on this one' });
      return;
    }
    if (body.decision === 'bought' && status === 'cooling') {
      res.status(409).json({ error: 'Still cooling down. Come back when the timer ends.' });
      return;
    }

    let categoryId: string | null = null;
    if (body.decision === 'bought') {
      const category = body.categoryId
        ? await prisma.category.findFirst({ where: { id: body.categoryId, type: 'expense' } })
        : await prisma.category.findFirst({ where: { type: 'expense', name: 'Shopping' } });
      if (!category) {
        res.status(400).json({ error: 'Pick a spending category' });
        return;
      }
      categoryId = category.id;
    }

    const decided = await inTransaction(async (db) => {
      // Claim the decision first, so a double tap can't record two purchases.
      const { count } = await db.wishlistItem.updateMany({ where: { id: item.id, status: { in: ['cooling', 'ready'] } }, data: { status: body.decision, decidedAt: new Date() } });
      if (!count) return false;
      if (categoryId) {
        const { currency } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true } });
        const tx = await db.transaction.create({
          data: { userId, type: 'expense', amount: item.price, currency, categoryId, note: item.name, date: new Date(), paymentMethod: body.paymentMethod },
        });
        await db.wishlistItem.update({ where: { id: item.id }, data: { transactionId: tx.id } });
      }
      return true;
    });
    if (!decided) {
      res.status(409).json({ error: 'You already decided on this one' });
      return;
    }

    const [fresh, f, saved] = await Promise.all([prisma.wishlistItem.findUniqueOrThrow({ where: { id: item.id } }), loadForecast(userId), totals(userId)]);
    const message = body.decision === 'skipped' ? `Nice. ${money(item.price, f.user.currency)} stays with you. Future you just smiled.` : `Enjoy it. ${money(item.price, f.user.currency)} is logged.`;
    res.json({ item: present(fresh, f), saved, message });
  }),
);

// DELETE /api/wishlist/:id
router.delete(
  '/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const where = { id: req.params.id, userId: req.user!.userId };
    const row = await prisma.wishlistItem.findFirst({ where });
    const { count } = await prisma.wishlistItem.deleteMany({ where });
    if (!row || !count) {
      res.status(404).json({ error: 'That item is gone' });
      return;
    }
    res.json({ undo: undoToken({ kind: 'wish', row }) });
  }),
);

export default router;

import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { todayUtcNoon, utcNoon } from '../lib/dates';
import { nextOccurrence } from '../recurring/engine';
import { loadSubscriptions } from '../engine/context';
import type { Detected } from '../engine/subscriptions';

const router = Router();

const noon = (d: Date) => utcNoon(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** The next charge after today, so tracking never back-fills transactions that are already there. */
function nextCharge(s: Detected): Date {
  const anchor = s.lastDate.getUTCDate();
  let d = nextOccurrence(noon(s.lastDate), s.frequency, 1, anchor);
  while (d <= todayUtcNoon()) d = nextOccurrence(d, s.frequency, 1, anchor);
  return d;
}

// GET /api/subscriptions — repeating charges not tracked yet, and price rises on tracked ones
router.get(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const { found, increases } = await loadSubscriptions(req.user!.userId);
    res.json({
      suggestions: found.map(({ chargeIds: _ids, ...s }) => ({ ...s, nextDate: nextCharge({ ...s, chargeIds: [] }) })),
      priceIncreases: increases,
    });
  }),
);

const keySchema = z.object({ key: z.string().min(1).max(120) });

// POST /api/subscriptions/track { key } — turn a suggestion into a repeating payment
router.post(
  '/track',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(keySchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const s = (await loadSubscriptions(userId)).found.find((x) => x.key === body.key);
    if (!s) {
      res.status(404).json({ error: 'That one is already sorted' });
      return;
    }
    const rule = await prisma.recurringRule.create({
      data: {
        userId,
        type: 'expense',
        name: s.name.slice(0, 60),
        merchant: s.name.slice(0, 80),
        amount: s.amount,
        categoryId: s.categoryId,
        frequency: s.frequency,
        nextDate: nextCharge(s),
        isSubscription: true,
        origin: 'detected',
      },
    });
    // Link the past charges, so the forecast doesn't count them as everyday spending too.
    await prisma.transaction.updateMany({ where: { userId, id: { in: s.chargeIds } }, data: { recurringRuleId: rule.id } });
    res.status(201).json({ rule });
  }),
);

// POST /api/subscriptions/dismiss { key } — "not a subscription"
router.post(
  '/dismiss',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(keySchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const key = `sub:${body.key}`;
    await prisma.dismissal.upsert({ where: { userId_key: { userId, key } }, create: { userId, key }, update: {} });
    res.json({ ok: true });
  }),
);

export default router;

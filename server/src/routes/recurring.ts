import { Router, type NextFunction, type Response, type Request } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { addDays, atNoon, todayUtcNoon } from '../lib/dates';
import { amountField, categoryOfType, dateField, ownsSubcategory, WRONG_CATEGORY, WRONG_SUBCATEGORY } from '../lib/fields';
import { deleteExpiredDemoUsers } from '../demo/alex';
import { deleteExpiredCache } from '../ai/cache';
import { anchorOf, materializeDue, materializeDueThrottled, materializeAllDue, monthlyAmount, nextOccurrence, occurrencesUntil } from '../recurring/engine';
import { runHourly } from '../jobs/hourly';

const router = Router();

const ruleSchema = z.object({
  type: z.enum(['income', 'expense'], { error: 'Pick money in or money out' }),
  name: z.string().trim().min(1, 'Give it a name').max(60, 'Keep the name under 60 characters'),
  merchant: z.string().trim().max(80).nullable().optional(),
  amount: amountField('The amount should be more than zero'),
  categoryId: z.string().min(1, 'Pick a category'),
  subcategoryId: z.string().nullable().optional(),
  frequency: z.enum(['weekly', 'monthly', 'yearly']),
  interval: z.number().int().min(1).max(12).optional(),
  /** First (or next) date it happens: YYYY-MM-DD or ISO. A past date backfills transactions up to today. */
  nextDate: dateField('Pick a start date'),
  endDate: dateField().nullable().optional(),
  isSubscription: z.boolean().optional(),
  active: z.boolean().optional(),
});

function present<T extends { amount: number; frequency: string; interval: number }>(rule: T) {
  return { ...rule, monthlyAmount: monthlyAmount(rule) };
}

// GET /api/recurring — the user's rules with monthly totals
router.get(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    await materializeDue(userId);
    const rules = await prisma.recurringRule.findMany({
      where: { userId },
      include: { category: true },
      orderBy: [{ active: 'desc' }, { nextDate: 'asc' }],
    });
    const active = rules.filter((r) => r.active);
    const sum = (type: string) => Math.round(active.filter((r) => r.type === type).reduce((s, r) => s + monthlyAmount(r), 0) * 100) / 100;
    res.json({ rules: rules.map(present), monthlyIn: sum('income'), monthlyOut: sum('expense') });
  }),
);

// GET /api/recurring/upcoming?days=30 — occurrences in the next N days (not stored yet)
router.get(
  '/upcoming',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 120);
    await materializeDueThrottled(userId);
    const from = addDays(todayUtcNoon(), 1);
    const until = addDays(todayUtcNoon(), days);
    const rules = await prisma.recurringRule.findMany({ where: { userId, active: true }, include: { category: true } });
    const items = rules
      .flatMap((r) =>
        occurrencesUntil(r, until)
          .filter((date) => date >= from)
          .map((date) => ({
          ruleId: r.id,
          date,
          name: r.name,
          merchant: r.merchant,
          type: r.type,
          amount: r.amount,
          isSubscription: r.isSubscription,
          category: { id: r.category.id, name: r.category.name, icon: r.category.icon, color: r.category.color },
        })),
      )
      .sort((a, b) => a.date.getTime() - b.date.getTime());
    const total = (type: string) => Math.round(items.filter((i) => i.type === type).reduce((s, i) => s + i.amount, 0) * 100) / 100;
    res.json({ days, items, totalIn: total('income'), totalOut: total('expense') });
  }),
);

// POST /api/recurring — create a rule (a past start date backfills up to today)
router.post(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(ruleSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    if (!(await categoryOfType(body.categoryId, body.type))) {
      res.status(400).json(WRONG_CATEGORY);
      return;
    }
    if (body.subcategoryId && !(await ownsSubcategory(userId, body.subcategoryId, body.categoryId))) {
      res.status(400).json(WRONG_SUBCATEGORY);
      return;
    }
    const nextDate = atNoon(body.nextDate);
    const rule = await prisma.recurringRule.create({
      data: { ...body, userId, nextDate, anchorDay: nextDate.getUTCDate(), endDate: body.endDate ? atNoon(body.endDate) : null, origin: 'manual' },
    });
    const created = await materializeDue(userId);
    const fresh = await prisma.recurringRule.findUnique({ where: { id: rule.id }, include: { category: true } });
    res.status(201).json({ rule: present(fresh!), backfilled: created });
  }),
);

// POST /api/recurring/from-transaction/:id — "Make it recurring" from an existing transaction
router.post(
  '/from-transaction/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const body = parseOr400(z.object({ frequency: z.enum(['weekly', 'monthly', 'yearly']).default('monthly'), isSubscription: z.boolean().optional() }), req.body ?? {}, res);
    if (!body) return;
    const tx = await prisma.transaction.findFirst({ where: { id: req.params.id, userId } });
    if (!tx) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    // Transfers and split shares are written by Friends; planned rows haven't happened yet.
    if ((tx.type !== 'income' && tx.type !== 'expense') || tx.sharedRef || tx.isPending) {
      res.status(400).json({ error: tx.isPending ? 'Mark this one as done first, then make it repeat' : 'Money with friends repeats from the group: add a repeating bill there' });
      return;
    }
    if (tx.recurringRuleId) {
      res.status(409).json({ error: 'This one already repeats' });
      return;
    }
    const first = atNoon(tx.date);
    const rule = await prisma.recurringRule.create({
      data: {
        userId,
        type: tx.type,
        name: (tx.merchant || tx.note || 'Repeating payment').slice(0, 60),
        merchant: tx.merchant,
        amount: tx.amount,
        categoryId: tx.categoryId,
        subcategoryId: tx.subcategoryId,
        frequency: body.frequency,
        nextDate: nextOccurrence(first, body.frequency),
        anchorDay: first.getUTCDate(),
        isSubscription: body.isSubscription ?? false,
        origin: 'manual',
      },
      include: { category: true },
    });
    await prisma.transaction.update({ where: { id: tx.id }, data: { recurringRuleId: rule.id, occurrenceDate: first } });
    await materializeDue(userId);
    res.status(201).json({ rule: present(rule) });
  }),
);

// PUT /api/recurring/:id — edit, pause (active:false) or resume
router.put(
  '/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(ruleSchema.partial(), req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const existing = await prisma.recurringRule.findFirst({ where: { id: req.params.id, userId } });
    if (!existing) {
      res.status(404).json({ error: 'Repeating payment not found' });
      return;
    }
    const type = body.type ?? existing.type;
    const categoryId = body.categoryId ?? existing.categoryId;
    if ((body.categoryId || body.type) && !(await categoryOfType(categoryId, type))) {
      res.status(400).json(WRONG_CATEGORY);
      return;
    }
    if (body.subcategoryId && !(await ownsSubcategory(userId, body.subcategoryId, categoryId))) {
      res.status(400).json(WRONG_SUBCATEGORY);
      return;
    }
    // Resuming a long-paused rule shouldn't backfill the paused months: restart from today at the earliest.
    let nextDate = body.nextDate ? atNoon(body.nextDate) : undefined;
    // The form sends the date back untouched; only a new date moves a rule to another day of the month.
    const moved = nextDate !== undefined && nextDate.getTime() !== existing.nextDate.getTime();
    const anchorDay = moved ? nextDate!.getUTCDate() : anchorOf(existing);
    if (body.active === true && !existing.active && !nextDate && existing.nextDate < todayUtcNoon()) {
      let d = existing.nextDate;
      while (d < todayUtcNoon()) d = nextOccurrence(d, existing.frequency, existing.interval, anchorDay);
      nextDate = d;
    }
    await prisma.recurringRule.update({
      where: { id: existing.id },
      data: {
        ...body,
        ...(nextDate && { nextDate }),
        anchorDay,
        ...(body.endDate !== undefined && { endDate: body.endDate ? atNoon(body.endDate) : null }),
      },
    });
    await materializeDue(userId);
    const fresh = await prisma.recurringRule.findUnique({ where: { id: existing.id }, include: { category: true } });
    res.json({ rule: present(fresh!) });
  }),
);

// DELETE /api/recurring/:id — stop repeating (past transactions stay)
router.delete(
  '/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const { count } = await prisma.recurringRule.deleteMany({ where: { id: req.params.id, userId: req.user!.userId } });
    if (!count) {
      res.status(404).json({ error: 'Repeating payment not found' });
      return;
    }
    res.status(204).end();
  }),
);

/** Lazy materialization for any authenticated /api/finance request (cheap, throttled). */
export function lazyRecurring(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const secret = process.env.JWT_SECRET;
  if (!header?.startsWith('Bearer ') || !secret) return next();
  try {
    const { userId } = jwt.verify(header.slice(7), secret) as { userId: string };
    materializeDueThrottled(userId).finally(() => next());
  } catch {
    next();
  }
}

/** GET /api/cron/recurring — Vercel Cron, once a day (Authorization: Bearer CRON_SECRET). Also clears out what has expired. */
export const cronRouter = Router();
cronRouter.get(
  '/hourly',
  handle(async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
      res.status(401).json({ error: 'Not allowed' });
      return;
    }
    res.json(await runHourly());
  }),
);
cronRouter.get(
  '/recurring',
  handle(async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
      res.status(401).json({ error: 'Not allowed' });
      return;
    }
    const result = await materializeAllDue();
    await Promise.all([
      deleteExpiredDemoUsers().catch((err) => console.error('Demo cleanup failed:', err)),
      deleteExpiredCache().catch((err) => console.error('AI cache cleanup failed:', err)),
    ]);
    res.json(result);
  }),
);

export default router;

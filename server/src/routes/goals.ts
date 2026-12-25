import { Router } from 'express';
import { inTransaction, prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { amountField, dateField, paymentMethodField } from '../lib/fields';
import { handle, parseOr400, z } from '../lib/http';
import { calculateGoalProgress, GOAL_PURCHASE } from '../engine/goals';

const router = Router();
const NOT_FOUND = { error: 'Goal not found' };

const goalSchema = z.object({
  name: z.string({ error: 'Give your goal a name' }).trim().min(1, 'Give your goal a name').max(60, 'Keep the goal name under 60 characters'),
  targetAmount: amountField('The target should be more than zero'),
  /** null or '' clears it */
  deadline: z.union([z.literal('').transform(() => null), z.null(), dateField('Check that deadline')]).optional(),
});

// GET /api/finance/goals — active goals with progress from savings, then the ones already reached
router.get(
  '/goals',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const [active, completed] = await Promise.all([
      calculateGoalProgress(userId),
      prisma.savingGoal.findMany({ where: { userId, isCompleted: true }, orderBy: { completedAt: 'desc' } }),
    ]);
    res.json([...active, ...completed.map((g) => ({ ...g, currentAmount: g.targetAmount, progressPercent: 100 }))]);
  }),
);

// POST /api/finance/goals — new goals go to the end of the queue
router.post(
  '/goals',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(goalSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const last = await prisma.savingGoal.findFirst({ where: { userId, isCompleted: false }, orderBy: { priority: 'desc' } });
    res.status(201).json(await prisma.savingGoal.create({ data: { ...body, priority: (last?.priority ?? 0) + 1, userId } }));
  }),
);

// PUT /api/finance/goals/reorder { orderedIds }
router.put(
  '/goals/reorder',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ orderedIds: z.array(z.string(), { error: 'orderedIds must be an array' }).max(200) }), req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    await prisma.$transaction(body.orderedIds.map((id, i) => prisma.savingGoal.updateMany({ where: { id, userId }, data: { priority: i + 1 } })));
    res.json({ message: 'Order updated' });
  }),
);

// PUT /api/finance/goals/:id
router.put(
  '/goals/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(goalSchema.partial(), req.body, res);
    if (!body) return;
    const existing = await prisma.savingGoal.findFirst({ where: { id: req.params.id, userId: req.user!.userId } });
    if (!existing) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    res.json(await prisma.savingGoal.update({ where: { id: existing.id }, data: body }));
  }),
);

// POST /api/finance/goals/:id/complete — bought it: the goal moves to "Reached" and the purchase becomes an expense
router.post(
  '/goals/:id/complete',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ paymentMethod: paymentMethodField }), req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const goal = await prisma.savingGoal.findFirst({ where: { id: req.params.id, userId }, include: { user: { select: { currency: true } } } });
    if (!goal) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    const category =
      (await prisma.category.findFirst({ where: { type: 'expense', name: 'Other' } })) ??
      (await prisma.category.findFirstOrThrow({ where: { type: 'expense' }, orderBy: { sortOrder: 'asc' } }));

    const done = await inTransaction(async (tx) => {
      // Claim it first, so a double tap can't record two purchases.
      const { count } = await tx.savingGoal.updateMany({ where: { id: goal.id, isCompleted: false }, data: { isCompleted: true, completedAt: new Date() } });
      if (!count) return null;
      await tx.transaction.create({
        data: {
          type: 'expense',
          amount: goal.targetAmount,
          currency: goal.user.currency,
          note: `${GOAL_PURCHASE}${goal.name}`,
          date: new Date(),
          categoryId: category.id,
          userId,
          paymentMethod: body.paymentMethod,
        },
      });
      return tx.savingGoal.findUniqueOrThrow({ where: { id: goal.id } });
    });
    if (!done) {
      res.status(400).json({ error: 'This goal is already completed' });
      return;
    }
    res.json(done);
  }),
);

// DELETE /api/finance/goals/:id
router.delete(
  '/goals/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const { count } = await prisma.savingGoal.deleteMany({ where: { id: req.params.id, userId: req.user!.userId } });
    if (!count) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    res.json({ message: 'Goal deleted' });
  }),
);

export default router;

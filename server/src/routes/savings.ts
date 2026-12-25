import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { amountField, dateField, pageQuery, paymentMethodField } from '../lib/fields';
import { handle, parseOr400, z } from '../lib/http';
import { undoToken } from '../lib/undo';

const router = Router();

// GET /api/finance/savings-deposits?page=&limit=
router.get(
  '/savings-deposits',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const { page, limit } = pageQuery.parse(req.query);
    const where = { userId: req.user!.userId };
    const [data, total] = await Promise.all([
      prisma.savingsDeposit.findMany({ where, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit }),
      prisma.savingsDeposit.count({ where }),
    ]);
    res.json({ data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  }),
);

const depositSchema = z.object({
  amount: amountField(),
  paymentMethod: paymentMethodField,
  note: z.string().trim().max(200, 'Keep the note under 200 characters').nullish(),
  date: dateField().optional(),
  /** Optional: earmark the deposit for one of the user's goals */
  goalId: z.string().nullish(),
});

// POST /api/finance/savings-deposits
router.post(
  '/savings-deposits',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(depositSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    if (body.goalId && !(await prisma.savingGoal.count({ where: { id: body.goalId, userId } }))) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }
    res.status(201).json(await prisma.savingsDeposit.create({ data: { ...body, goalId: body.goalId || null, note: body.note || null, userId } }));
  }),
);

// DELETE /api/finance/savings-deposits/:id
router.delete(
  '/savings-deposits/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const where = { id: req.params.id, userId: req.user!.userId };
    const row = await prisma.savingsDeposit.findFirst({ where });
    const { count } = await prisma.savingsDeposit.deleteMany({ where });
    if (!row || !count) {
      res.status(404).json({ error: 'Deposit not found' });
      return;
    }
    res.json({ message: 'Deposit deleted', undo: undoToken({ kind: 'deposit', row }) });
  }),
);

export default router;

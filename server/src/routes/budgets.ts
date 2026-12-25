import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { amountField, categoryOfType, monthQuery } from '../lib/fields';
import { handle, parseOr400, z } from '../lib/http';
import { monthRange } from '../lib/dates';
import { undoToken } from '../lib/undo';

const router = Router();
const NOT_FOUND = { error: 'Budget not found' };

// GET /api/finance/budgets?month=&year= — the month's budgets with what was spent (planned expenses don't count yet)
router.get(
  '/budgets',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const q = parseOr400(monthQuery, req.query, res);
    if (!q) return;
    const userId = req.user!.userId;
    const [budgets, spent] = await Promise.all([
      prisma.monthlyBudget.findMany({ where: { userId, ...q }, include: { category: true } }),
      prisma.transaction.groupBy({
        by: ['categoryId'],
        where: { userId, type: 'expense', isPending: false, date: monthRange(q.year, q.month) },
        _sum: { amount: true },
      }),
    ]);
    const spentBy = new Map(spent.map((s) => [s.categoryId, s._sum.amount ?? 0]));
    res.json(
      budgets.map((b) => {
        const used = spentBy.get(b.categoryId) ?? 0;
        return { ...b, spent: used, remaining: b.amount - used };
      }),
    );
  }),
);

// POST /api/finance/budgets — create the budget, or update it if the category already has one that month
router.post(
  '/budgets',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(monthQuery.extend({ amount: amountField(), categoryId: z.string({ error: 'Pick a category' }).min(1, 'Pick a category') }), req.body, res);
    if (!body) return;
    if (!(await categoryOfType(body.categoryId, 'expense'))) {
      res.status(400).json({ error: 'Pick a spending category', field: 'categoryId' });
      return;
    }
    const { amount, ...key } = { ...body, userId: req.user!.userId };
    const budget = await prisma.monthlyBudget.upsert({
      where: { categoryId_month_year_userId: key },
      update: { amount },
      create: { ...key, amount },
      include: { category: true },
    });
    res.status(201).json(budget);
  }),
);

// PUT /api/finance/budgets/:id — change the amount
router.put(
  '/budgets/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ amount: amountField() }), req.body, res);
    if (!body) return;
    const existing = await prisma.monthlyBudget.findFirst({ where: { id: req.params.id, userId: req.user!.userId } });
    if (!existing) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    res.json(await prisma.monthlyBudget.update({ where: { id: existing.id }, data: body, include: { category: true } }));
  }),
);

// DELETE /api/finance/budgets/:id
router.delete(
  '/budgets/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const where = { id: req.params.id, userId: req.user!.userId };
    const row = await prisma.monthlyBudget.findFirst({ where });
    const { count } = await prisma.monthlyBudget.deleteMany({ where });
    if (!row || !count) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    res.json({ undo: undoToken({ kind: 'budget', row }) });
  }),
);

export default router;

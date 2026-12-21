import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// GET /api/finance/budgets?month=X&year=Y — the month's budgets with the computed amount spent
router.get('/budgets', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { month, year } = req.query;

    if (!month || !year) {
      res.status(400).json({ error: 'Month and year are required' });
      return;
    }

    const m = parseInt(month as string, 10);
    const y = parseInt(year as string, 10);

    if (isNaN(m) || m < 1 || m > 12) {
      res.status(400).json({ error: 'Month must be between 1 and 12' });
      return;
    }

    // Date range for the given month
    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 1);

    // Fetch the user's budgets for the given month
    const budgets = await prisma.monthlyBudget.findMany({
      where: {
        userId: req.user!.userId,
        month: m,
        year: y,
      },
      include: { category: true },
    });

    // Compute total spent per category in that month
    const spentByCategory = await prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId: req.user!.userId,
        type: 'expense',
        date: { gte: startDate, lt: endDate },
      },
      _sum: { amount: true },
    });

    // Build a map for fast lookup
    const spentMap: Record<string, number> = {};
    spentByCategory.forEach((item) => {
      spentMap[item.categoryId] = item._sum.amount || 0;
    });

    // Enrich budgets with the amount spent
    const result = budgets.map((budget) => ({
      ...budget,
      spent: spentMap[budget.categoryId] || 0,
      remaining: budget.amount - (spentMap[budget.categoryId] || 0),
    }));

    res.status(200).json(result);
  } catch (err) {
    console.error('Failed to list budgets:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// POST /api/finance/budgets — create or update a budget (upsert)
router.post('/budgets', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { amount, month, year, categoryId } = req.body;

    if (!amount || !month || !year || !categoryId) {
      res.status(400).json({ error: 'Amount, month, year and category are required' });
      return;
    }

    if (typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'Amount must be a positive number' });
      return;
    }

    const m = parseInt(month, 10);
    const y = parseInt(year, 10);

    if (isNaN(m) || m < 1 || m > 12) {
      res.status(400).json({ error: 'Month must be between 1 and 12' });
      return;
    }

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      res.status(400).json({ error: 'That category does not exist' });
      return;
    }

    // Upsert — if a budget already exists for this combination, update it
    const budget = await prisma.monthlyBudget.upsert({
      where: {
        categoryId_month_year_userId: {
          categoryId,
          month: m,
          year: y,
          userId: req.user!.userId,
        },
      },
      update: { amount },
      create: {
        amount,
        month: m,
        year: y,
        categoryId,
        userId: req.user!.userId,
      },
      include: { category: true },
    });

    res.status(201).json(budget);
  } catch (err) {
    console.error('Failed to create budget:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// PUT /api/finance/budgets/:id — change the budget amount
router.put('/budgets/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { amount } = req.body;

    if (amount === undefined) {
      res.status(400).json({ error: 'Amount is required' });
      return;
    }

    if (typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'Amount must be a positive number' });
      return;
    }

    const existing = await prisma.monthlyBudget.findUnique({ where: { id } });
    if (!existing || existing.userId !== req.user!.userId) {
      res.status(404).json({ error: 'Budget not found' });
      return;
    }

    const updated = await prisma.monthlyBudget.update({
      where: { id },
      data: { amount },
      include: { category: true },
    });

    res.status(200).json(updated);
  } catch (err) {
    console.error('Failed to update budget:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// DELETE /api/finance/budgets/:id
router.delete('/budgets/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { count } = await prisma.monthlyBudget.deleteMany({ where: { id: req.params.id, userId: req.user!.userId } });
    if (!count) {
      res.status(404).json({ error: 'Budget not found' });
      return;
    }
    res.status(204).end();
  } catch (err) {
    console.error('Failed to delete budget:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

export default router;

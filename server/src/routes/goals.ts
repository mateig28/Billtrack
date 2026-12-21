import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

/** Accepts an ISO date string; null/'' clears it; anything unparsable is ignored. */
function parseDeadline(value: unknown): Date | null | undefined {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// Compute goal progress from the savings pool.
// Deposits marked for a goal count for that goal first; the rest of the pool fills goals in priority order.
async function calculateGoalProgress(userId: string) {
  const deposits = await prisma.savingsDeposit.findMany({ where: { userId }, select: { amount: true, goalId: true } });
  const totalDeposits = deposits.reduce((sum, d) => sum + d.amount, 0);

  // Active goals ordered by priority
  const goals = await prisma.savingGoal.findMany({
    where: { userId, isCompleted: false },
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
  });

  // Completed goals (their amount has left savings)
  const completedGoals = await prisma.savingGoal.findMany({
    where: { userId, isCompleted: true },
  });
  const completedAmount = completedGoals.reduce((sum, g) => sum + g.targetAmount, 0);

  // Pool available for goals = deposits - what was spent on completed goals
  let remainingPool = Math.max(0, totalDeposits - completedAmount);

  // 1) Earmarked deposits
  const earmarked = new Map<string, number>();
  for (const g of goals) {
    const tagged = deposits.filter((d) => d.goalId === g.id).reduce((sum, d) => sum + d.amount, 0);
    const take = Math.min(tagged, g.targetAmount, remainingPool);
    earmarked.set(g.id, take);
    remainingPool -= take;
  }

  // 2) The rest in priority order
  const goalsWithProgress = goals.map((goal) => {
    const base = earmarked.get(goal.id) ?? 0;
    const extra = Math.min(remainingPool, goal.targetAmount - base);
    remainingPool -= extra;
    const allocated = base + extra;
    const progressPercent = goal.targetAmount > 0
      ? Math.min(100, Math.round((allocated / goal.targetAmount) * 100))
      : 0;
    return { ...goal, currentAmount: allocated, progressPercent };
  });

  return goalsWithProgress;
}

// GET /api/finance/goals — list goals with progress computed from savings
router.get('/goals', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const activeGoals = await calculateGoalProgress(userId);

    // Completed goals (with currentAmount = targetAmount)
    const completedGoals = await prisma.savingGoal.findMany({
      where: { userId, isCompleted: true },
      orderBy: { completedAt: 'desc' },
    });

    const completedWithProgress = completedGoals.map((g) => ({
      ...g,
      currentAmount: g.targetAmount,
      progressPercent: 100,
    }));

    res.status(200).json([...activeGoals, ...completedWithProgress]);
  } catch (err) {
    console.error('Failed to list goals:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// POST /api/finance/goals — create a new goal
router.post('/goals', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { name, targetAmount, priority, deadline } = req.body;
    const userId = req.user!.userId;

    if (!name || targetAmount === undefined) {
      res.status(400).json({ error: 'Name and target amount are required' });
      return;
    }

    if (typeof targetAmount !== 'number' || targetAmount <= 0) {
      res.status(400).json({ error: 'Target amount must be a positive number' });
      return;
    }

    // If no priority is given, put it at the end
    let finalPriority = priority;
    if (finalPriority === undefined) {
      const maxGoal = await prisma.savingGoal.findFirst({
        where: { userId, isCompleted: false },
        orderBy: { priority: 'desc' },
      });
      finalPriority = (maxGoal?.priority ?? 0) + 1;
    }

    const goal = await prisma.savingGoal.create({
      data: {
        name,
        targetAmount,
        priority: finalPriority,
        deadline: parseDeadline(deadline) ?? null,
        userId,
      },
    });

    res.status(201).json(goal);
  } catch (err) {
    console.error('Failed to create goal:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// PUT /api/finance/goals/reorder — reorder goal priorities
router.put('/goals/reorder', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { orderedIds } = req.body as { orderedIds: string[] };
    const userId = req.user!.userId;

    if (!Array.isArray(orderedIds)) {
      res.status(400).json({ error: 'orderedIds must be an array' });
      return;
    }

    // Update priorities in order
    await prisma.$transaction(
      orderedIds.map((goalId, index) =>
        prisma.savingGoal.updateMany({
          where: { id: goalId, userId },
          data: { priority: index + 1 },
        })
      )
    );

    res.status(200).json({ message: 'Order updated' });
  } catch (err) {
    console.error('Failed to reorder goals:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// PUT /api/finance/goals/:id — update a goal
router.put('/goals/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, targetAmount, priority, deadline } = req.body;
    const userId = req.user!.userId;

    const existing = await prisma.savingGoal.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ error: "You don't have permission to edit this goal" });
      return;
    }

    if (targetAmount !== undefined && (typeof targetAmount !== 'number' || targetAmount <= 0)) {
      res.status(400).json({ error: 'Target amount must be a positive number' });
      return;
    }

    const updated = await prisma.savingGoal.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(targetAmount !== undefined && { targetAmount }),
        ...(priority !== undefined && { priority }),
        ...(deadline !== undefined && { deadline: parseDeadline(deadline) ?? null }),
      },
    });

    res.status(200).json(updated);
  } catch (err) {
    console.error('Failed to update goal:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// POST /api/finance/goals/:id/complete — mark a goal as bought + create an expense
router.post('/goals/:id/complete', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { paymentMethod } = req.body;
    const userId = req.user!.userId;

    if (!paymentMethod || !['cash', 'card'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Payment method ("cash" or "card") is required' });
      return;
    }

    const goal = await prisma.savingGoal.findUnique({ where: { id } });
    if (!goal) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }

    if (goal.userId !== userId) {
      res.status(403).json({ error: "You don't have permission to complete this goal" });
      return;
    }

    if (goal.isCompleted) {
      res.status(400).json({ error: 'This goal is already completed' });
      return;
    }

    // Find the first expense category to attach the transaction to
    // A finished goal is a purchase: record it under "Other" (fallback: first expense category)
    const expenseCategory =
      (await prisma.category.findFirst({ where: { type: 'expense', name: 'Other' } })) ??
      (await prisma.category.findFirst({ where: { type: 'expense' }, orderBy: { sortOrder: 'asc' } }));

    if (!expenseCategory) {
      res.status(500).json({ error: 'No expense categories found' });
      return;
    }

    // Mark the goal as completed and create the expense transaction atomically
    const [updatedGoal] = await prisma.$transaction([
      prisma.savingGoal.update({
        where: { id },
        data: { isCompleted: true, completedAt: new Date() },
      }),
      prisma.transaction.create({
        data: {
          type: 'expense',
          amount: goal.targetAmount,
          currency: 'EUR',
          note: `Goal completed: ${goal.name}`,
          date: new Date(),
          categoryId: expenseCategory.id,
          userId,
          paymentMethod,
        },
      }),
    ]);

    res.status(200).json(updatedGoal);
  } catch (err) {
    console.error('Failed to complete goal:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});


// DELETE /api/finance/goals/:id — delete a goal
router.delete('/goals/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;

    const existing = await prisma.savingGoal.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ error: "You don't have permission to delete this goal" });
      return;
    }

    await prisma.savingGoal.delete({ where: { id } });
    res.status(200).json({ message: 'Goal deleted' });
  } catch (err) {
    console.error('Failed to delete goal:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

export default router;

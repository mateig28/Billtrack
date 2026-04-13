import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// Calculează progresul goals-urilor pe baza pool-ului de economii (în ordinea priorității)
async function calculateGoalProgress(userId: string) {
  // Total depozite (toate timpurile)
  const depositsResult = await prisma.savingsDeposit.aggregate({
    where: { userId },
    _sum: { amount: true },
  });
  const totalDeposits = depositsResult._sum.amount ?? 0;

  // Goals active ordonate după prioritate
  const goals = await prisma.savingGoal.findMany({
    where: { userId, isCompleted: false },
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
  });

  // Goals completate (suma lor a ieșit din economii)
  const completedGoals = await prisma.savingGoal.findMany({
    where: { userId, isCompleted: true },
  });
  const completedAmount = completedGoals.reduce((sum, g) => sum + g.targetAmount, 0);

  // Pool disponibil pentru goals = depozite - ce s-a cheltuit pe goals completate
  let remainingPool = Math.max(0, totalDeposits - completedAmount);

  // Alocăm în ordinea priorității
  const goalsWithProgress = goals.map((goal) => {
    const allocated = Math.min(remainingPool, goal.targetAmount);
    remainingPool -= allocated;
    const progressPercent = goal.targetAmount > 0
      ? Math.min(100, Math.round((allocated / goal.targetAmount) * 100))
      : 0;
    return { ...goal, currentAmount: allocated, progressPercent };
  });

  return goalsWithProgress;
}

// GET /api/finance/goals — listează goals-urile cu progres calculat din economii
router.get('/goals', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const activeGoals = await calculateGoalProgress(userId);

    // Goals completate (cu currentAmount = targetAmount)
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
    console.error('Eroare la listarea goals-urilor:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// POST /api/finance/goals — creează un goal nou
router.post('/goals', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { name, targetAmount, priority } = req.body;
    const userId = req.user!.userId;

    if (!name || targetAmount === undefined) {
      res.status(400).json({ error: 'name și targetAmount sunt obligatorii' });
      return;
    }

    if (typeof targetAmount !== 'number' || targetAmount <= 0) {
      res.status(400).json({ error: 'targetAmount trebuie să fie un număr pozitiv' });
      return;
    }

    // Dacă nu se specifică prioritate, se pune la final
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
        userId,
      },
    });

    res.status(201).json(goal);
  } catch (err) {
    console.error('Eroare la crearea goal-ului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// PUT /api/finance/goals/:id — actualizează un goal
router.put('/goals/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, targetAmount, priority } = req.body;
    const userId = req.user!.userId;

    const existing = await prisma.savingGoal.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Goal-ul nu a fost găsit' });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ error: 'Nu ai permisiunea să editezi acest goal' });
      return;
    }

    if (targetAmount !== undefined && (typeof targetAmount !== 'number' || targetAmount <= 0)) {
      res.status(400).json({ error: 'targetAmount trebuie să fie un număr pozitiv' });
      return;
    }

    const updated = await prisma.savingGoal.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(targetAmount !== undefined && { targetAmount }),
        ...(priority !== undefined && { priority }),
      },
    });

    res.status(200).json(updated);
  } catch (err) {
    console.error('Eroare la editarea goal-ului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// POST /api/finance/goals/:id/complete — marchează goal ca cumpărat + generează cheltuială
router.post('/goals/:id/complete', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { paymentMethod } = req.body;
    const userId = req.user!.userId;

    if (!paymentMethod || !['cash', 'card'].includes(paymentMethod)) {
      res.status(400).json({ error: 'paymentMethod ("cash" sau "card") este obligatoriu' });
      return;
    }

    const goal = await prisma.savingGoal.findUnique({ where: { id } });
    if (!goal) {
      res.status(404).json({ error: 'Goal-ul nu a fost găsit' });
      return;
    }

    if (goal.userId !== userId) {
      res.status(403).json({ error: 'Nu ai permisiunea să completezi acest goal' });
      return;
    }

    if (goal.isCompleted) {
      res.status(400).json({ error: 'Goal-ul este deja completat' });
      return;
    }

    // Găsim prima categorie de tip expense pentru a lega tranzacția
    const expenseCategory = await prisma.category.findFirst({
      where: { type: 'expense' },
      orderBy: { sortOrder: 'asc' },
    });

    if (!expenseCategory) {
      res.status(500).json({ error: 'Nu există categorii de cheltuieli' });
      return;
    }

    // Marcăm goal-ul ca completat și creăm tranzacția de cheltuială simultan
    const [updatedGoal] = await prisma.$transaction([
      prisma.savingGoal.update({
        where: { id },
        data: { isCompleted: true, completedAt: new Date() },
      }),
      prisma.transaction.create({
        data: {
          type: 'expense',
          amount: goal.targetAmount,
          currency: 'RON',
          note: `Goal completat: ${goal.name}`,
          date: new Date(),
          categoryId: expenseCategory.id,
          userId,
          paymentMethod,
        },
      }),
    ]);

    res.status(200).json(updatedGoal);
  } catch (err) {
    console.error('Eroare la completarea goal-ului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// PUT /api/finance/goals/reorder — reordonează prioritățile goals-urilor
router.put('/goals/reorder', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { orderedIds } = req.body as { orderedIds: string[] };
    const userId = req.user!.userId;

    if (!Array.isArray(orderedIds)) {
      res.status(400).json({ error: 'orderedIds trebuie să fie un array' });
      return;
    }

    // Actualizăm prioritățile în ordine
    await prisma.$transaction(
      orderedIds.map((goalId, index) =>
        prisma.savingGoal.updateMany({
          where: { id: goalId, userId },
          data: { priority: index + 1 },
        })
      )
    );

    res.status(200).json({ message: 'Ordinea a fost actualizată' });
  } catch (err) {
    console.error('Eroare la reordonarea goals-urilor:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// DELETE /api/finance/goals/:id — șterge un goal
router.delete('/goals/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;

    const existing = await prisma.savingGoal.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Goal-ul nu a fost găsit' });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ error: 'Nu ai permisiunea să ștergi acest goal' });
      return;
    }

    await prisma.savingGoal.delete({ where: { id } });
    res.status(200).json({ message: 'Goal șters cu succes' });
  } catch (err) {
    console.error('Eroare la ștergerea goal-ului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

export default router;

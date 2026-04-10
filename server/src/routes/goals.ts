import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, requireAdmin, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// GET /api/finance/goals — listează goals-urile cu currentAmount calculat din tranzacții
router.get('/goals', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const goals = await prisma.savingGoal.findMany({
      where: { userId: req.user!.userId },
      include: { linkedSubcategory: true },
      orderBy: { createdAt: 'desc' },
    });

    // Calculăm currentAmount pentru fiecare goal bazat pe subcategoria linked
    const goalsWithProgress = await Promise.all(
      goals.map(async (goal) => {
        let currentAmount = 0;

        if (goal.linkedSubcategoryId) {
          // Suma tranzacțiilor de tip expense din subcategoria linked (economii)
          const result = await prisma.transaction.aggregate({
            where: {
              userId: req.user!.userId,
              subcategoryId: goal.linkedSubcategoryId,
              type: 'expense',
            },
            _sum: { amount: true },
          });
          currentAmount = result._sum.amount || 0;
        }

        return {
          ...goal,
          currentAmount,
          progressPercent: goal.targetAmount > 0
            ? Math.min(100, Math.round((currentAmount / goal.targetAmount) * 100))
            : 0,
        };
      })
    );

    res.status(200).json(goalsWithProgress);
  } catch (err) {
    console.error('Eroare la listarea goals-urilor:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// POST /api/finance/goals — creează un goal nou (doar admin)
router.post('/goals', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { name, targetAmount, deadline, linkedSubcategoryId } = req.body;

    if (!name || targetAmount === undefined) {
      res.status(400).json({ error: 'name și targetAmount sunt obligatorii' });
      return;
    }

    if (typeof targetAmount !== 'number' || targetAmount <= 0) {
      res.status(400).json({ error: 'targetAmount trebuie să fie un număr pozitiv' });
      return;
    }

    if (linkedSubcategoryId) {
      const subcategory = await prisma.subcategory.findUnique({ where: { id: linkedSubcategoryId } });
      if (!subcategory) {
        res.status(400).json({ error: 'Subcategoria specificată nu există' });
        return;
      }
    }

    const goal = await prisma.savingGoal.create({
      data: {
        name,
        targetAmount,
        deadline: deadline ? new Date(deadline) : null,
        linkedSubcategoryId: linkedSubcategoryId || null,
        userId: req.user!.userId,
      },
      include: { linkedSubcategory: true },
    });

    res.status(201).json(goal);
  } catch (err) {
    console.error('Eroare la crearea goal-ului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// PUT /api/finance/goals/:id — actualizează un goal (doar admin)
router.put('/goals/:id', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, targetAmount, deadline, linkedSubcategoryId, isCompleted } = req.body;

    const existing = await prisma.savingGoal.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Goal-ul nu a fost găsit' });
      return;
    }

    if (existing.userId !== req.user!.userId) {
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
        ...(deadline !== undefined && { deadline: deadline ? new Date(deadline) : null }),
        ...(linkedSubcategoryId !== undefined && { linkedSubcategoryId: linkedSubcategoryId || null }),
        ...(isCompleted !== undefined && { isCompleted }),
      },
      include: { linkedSubcategory: true },
    });

    res.status(200).json(updated);
  } catch (err) {
    console.error('Eroare la editarea goal-ului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// DELETE /api/finance/goals/:id — șterge un goal (doar admin)
router.delete('/goals/:id', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.savingGoal.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Goal-ul nu a fost găsit' });
      return;
    }

    if (existing.userId !== req.user!.userId) {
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

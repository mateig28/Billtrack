import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, requireAdmin, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// GET /api/finance/budgets?month=X&year=Y — bugetele lunii cu totalul cheltuit calculat
router.get('/budgets', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { month, year } = req.query;

    if (!month || !year) {
      res.status(400).json({ error: 'month și year sunt obligatorii' });
      return;
    }

    const m = parseInt(month as string, 10);
    const y = parseInt(year as string, 10);

    if (isNaN(m) || m < 1 || m > 12) {
      res.status(400).json({ error: 'month trebuie să fie între 1 și 12' });
      return;
    }

    // Intervalul de date pentru luna respectivă
    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 1);

    // Preia bugetele userului pentru luna specificată
    const budgets = await prisma.monthlyBudget.findMany({
      where: {
        userId: req.user!.userId,
        month: m,
        year: y,
      },
      include: { category: true },
    });

    // Calculează totalul cheltuit per categorie în luna respectivă
    const spentByCategory = await prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId: req.user!.userId,
        type: 'expense',
        date: { gte: startDate, lt: endDate },
      },
      _sum: { amount: true },
    });

    // Construim un map pentru lookup rapid
    const spentMap: Record<string, number> = {};
    spentByCategory.forEach((item) => {
      spentMap[item.categoryId] = item._sum.amount || 0;
    });

    // Îmbogățim bugetele cu totalul cheltuit
    const result = budgets.map((budget) => ({
      ...budget,
      spent: spentMap[budget.categoryId] || 0,
      remaining: budget.amount - (spentMap[budget.categoryId] || 0),
    }));

    res.status(200).json(result);
  } catch (err) {
    console.error('Eroare la listarea bugetelor:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// POST /api/finance/budgets — creează sau actualizează un buget (upsert, doar admin)
router.post('/budgets', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { amount, month, year, categoryId } = req.body;

    if (!amount || !month || !year || !categoryId) {
      res.status(400).json({ error: 'amount, month, year și categoryId sunt obligatorii' });
      return;
    }

    if (typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'amount trebuie să fie un număr pozitiv' });
      return;
    }

    const m = parseInt(month, 10);
    const y = parseInt(year, 10);

    if (isNaN(m) || m < 1 || m > 12) {
      res.status(400).json({ error: 'month trebuie să fie între 1 și 12' });
      return;
    }

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      res.status(400).json({ error: 'Categoria specificată nu există' });
      return;
    }

    // Upsert — dacă există deja un buget pentru această combinație, îl actualizează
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
    console.error('Eroare la crearea bugetului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// PUT /api/finance/budgets/:id — modifică suma bugetului (doar admin)
router.put('/budgets/:id', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { amount } = req.body;

    if (amount === undefined) {
      res.status(400).json({ error: 'amount este obligatoriu' });
      return;
    }

    if (typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'amount trebuie să fie un număr pozitiv' });
      return;
    }

    const existing = await prisma.monthlyBudget.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Bugetul nu a fost găsit' });
      return;
    }

    const updated = await prisma.monthlyBudget.update({
      where: { id },
      data: { amount },
      include: { category: true },
    });

    res.status(200).json(updated);
  } catch (err) {
    console.error('Eroare la editarea bugetului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

export default router;

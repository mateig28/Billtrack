import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// GET /api/finance/summary?month=X&year=Y — sumar financiar al lunii
router.get('/summary', authenticate, async (req: AuthRequest, res: Response) => {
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

    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 1);
    const userId = req.user!.userId;

    // Calculăm totaluri pe tip de tranzacție
    const totals = await prisma.transaction.groupBy({
      by: ['type'],
      where: {
        userId,
        date: { gte: startDate, lt: endDate },
      },
      _sum: { amount: true },
    });

    const totalIncome = totals.find((t) => t.type === 'income')?._sum.amount || 0;
    const totalExpenses = totals.find((t) => t.type === 'expense')?._sum.amount || 0;
    const totalSavings = totals.find((t) => t.type === 'savings')?._sum.amount || 0;

    // Calculăm totaluri per categorie pentru cheltuieli
    const byCategory = await prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        type: 'expense',
        date: { gte: startDate, lt: endDate },
      },
      _sum: { amount: true },
    });

    // Preia detaliile categoriilor și bugetele din lună
    const [categories, budgets] = await Promise.all([
      prisma.category.findMany({
        where: { id: { in: byCategory.map((b) => b.categoryId) } },
      }),
      prisma.monthlyBudget.findMany({
        where: {
          userId,
          month: m,
          year: y,
        },
      }),
    ]);

    // Construim un map de buget per categorie
    const budgetMap: Record<string, number> = {};
    budgets.forEach((b) => {
      budgetMap[b.categoryId] = b.amount;
    });

    // Construim răspunsul per categorie
    const byCategoryResult = byCategory.map((item) => {
      const category = categories.find((c) => c.id === item.categoryId);
      const total = item._sum.amount || 0;
      const budgetAmount = budgetMap[item.categoryId] ?? null;
      const percentUsed = budgetAmount ? Math.round((total / budgetAmount) * 100) : null;

      return {
        categoryId: item.categoryId,
        categoryName: category?.name || 'Necunoscut',
        categoryIcon: category?.icon || null,
        categoryColor: category?.color || null,
        total,
        budgetAmount,
        percentUsed,
      };
    });

    res.status(200).json({
      totalIncome,
      totalExpenses,
      totalSavings,
      balance: totalIncome - totalExpenses,
      byCategory: byCategoryResult,
    });
  } catch (err) {
    console.error('Eroare la calcularea sumarului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// GET /api/finance/trends?months=6 — evoluție pe ultimele N luni
router.get('/trends', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const months = parseInt((req.query.months as string) || '6', 10);

    if (isNaN(months) || months < 1 || months > 24) {
      res.status(400).json({ error: 'months trebuie să fie între 1 și 24' });
      return;
    }

    const userId = req.user!.userId;
    const now = new Date();
    const results = [];

    // Iterăm înapoi prin lunile cerute
    for (let i = months - 1; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const m = date.getMonth() + 1;
      const y = date.getFullYear();
      const startDate = new Date(y, m - 1, 1);
      const endDate = new Date(y, m, 1);

      const totals = await prisma.transaction.groupBy({
        by: ['type'],
        where: {
          userId,
          date: { gte: startDate, lt: endDate },
        },
        _sum: { amount: true },
      });

      const totalIncome = totals.find((t) => t.type === 'income')?._sum.amount || 0;
      const totalExpenses = totals.find((t) => t.type === 'expense')?._sum.amount || 0;
      const totalSavings = totals.find((t) => t.type === 'savings')?._sum.amount || 0;

      results.push({
        month: m,
        year: y,
        totalIncome,
        totalExpenses,
        totalSavings,
        balance: totalIncome - totalExpenses,
      });
    }

    res.status(200).json(results);
  } catch (err) {
    console.error('Eroare la calcularea trendurilor:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

export default router;

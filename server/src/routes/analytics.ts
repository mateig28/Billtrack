import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// GET /api/finance/balance — all-time balance (independent of month)
// Available money = Σ income - Σ savings deposits - Σ expenses
// Total savings = Σ deposits - Σ completed goals (targetAmount)
router.get('/balance', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;

    const [incomeTotals, expenseTotals, depositsResult, completedGoals] = await Promise.all([
      // Total income (all time, excluding pending)
      prisma.transaction.aggregate({
        where: { userId, type: 'income', isPending: false },
        _sum: { amount: true },
      }),
      // Total expenses (all time, excluding pending)
      prisma.transaction.aggregate({
        where: { userId, type: 'expense', isPending: false },
        _sum: { amount: true },
      }),
      // Total savings deposits
      prisma.savingsDeposit.aggregate({
        where: { userId },
        _sum: { amount: true },
      }),
      // Completed goals
      prisma.savingGoal.findMany({
        where: { userId, isCompleted: true },
        select: { targetAmount: true },
      }),
    ]);

    const totalIncome = incomeTotals._sum.amount ?? 0;
    const totalExpenses = expenseTotals._sum.amount ?? 0;
    const totalDeposits = depositsResult._sum.amount ?? 0;
    const completedGoalsAmount = completedGoals.reduce((sum, g) => sum + g.targetAmount, 0);

    // Total savings = deposits - purchased goals (that money left savings)
    const totalSavings = Math.max(0, totalDeposits - completedGoalsAmount);

    // Buying a finished goal records an expense, but that money comes out of savings, not out of the
    // available balance again: give it back here, by the method it was paid with.
    const goalPurchases = await prisma.transaction.groupBy({
      by: ['paymentMethod'],
      where: { userId, type: 'expense', isPending: false, note: { startsWith: 'Goal completed: ' } },
      _sum: { amount: true },
    });
    const fromSavings = (method?: string) =>
      goalPurchases.filter((g) => !method || g.paymentMethod === method).reduce((sum, g) => sum + (g._sum.amount ?? 0), 0);

    // Available = income - deposits - expenses
    const available = totalIncome - totalDeposits - totalExpenses + fromSavings();

    // Cash/card breakdown
    const [cashIncome, cardIncome, cashExpenses, cardExpenses, cashDeposits, cardDeposits, pendingExpensesResult, pendingIncomesResult] =
      await Promise.all([
        prisma.transaction.aggregate({
          where: { userId, type: 'income', paymentMethod: 'cash', isPending: false },
          _sum: { amount: true },
        }),
        prisma.transaction.aggregate({
          where: { userId, type: 'income', paymentMethod: 'card', isPending: false },
          _sum: { amount: true },
        }),
        prisma.transaction.aggregate({
          where: { userId, type: 'expense', paymentMethod: 'cash', isPending: false },
          _sum: { amount: true },
        }),
        prisma.transaction.aggregate({
          where: { userId, type: 'expense', paymentMethod: 'card', isPending: false },
          _sum: { amount: true },
        }),
        prisma.savingsDeposit.aggregate({
          where: { userId, paymentMethod: 'cash' },
          _sum: { amount: true },
        }),
        prisma.savingsDeposit.aggregate({
          where: { userId, paymentMethod: 'card' },
          _sum: { amount: true },
        }),
        // Totals for planned (pending) transactions
        prisma.transaction.aggregate({
          where: { userId, type: 'expense', isPending: true },
          _sum: { amount: true },
        }),
        prisma.transaction.aggregate({
          where: { userId, type: 'income', isPending: true },
          _sum: { amount: true },
        }),
      ]);

    const cashBalance =
      (cashIncome._sum.amount ?? 0) -
      (cashDeposits._sum.amount ?? 0) -
      (cashExpenses._sum.amount ?? 0) +
      fromSavings('cash');

    const cardBalance =
      (cardIncome._sum.amount ?? 0) -
      (cardDeposits._sum.amount ?? 0) -
      (cardExpenses._sum.amount ?? 0) +
      fromSavings('card');

    res.status(200).json({
      totalIncome,
      totalExpenses,
      totalDeposits,
      totalSavings,
      completedGoalsAmount,
      available,
      cashBalance,
      cardBalance,
      pendingExpenses: pendingExpensesResult._sum.amount ?? 0,
      pendingIncomes: pendingIncomesResult._sum.amount ?? 0,
    });
  } catch (err) {
    console.error('Failed to compute balance:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// GET /api/finance/summary?month=X&year=Y — financial summary for the month
router.get('/summary', authenticate, async (req: AuthRequest, res: Response) => {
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

    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 1);
    const userId = req.user!.userId;

    const [totals, depositsResult] = await Promise.all([
      prisma.transaction.groupBy({
        by: ['type'],
        where: { userId, date: { gte: startDate, lt: endDate }, isPending: false },
        _sum: { amount: true },
      }),
      prisma.savingsDeposit.aggregate({
        where: { userId, date: { gte: startDate, lt: endDate } },
        _sum: { amount: true },
      }),
    ]);

    const totalIncome = totals.find((t) => t.type === 'income')?._sum.amount ?? 0;
    const totalExpenses = totals.find((t) => t.type === 'expense')?._sum.amount ?? 0;
    const totalSavings = depositsResult._sum.amount ?? 0;

    // Expenses by category (for the donut chart)
    const byCategory = await prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { userId, type: 'expense', date: { gte: startDate, lt: endDate }, isPending: false },
      _sum: { amount: true },
    });

    const categories = await prisma.category.findMany({
      where: { id: { in: byCategory.map((b) => b.categoryId) } },
    });

    const byCategoryResult = byCategory.map((item) => {
      const category = categories.find((c) => c.id === item.categoryId);
      return {
        categoryId: item.categoryId,
        categoryName: category?.name || 'Unknown',
        categoryIcon: category?.icon || null,
        categoryColor: category?.color || null,
        total: item._sum.amount ?? 0,
        budgetAmount: null,
        percentUsed: null,
      };
    });

    res.status(200).json({
      totalIncome,
      totalExpenses,
      totalSavings,
      balance: totalIncome - totalExpenses - totalSavings,
      byCategory: byCategoryResult,
    });
  } catch (err) {
    console.error('Failed to compute summary:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// GET /api/finance/trends?months=6 — trend over the last N months
router.get('/trends', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const months = parseInt((req.query.months as string) || '6', 10);

    if (isNaN(months) || months < 1 || months > 24) {
      res.status(400).json({ error: 'Months must be between 1 and 24' });
      return;
    }

    const userId = req.user!.userId;
    const now = new Date();
    const results = [];

    for (let i = months - 1; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const m = date.getMonth() + 1;
      const y = date.getFullYear();
      const startDate = new Date(y, m - 1, 1);
      const endDate = new Date(y, m, 1);

      const [totals, depositsResult] = await Promise.all([
        prisma.transaction.groupBy({
          by: ['type'],
          where: { userId, date: { gte: startDate, lt: endDate }, isPending: false },
          _sum: { amount: true },
        }),
        prisma.savingsDeposit.aggregate({
          where: { userId, date: { gte: startDate, lt: endDate } },
          _sum: { amount: true },
        }),
      ]);

      const totalIncome = totals.find((t) => t.type === 'income')?._sum.amount ?? 0;
      const totalExpenses = totals.find((t) => t.type === 'expense')?._sum.amount ?? 0;
      const totalSavings = depositsResult._sum.amount ?? 0;

      results.push({
        month: m,
        year: y,
        totalIncome,
        totalExpenses,
        totalSavings,
        balance: totalIncome - totalExpenses - totalSavings,
      });
    }

    res.status(200).json(results);
  } catch (err) {
    console.error('Failed to compute trends:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// GET /api/finance/daily?month=X&year=Y — daily breakdown for a month
router.get('/daily', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { month, year } = req.query;
    if (!month || !year) {
      res.status(400).json({ error: 'Month and year are required' });
      return;
    }

    const m = parseInt(month as string, 10);
    const y = parseInt(year as string, 10);
    const userId = req.user!.userId;
    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 1);

    const [transactions, deposits] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId, date: { gte: startDate, lt: endDate }, isPending: false },
        orderBy: { date: 'asc' },
      }),
      prisma.savingsDeposit.findMany({
        where: { userId, date: { gte: startDate, lt: endDate } },
        orderBy: { date: 'asc' },
      }),
    ]);

    // Group by day
    const daysInMonth = new Date(y, m, 0).getDate();
    const daily = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dayStart = new Date(y, m - 1, d);
      const dayEnd = new Date(y, m - 1, d + 1);

      const dayTxns = transactions.filter(
        (t) => t.date >= dayStart && t.date < dayEnd
      );
      const dayDeposits = deposits.filter(
        (t) => t.date >= dayStart && t.date < dayEnd
      );

      const income = dayTxns.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
      const expenses = dayTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
      const savings = dayDeposits.reduce((s, t) => s + t.amount, 0);

      if (income > 0 || expenses > 0 || savings > 0) {
        daily.push({ day: d, month: m, year: y, income, expenses, savings });
      }
    }

    res.status(200).json(daily);
  } catch (err) {
    console.error('Failed to compute daily data:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

export default router;

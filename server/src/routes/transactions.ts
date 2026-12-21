import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// POST /api/finance/transactions — create a new transaction (any authenticated user)
router.post('/transactions', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { type, amount, currency, note, date, categoryId, subcategoryId, paymentMethod, isPending, merchant } = req.body;

    if (!type || amount === undefined || !categoryId) {
      res.status(400).json({ error: 'Type, amount and category are required' });
      return;
    }

    if (!['income', 'expense', 'savings'].includes(type)) {
      res.status(400).json({ error: 'Type must be "income", "expense" or "savings"' });
      return;
    }

    if (typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'Amount must be a positive number' });
      return;
    }

    if (paymentMethod && !['cash', 'card'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Payment method must be "cash" or "card"' });
      return;
    }

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      res.status(400).json({ error: 'That category does not exist' });
      return;
    }

    const transaction = await prisma.transaction.create({
      data: {
        type,
        amount,
        currency: currency || 'EUR',
        note: note || null,
        merchant: typeof merchant === 'string' && merchant.trim() ? merchant.trim().slice(0, 80) : null,
        date: date ? new Date(date) : new Date(),
        categoryId,
        subcategoryId: subcategoryId || null,
        userId: req.user!.userId,
        paymentMethod: paymentMethod || null,
        isPending: isPending === true,
      },
      include: {
        category: true,
        subcategory: true,
      },
    });

    res.status(201).json(transaction);
  } catch (err) {
    console.error('Failed to create transaction:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// GET /api/finance/transactions — list with filters and pagination
// Query param `pending=true` returns planned transactions, otherwise regular ones
router.get('/transactions', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const {
      month,
      year,
      type,
      categoryId,
      pending,
      page = '1',
      limit = '20',
    } = req.query;

    const pageNum = parseInt(page as string, 10) || 1;
    const limitNum = parseInt(limit as string, 10) || 20;
    const skip = (pageNum - 1) * limitNum;

    const showPending = pending === 'true';

    const where: Record<string, unknown> = {
      userId: req.user!.userId,
      isPending: showPending,
    };

    if (type) where.type = type;
    if (categoryId) where.categoryId = categoryId;

    if (month && year) {
      const m = parseInt(month as string, 10);
      const y = parseInt(year as string, 10);
      const startDate = new Date(y, m - 1, 1);
      const endDate = new Date(y, m, 1);
      where.date = { gte: startDate, lt: endDate };
    } else if (year) {
      const y = parseInt(year as string, 10);
      where.date = { gte: new Date(y, 0, 1), lt: new Date(y + 1, 0, 1) };
    }

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        include: { category: true, subcategory: true },
        orderBy: { date: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.transaction.count({ where }),
    ]);

    res.status(200).json({
      data: transactions,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    console.error('Failed to list transactions:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// PUT /api/finance/transactions/:id — edit your own transaction
router.put('/transactions/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.transaction.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    if (existing.userId !== req.user!.userId) {
      res.status(403).json({ error: "You don't have permission to edit this transaction" });
      return;
    }

    const { type, amount, currency, note, date, categoryId, subcategoryId, paymentMethod, isPending, merchant } = req.body;

    if (type && !['income', 'expense', 'savings'].includes(type)) {
      res.status(400).json({ error: 'Type must be "income", "expense" or "savings"' });
      return;
    }

    if (amount !== undefined && (typeof amount !== 'number' || amount <= 0)) {
      res.status(400).json({ error: 'Amount must be a positive number' });
      return;
    }

    if (paymentMethod && !['cash', 'card'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Payment method must be "cash" or "card"' });
      return;
    }

    if (categoryId) {
      const category = await prisma.category.findUnique({ where: { id: categoryId } });
      if (!category) {
        res.status(400).json({ error: 'That category does not exist' });
        return;
      }
    }

    const updated = await prisma.transaction.update({
      where: { id },
      data: {
        ...(type && { type }),
        ...(amount !== undefined && { amount }),
        ...(currency && { currency }),
        ...(note !== undefined && { note }),
        ...(merchant !== undefined && { merchant: typeof merchant === 'string' && merchant.trim() ? merchant.trim().slice(0, 80) : null }),
        ...(date && { date: new Date(date) }),
        ...(categoryId && { categoryId }),
        ...(subcategoryId !== undefined && { subcategoryId: subcategoryId || null }),
        ...(paymentMethod !== undefined && { paymentMethod: paymentMethod || null }),
        ...(isPending !== undefined && { isPending: isPending === true }),
      },
      include: { category: true, subcategory: true },
    });

    res.status(200).json(updated);
  } catch (err) {
    console.error('Failed to update transaction:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// POST /api/finance/transactions/:id/complete — mark a planned transaction as done
// Date becomes today, isPending becomes false → the transaction counts toward the balance
router.post('/transactions/:id/complete', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.transaction.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    if (existing.userId !== req.user!.userId) {
      res.status(403).json({ error: "You don't have permission to change this transaction" });
      return;
    }
    if (!existing.isPending) {
      res.status(400).json({ error: 'This transaction is not planned' });
      return;
    }

    const completed = await prisma.transaction.update({
      where: { id },
      data: {
        isPending: false,
        date: new Date(),
      },
      include: { category: true, subcategory: true },
    });

    res.status(200).json(completed);
  } catch (err) {
    console.error('Failed to complete planned transaction:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// DELETE /api/finance/transactions/:id — delete your own transaction
router.delete('/transactions/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.transaction.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    if (existing.userId !== req.user!.userId) {
      res.status(403).json({ error: "You don't have permission to delete this transaction" });
      return;
    }

    await prisma.transaction.delete({ where: { id } });
    res.status(200).json({ message: 'Transaction deleted' });
  } catch (err) {
    console.error('Failed to delete transaction:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

export default router;

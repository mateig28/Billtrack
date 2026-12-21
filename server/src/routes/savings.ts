import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// GET /api/finance/savings-deposits — list the user's savings deposits
router.get('/savings-deposits', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const { page = '1', limit = '20' } = req.query;

    const pageNum = parseInt(page as string, 10) || 1;
    const limitNum = parseInt(limit as string, 10) || 20;
    const skip = (pageNum - 1) * limitNum;

    const [deposits, total] = await Promise.all([
      prisma.savingsDeposit.findMany({
        where: { userId },
        orderBy: { date: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.savingsDeposit.count({ where: { userId } }),
    ]);

    res.status(200).json({
      data: deposits,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    console.error('Failed to list deposits:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// POST /api/finance/savings-deposits — add a new deposit
router.post('/savings-deposits', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { amount, paymentMethod, note, date } = req.body;
    const userId = req.user!.userId;

    if (!amount || typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'Amount must be a positive number' });
      return;
    }

    if (!paymentMethod || !['cash', 'card'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Payment method must be "cash" or "card"' });
      return;
    }

    const deposit = await prisma.savingsDeposit.create({
      data: {
        amount,
        paymentMethod,
        note: note || null,
        date: date ? new Date(date) : new Date(),
        userId,
      },
    });

    res.status(201).json(deposit);
  } catch (err) {
    console.error('Failed to create deposit:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// DELETE /api/finance/savings-deposits/:id — delete a deposit
router.delete('/savings-deposits/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;

    const existing = await prisma.savingsDeposit.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Deposit not found' });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ error: "You don't have permission to delete this deposit" });
      return;
    }

    await prisma.savingsDeposit.delete({ where: { id } });
    res.status(200).json({ message: 'Deposit deleted' });
  } catch (err) {
    console.error('Failed to delete deposit:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

export default router;

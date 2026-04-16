import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// POST /api/finance/transactions — creează o tranzacție nouă (orice user autentificat)
router.post('/transactions', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { type, amount, currency, note, date, categoryId, subcategoryId, paymentMethod, isPending } = req.body;

    if (!type || amount === undefined || !categoryId) {
      res.status(400).json({ error: 'type, amount și categoryId sunt obligatorii' });
      return;
    }

    if (!['income', 'expense', 'savings'].includes(type)) {
      res.status(400).json({ error: 'type trebuie să fie "income", "expense" sau "savings"' });
      return;
    }

    if (typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'amount trebuie să fie un număr pozitiv' });
      return;
    }

    if (paymentMethod && !['cash', 'card'].includes(paymentMethod)) {
      res.status(400).json({ error: 'paymentMethod trebuie să fie "cash" sau "card"' });
      return;
    }

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      res.status(400).json({ error: 'Categoria specificată nu există' });
      return;
    }

    const transaction = await prisma.transaction.create({
      data: {
        type,
        amount,
        currency: currency || 'RON',
        note: note || null,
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
    console.error('Eroare la crearea tranzacției:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// GET /api/finance/transactions — listare cu filtre și paginare
// Query param `pending=true` returnează tranzacțiile planificate, altfel le returnează pe cele normale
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
    console.error('Eroare la listarea tranzacțiilor:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// PUT /api/finance/transactions/:id — editează propria tranzacție
router.put('/transactions/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.transaction.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Tranzacția nu a fost găsită' });
      return;
    }
    if (existing.userId !== req.user!.userId) {
      res.status(403).json({ error: 'Nu ai permisiunea să editezi această tranzacție' });
      return;
    }

    const { type, amount, currency, note, date, categoryId, subcategoryId, paymentMethod, isPending } = req.body;

    if (type && !['income', 'expense', 'savings'].includes(type)) {
      res.status(400).json({ error: 'type trebuie să fie "income", "expense" sau "savings"' });
      return;
    }

    if (amount !== undefined && (typeof amount !== 'number' || amount <= 0)) {
      res.status(400).json({ error: 'amount trebuie să fie un număr pozitiv' });
      return;
    }

    if (paymentMethod && !['cash', 'card'].includes(paymentMethod)) {
      res.status(400).json({ error: 'paymentMethod trebuie să fie "cash" sau "card"' });
      return;
    }

    if (categoryId) {
      const category = await prisma.category.findUnique({ where: { id: categoryId } });
      if (!category) {
        res.status(400).json({ error: 'Categoria specificată nu există' });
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
    console.error('Eroare la editarea tranzacției:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// POST /api/finance/transactions/:id/complete — marchează o tranzacție planificată ca done
// Data devine azi, isPending devine false → tranzacția intră în sold
router.post('/transactions/:id/complete', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.transaction.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Tranzacția nu a fost găsită' });
      return;
    }
    if (existing.userId !== req.user!.userId) {
      res.status(403).json({ error: 'Nu ai permisiunea să modifici această tranzacție' });
      return;
    }
    if (!existing.isPending) {
      res.status(400).json({ error: 'Tranzacția nu este planificată' });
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
    console.error('Eroare la completarea tranzacției planificate:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// DELETE /api/finance/transactions/:id — șterge propria tranzacție
router.delete('/transactions/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.transaction.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Tranzacția nu a fost găsită' });
      return;
    }
    if (existing.userId !== req.user!.userId) {
      res.status(403).json({ error: 'Nu ai permisiunea să ștergi această tranzacție' });
      return;
    }

    await prisma.transaction.delete({ where: { id } });
    res.status(200).json({ message: 'Tranzacție ștearsă cu succes' });
  } catch (err) {
    console.error('Eroare la ștergerea tranzacției:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

export default router;

import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, requireAdmin, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// Copy the template subcategories (userId=null) for a given user
async function ensureUserSubcategories(userId: string) {
  // Check whether the user already has their own subcategories
  const count = await prisma.subcategory.count({ where: { userId } });
  if (count > 0) return;

  // Copy all templates (userId=null)
  const templates = await prisma.subcategory.findMany({ where: { userId: null } });
  if (templates.length === 0) return;

  await prisma.subcategory.createMany({
    data: templates.map((t) => ({
      name: t.name,
      categoryId: t.categoryId,
      sortOrder: t.sortOrder,
      userId,
    })),
  });
}

// GET /api/finance/categories — categories with the current user's subcategories
router.get('/categories', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;

    // Make sure the user has their own subcategories (copied from templates on first access)
    await ensureUserSubcategories(userId);

    const categories = await prisma.category.findMany({
      include: {
        subcategories: {
          where: { userId },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: { sortOrder: 'asc' },
    });

    res.status(200).json(categories);
  } catch (err) {
    console.error('Failed to list categories:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// POST /api/finance/categories — create a new category (admin only)
router.post('/categories', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { name, type, icon, color, sortOrder } = req.body;

    if (!name || !type) {
      res.status(400).json({ error: 'Name and type are required' });
      return;
    }

    if (!['income', 'expense'].includes(type)) {
      res.status(400).json({ error: 'Type must be "income" or "expense"' });
      return;
    }

    const category = await prisma.category.create({
      data: {
        name,
        type,
        icon: icon || null,
        color: color || null,
        sortOrder: sortOrder || 0,
        isDefault: false,
      },
    });

    res.status(201).json(category);
  } catch (err) {
    console.error('Failed to create category:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// PUT /api/finance/categories/:id — edit a category (admin only)
router.put('/categories/:id', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, type, icon, color, sortOrder } = req.body;

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }

    if (type && !['income', 'expense'].includes(type)) {
      res.status(400).json({ error: 'Type must be "income" or "expense"' });
      return;
    }

    const updated = await prisma.category.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(type && { type }),
        ...(icon !== undefined && { icon }),
        ...(color !== undefined && { color }),
        ...(sortOrder !== undefined && { sortOrder }),
      },
      include: {
        subcategories: {
          where: { userId: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    res.status(200).json(updated);
  } catch (err) {
    console.error('Failed to update category:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// DELETE /api/finance/categories/:id — delete a category (admin only)
router.delete('/categories/:id', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }

    if (existing.isDefault) {
      res.status(400).json({ error: "You can't delete a default category" });
      return;
    }

    const transactionCount = await prisma.transaction.count({ where: { categoryId: id } });
    if (transactionCount > 0) {
      res.status(400).json({ error: "You can't delete a category that still has transactions" });
      return;
    }

    await prisma.category.delete({ where: { id } });
    res.status(200).json({ message: 'Category deleted' });
  } catch (err) {
    console.error('Failed to delete category:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// POST /api/finance/subcategories — create a personal subcategory (any user)
router.post('/subcategories', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { name, categoryId, sortOrder } = req.body;
    const userId = req.user!.userId;

    if (!name || !categoryId) {
      res.status(400).json({ error: 'Name and category are required' });
      return;
    }

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      res.status(400).json({ error: 'That category does not exist' });
      return;
    }

    // Compute sortOrder automatically if not given
    let order = sortOrder;
    if (order === undefined) {
      const last = await prisma.subcategory.findFirst({
        where: { categoryId, userId },
        orderBy: { sortOrder: 'desc' },
      });
      order = (last?.sortOrder ?? 0) + 1;
    }

    const subcategory = await prisma.subcategory.create({
      data: { name, categoryId, sortOrder: order, userId },
    });

    res.status(201).json(subcategory);
  } catch (err) {
    console.error('Failed to create subcategory:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// PUT /api/finance/subcategories/:id — edit your own subcategory
router.put('/subcategories/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { name, sortOrder } = req.body;

    const existing = await prisma.subcategory.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Subcategory not found' });
      return;
    }

    // Users can only edit their own subcategories
    if (existing.userId !== userId) {
      res.status(403).json({ error: "You don't have permission to edit this subcategory" });
      return;
    }

    const updated = await prisma.subcategory.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(sortOrder !== undefined && { sortOrder }),
      },
    });

    res.status(200).json(updated);
  } catch (err) {
    console.error('Failed to update subcategory:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// DELETE /api/finance/subcategories/:id — delete your own subcategory
router.delete('/subcategories/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;

    const existing = await prisma.subcategory.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Subcategory not found' });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ error: "You don't have permission to delete this subcategory" });
      return;
    }

    const transactionCount = await prisma.transaction.count({ where: { subcategoryId: id } });
    if (transactionCount > 0) {
      res.status(400).json({ error: "You can't delete a subcategory that still has transactions" });
      return;
    }

    await prisma.subcategory.delete({ where: { id } });
    res.status(200).json({ message: 'Subcategory deleted' });
  } catch (err) {
    console.error('Failed to delete subcategory:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

export { ensureUserSubcategories };
export default router;

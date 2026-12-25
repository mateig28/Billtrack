import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';

import { FRIENDS_CATEGORY } from '../social/constants';

const router = Router();
const NOT_FOUND = { error: 'Subcategory not found' };

/** First visit: give the user their own copy of the template subcategories (userId = null). */
async function ensureUserSubcategories(userId: string) {
  if ((await prisma.subcategory.count({ where: { userId } })) > 0) return;
  const templates = await prisma.subcategory.findMany({ where: { userId: null } });
  if (!templates.length) return;
  await prisma.subcategory.createMany({ data: templates.map((t) => ({ name: t.name, categoryId: t.categoryId, sortOrder: t.sortOrder, userId })) });
}

// GET /api/finance/categories — categories with the current user's subcategories
router.get(
  '/categories',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    await ensureUserSubcategories(userId);
    res.json(
      await prisma.category.findMany({
        where: { name: { not: FRIENDS_CATEGORY } },
        include: { subcategories: { where: { userId }, orderBy: { sortOrder: 'asc' } } },
        orderBy: { sortOrder: 'asc' },
      }),
    );
  }),
);

const name = z.string({ error: 'Give it a name' }).trim().min(1, 'Give it a name').max(50, 'Keep the name under 50 characters');

// POST /api/finance/subcategories
router.post(
  '/subcategories',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ name, categoryId: z.string({ error: 'Pick a category' }).min(1, 'Pick a category') }), req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    if (!(await prisma.category.count({ where: { id: body.categoryId } }))) {
      res.status(400).json({ error: 'That category does not exist' });
      return;
    }
    const last = await prisma.subcategory.findFirst({ where: { categoryId: body.categoryId, userId }, orderBy: { sortOrder: 'desc' } });
    res.status(201).json(await prisma.subcategory.create({ data: { ...body, sortOrder: (last?.sortOrder ?? 0) + 1, userId } }));
  }),
);

// PUT /api/finance/subcategories/:id — rename
router.put(
  '/subcategories/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ name }), req.body, res);
    if (!body) return;
    const existing = await prisma.subcategory.findFirst({ where: { id: req.params.id, userId: req.user!.userId } });
    if (!existing) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    res.json(await prisma.subcategory.update({ where: { id: existing.id }, data: body }));
  }),
);

// DELETE /api/finance/subcategories/:id
router.delete(
  '/subcategories/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const existing = await prisma.subcategory.findFirst({ where: { id: req.params.id, userId: req.user!.userId }, include: { _count: { select: { transactions: true } } } });
    if (!existing) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    if (existing._count.transactions > 0) {
      res.status(400).json({ error: "You can't delete a subcategory that still has transactions" });
      return;
    }
    await prisma.subcategory.delete({ where: { id: existing.id } });
    res.json({ message: 'Subcategory deleted' });
  }),
);

export default router;

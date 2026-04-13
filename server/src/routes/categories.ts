import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, requireAdmin, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// Copiază subcategoriile template (userId=null) pentru un user dat
async function ensureUserSubcategories(userId: string) {
  // Verifică dacă userul are deja subcategorii proprii
  const count = await prisma.subcategory.count({ where: { userId } });
  if (count > 0) return;

  // Copiază toate template-urile (userId=null)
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

// GET /api/finance/categories — categorii cu subcategoriile userului curent
router.get('/categories', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;

    // Asigurăm că userul are subcategorii proprii (copiate din template la primul acces)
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
    console.error('Eroare la listarea categoriilor:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// POST /api/finance/categories — creează o categorie nouă (doar admin)
router.post('/categories', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { name, type, icon, color, sortOrder } = req.body;

    if (!name || !type) {
      res.status(400).json({ error: 'name și type sunt obligatorii' });
      return;
    }

    if (!['income', 'expense'].includes(type)) {
      res.status(400).json({ error: 'type trebuie să fie "income" sau "expense"' });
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
    console.error('Eroare la crearea categoriei:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// PUT /api/finance/categories/:id — editează o categorie (doar admin)
router.put('/categories/:id', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, type, icon, color, sortOrder } = req.body;

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Categoria nu a fost găsită' });
      return;
    }

    if (type && !['income', 'expense'].includes(type)) {
      res.status(400).json({ error: 'type trebuie să fie "income" sau "expense"' });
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
    console.error('Eroare la editarea categoriei:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// DELETE /api/finance/categories/:id — șterge categoria (doar admin)
router.delete('/categories/:id', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Categoria nu a fost găsită' });
      return;
    }

    if (existing.isDefault) {
      res.status(400).json({ error: 'Nu poți șterge o categorie default' });
      return;
    }

    const transactionCount = await prisma.transaction.count({ where: { categoryId: id } });
    if (transactionCount > 0) {
      res.status(400).json({ error: 'Nu poți șterge o categorie cu tranzacții asociate' });
      return;
    }

    await prisma.category.delete({ where: { id } });
    res.status(200).json({ message: 'Categorie ștearsă cu succes' });
  } catch (err) {
    console.error('Eroare la ștergerea categoriei:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// POST /api/finance/subcategories — creează subcategorie personală (orice user)
router.post('/subcategories', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { name, categoryId, sortOrder } = req.body;
    const userId = req.user!.userId;

    if (!name || !categoryId) {
      res.status(400).json({ error: 'name și categoryId sunt obligatorii' });
      return;
    }

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      res.status(400).json({ error: 'Categoria specificată nu există' });
      return;
    }

    // Calculează sortOrder automat dacă nu e specificat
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
    console.error('Eroare la crearea subcategoriei:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// PUT /api/finance/subcategories/:id — editează propria subcategorie
router.put('/subcategories/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { name, sortOrder } = req.body;

    const existing = await prisma.subcategory.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Subcategoria nu a fost găsită' });
      return;
    }

    // Poate edita doar propria subcategorie
    if (existing.userId !== userId) {
      res.status(403).json({ error: 'Nu ai permisiunea să editezi această subcategorie' });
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
    console.error('Eroare la editarea subcategoriei:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// DELETE /api/finance/subcategories/:id — șterge propria subcategorie
router.delete('/subcategories/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;

    const existing = await prisma.subcategory.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Subcategoria nu a fost găsită' });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ error: 'Nu ai permisiunea să ștergi această subcategorie' });
      return;
    }

    const transactionCount = await prisma.transaction.count({ where: { subcategoryId: id } });
    if (transactionCount > 0) {
      res.status(400).json({ error: 'Nu poți șterge o subcategorie cu tranzacții asociate' });
      return;
    }

    await prisma.subcategory.delete({ where: { id } });
    res.status(200).json({ message: 'Subcategorie ștearsă cu succes' });
  } catch (err) {
    console.error('Eroare la ștergerea subcategoriei:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

export { ensureUserSubcategories };
export default router;

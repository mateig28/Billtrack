import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { authenticate, requireAdmin, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// Toate rutele admin necesită autentificare + rol admin
router.use(authenticate, requireAdmin);

// ─── USERI ───

// GET /api/admin/users — lista tuturor utilizatorilor
router.get('/users', async (_req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, username: true, role: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    res.status(200).json(users);
  } catch (err) {
    console.error('Eroare la listarea userilor:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// POST /api/admin/users — creează un user nou
router.post('/users', async (req: AuthRequest, res: Response) => {
  try {
    const { username, password, role } = req.body;

    if (!username || !password) {
      res.status(400).json({ error: 'Username și parola sunt obligatorii' });
      return;
    }

    const exists = await prisma.user.findUnique({ where: { username } });
    if (exists) {
      res.status(400).json({ error: 'Username-ul există deja' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { username, passwordHash, role: role || 'guest' },
      select: { id: true, username: true, role: true, createdAt: true },
    });
    res.status(201).json(user);
  } catch (err) {
    console.error('Eroare la crearea userului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// PUT /api/admin/users/:id — modifică rol sau parolă
router.put('/users/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role, password } = req.body;

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({ error: 'Userul nu a fost găsit' });
      return;
    }

    const updateData: { role?: string; passwordHash?: string } = {};
    if (role) updateData.role = role;
    if (password) updateData.passwordHash = await bcrypt.hash(password, 10);

    const updated = await prisma.user.update({
      where: { id },
      data: updateData,
      select: { id: true, username: true, role: true, createdAt: true },
    });
    res.status(200).json(updated);
  } catch (err) {
    console.error('Eroare la modificarea userului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// DELETE /api/admin/users/:id — șterge user (nu te poți șterge pe tine)
router.delete('/users/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (id === req.user!.userId) {
      res.status(400).json({ error: 'Nu poți șterge propriul cont' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({ error: 'Userul nu a fost găsit' });
      return;
    }

    // Ștergem mai întâi datele asociate
    await prisma.transaction.deleteMany({ where: { userId: id } });
    await prisma.monthlyBudget.deleteMany({ where: { userId: id } });
    await prisma.savingGoal.deleteMany({ where: { userId: id } });
    await prisma.user.delete({ where: { id } });

    res.status(200).json({ message: 'User șters cu succes' });
  } catch (err) {
    console.error('Eroare la ștergerea userului:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// ─── DATE ───

// DELETE /api/admin/data/transactions — șterge toate tranzacțiile userului curent
router.delete('/data/transactions', async (req: AuthRequest, res: Response) => {
  try {
    const { confirm } = req.body;
    if (confirm !== 'CONFIRM') {
      res.status(400).json({ error: 'Scrie "CONFIRM" pentru a executa această acțiune' });
      return;
    }

    const result = await prisma.transaction.deleteMany({ where: { userId: req.user!.userId } });
    res.status(200).json({ message: `${result.count} tranzacții șterse` });
  } catch (err) {
    console.error('Eroare la ștergerea tranzacțiilor:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// DELETE /api/admin/data/transactions/month — șterge tranzacțiile dintr-o lună
router.delete('/data/transactions/month', async (req: AuthRequest, res: Response) => {
  try {
    const { confirm, month, year } = req.body;
    if (confirm !== 'CONFIRM') {
      res.status(400).json({ error: 'Scrie "CONFIRM" pentru a executa această acțiune' });
      return;
    }

    const m = parseInt(month, 10);
    const y = parseInt(year, 10);
    const startDate = new Date(y, m - 1, 1);
    const endDate = new Date(y, m, 1);

    const result = await prisma.transaction.deleteMany({
      where: {
        userId: req.user!.userId,
        date: { gte: startDate, lt: endDate },
      },
    });
    res.status(200).json({ message: `${result.count} tranzacții șterse din luna ${m}/${y}` });
  } catch (err) {
    console.error('Eroare la ștergerea tranzacțiilor lunii:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

export default router;

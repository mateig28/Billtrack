import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { authenticate, requireAdmin, AuthRequest } from '../middleware/auth';
import { ensureUserSubcategories } from './categories';

const router = Router();
const prisma = new PrismaClient();

// Every admin route requires authentication + the admin role
router.use(authenticate, requireAdmin);

// ─── USERS ───

// GET /api/admin/users — list all users
router.get('/users', async (_req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, username: true, role: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    res.status(200).json(users);
  } catch (err) {
    console.error('Failed to list users:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// POST /api/admin/users — create a new user + copy the default subcategories
router.post('/users', async (req: AuthRequest, res: Response) => {
  try {
    const { username, password, role } = req.body;

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    const exists = await prisma.user.findUnique({ where: { username } });
    if (exists) {
      res.status(400).json({ error: 'That username is already taken' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { username, passwordHash, role: role || 'guest' },
      select: { id: true, username: true, role: true, createdAt: true },
    });

    // Copy the template subcategories for the new user
    await ensureUserSubcategories(user.id);

    res.status(201).json(user);
  } catch (err) {
    console.error('Failed to create user:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// PUT /api/admin/users/:id — change role or password
router.put('/users/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role, password } = req.body;

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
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
    console.error('Failed to update user:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// DELETE /api/admin/users/:id — delete a user (you can't delete yourself)
router.delete('/users/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (id === req.user!.userId) {
      res.status(400).json({ error: "You can't delete your own account" });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Delete all data that belongs to the user
    await prisma.transaction.deleteMany({ where: { userId: id } });
    await prisma.savingsDeposit.deleteMany({ where: { userId: id } });
    await prisma.monthlyBudget.deleteMany({ where: { userId: id } });
    await prisma.savingGoal.deleteMany({ where: { userId: id } });
    await prisma.subcategory.deleteMany({ where: { userId: id } });
    await prisma.user.delete({ where: { id } });

    res.status(200).json({ message: 'User deleted' });
  } catch (err) {
    console.error('Failed to delete user:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

// ─── DATA ───

// DELETE /api/admin/data/transactions — delete all of the current user's transactions
router.delete('/data/transactions', async (req: AuthRequest, res: Response) => {
  try {
    const { confirm } = req.body;
    if (confirm !== 'CONFIRM') {
      res.status(400).json({ error: 'Type "CONFIRM" to do this' });
      return;
    }

    const result = await prisma.transaction.deleteMany({ where: { userId: req.user!.userId } });
    res.status(200).json({ message: `${result.count} transactions deleted` });
  } catch (err) {
    console.error('Failed to delete transactions:', err);
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
  }
});

export default router;

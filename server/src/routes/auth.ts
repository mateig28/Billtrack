import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// POST /api/auth/login — autentifică userul și returnează un JWT
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;

    // Validare input
    if (!username || !password) {
      res.status(400).json({ error: 'Username și parola sunt obligatorii' });
      return;
    }

    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Date invalide' });
      return;
    }

    // Caută userul în baza de date
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user) {
      res.status(401).json({ error: 'Username sau parolă incorectă' });
      return;
    }

    // Compară parola cu hash-ul stocat
    const passwordMatch = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatch) {
      res.status(401).json({ error: 'Username sau parolă incorectă' });
      return;
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      res.status(500).json({ error: 'JWT_SECRET nu este configurat' });
      return;
    }

    // Generează token JWT valabil 7 zile
    const token = jwt.sign(
      { userId: user.id, username: user.username, role: user.role },
      secret,
      { expiresIn: '7d' }
    );

    res.status(200).json({
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Eroare la login:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

// GET /api/auth/me — returnează datele userului autentificat
router.get('/me', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, username: true, role: true },
    });

    if (!user) {
      res.status(404).json({ error: 'User negăsit' });
      return;
    }

    res.status(200).json(user);
  } catch (err) {
    console.error('Eroare la /me:', err);
    res.status(500).json({ error: 'Eroare internă de server' });
  }
});

export default router;

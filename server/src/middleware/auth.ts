import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../db';

// Extend Express's Request type with the user data decoded from the JWT
export interface AuthRequest extends Request {
  user?: {
    userId: string;
    username: string;
    role: string;
  };
}

// Verify the JWT from the Authorization header and populate req.user
export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please log in to continue' });
    return;
  }

  const token = authHeader.split(' ')[1];
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    res.status(500).json({ error: 'Server is not configured correctly. Try again later.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, secret) as { userId: string; username: string; role: string };
    req.user = {
      userId: decoded.userId,
      username: decoded.username,
      role: decoded.role,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Your session has expired. Please log in again.' });
  }
}

// Admins only. Asks the database, so removing someone's admin role works at once, not when their token expires.
export async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId }, select: { role: true } });
    if (user?.role === 'admin') return next();
    res.status(403).json({ error: 'Admins only' });
  } catch (err) {
    next(err);
  }
}

/** AI features need a confirmed adult. The app asks at sign-up; this covers direct API calls. */
export async function requireAdult(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId }, select: { ageConfirmedAt: true, isDemo: true } });
    if (user && (user.ageConfirmedAt || user.isDemo)) return next();
    res.status(403).json({ error: 'Vireo is for adults 18+. Confirm your age to use this.' });
  } catch (err) {
    next(err);
  }
}

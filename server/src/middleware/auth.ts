import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

// Extindem tipul Request al lui Express cu datele userului decodat din JWT
export interface AuthRequest extends Request {
  user?: {
    userId: string;
    username: string;
    role: string;
  };
}

// Verifică JWT-ul din header-ul Authorization și populează req.user
export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token lipsă sau format invalid' });
    return;
  }

  const token = authHeader.split(' ')[1];
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    res.status(500).json({ error: 'JWT_SECRET nu este configurat' });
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
    res.status(401).json({ error: 'Token invalid sau expirat' });
  }
}

// Verifică că userul autentificat are rolul admin
export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Neautentificat' });
    return;
  }

  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Acces interzis — rol admin necesar' });
    return;
  }

  next();
}

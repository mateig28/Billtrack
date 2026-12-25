// Per-person rate limits (the shared one counts by IP address).
import type { RequestHandler, Response } from 'express';
import type { AuthRequest } from '../middleware/auth';

export function userLimit({ limit, windowMs, message }: { limit: number; windowMs: number; message: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  /** Counts one use; answers 429 itself and returns false when the person is over. */
  const take = (req: AuthRequest, res: Response): boolean => {
    const now = Date.now();
    const key = req.user!.userId;
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, (entry = { count: 0, resetAt: now + windowMs }));
      if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    }
    if (++entry.count <= limit) return true;
    res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000).toString());
    res.status(429).json({ error: message });
    return false;
  };
  const middleware: RequestHandler = (req, res, next) => {
    if (take(req as AuthRequest, res)) next();
  };
  return Object.assign(middleware, { take });
}

import { Request, Response, NextFunction, RequestHandler } from 'express';
import { z, ZodType } from 'zod';

export const SERVER_ERROR = 'Something went wrong on our side. Try again.';

/** Parse `data` with a zod schema; on failure send 400 with the first friendly message and return null. */
export function parseOr400<T>(schema: ZodType<T>, data: unknown, res: Response): T | null {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    res.status(400).json({ error: issue?.message ?? 'Invalid input', field: issue?.path.join('.') || undefined });
    return null;
  }
  return result.data;
}

/** Wrap an async handler so thrown errors become a friendly 500 instead of an unhandled rejection. */
export function handle<Req extends Request = Request>(fn: (req: Req, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req as Req, res, next).catch((err) => {
      console.error(`${req.method} ${req.originalUrl} failed:`, err);
      if (!res.headersSent) res.status(500).json({ error: SERVER_ERROR });
    });
  };
}

export function clientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : fwd?.split(',')[0];
  return (first ?? req.socket.remoteAddress ?? 'unknown').trim();
}

/**
 * Simple in-memory fixed-window rate limiter per IP (per serverless instance — good enough for abuse damping).
 */
export function rateLimit({ limit, windowMs, message }: { limit: number; windowMs: number; message: string }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = clientIp(req);
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      return next();
    }
    entry.count += 1;
    if (entry.count > limit) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000).toString());
      res.status(429).json({ error: message });
      return;
    }
    next();
  };
}

export { z };

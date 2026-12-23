import { Router } from 'express';
import { prisma } from '../db';
import { handle, rateLimit } from '../lib/http';
import { signToken, toPublicUser } from '../lib/users';
import { createAlexDemo, deleteExpiredDemoUsers } from '../demo/alex';
import { buildAlexStatementCsv } from '../demo/statement';

const router = Router();

// POST /api/demo/start — a fresh, isolated demo account for every visitor (expires after 24 h)
router.post(
  '/start',
  rateLimit({ limit: 20, windowMs: 60_000, message: 'Lots of demos started from here. Try again in a minute.' }),
  handle(async (_req, res) => {
    const [{ user }] = await Promise.all([createAlexDemo(), deleteExpiredDemoUsers().catch((err) => console.error('Demo cleanup failed:', err))]);
    res.status(201).json({ token: signToken(user, '1d'), user: toPublicUser(user) });
  }),
);

// GET /api/demo/warm — the landing page calls this so the server and the database are awake before anyone taps "Try the demo"
router.get(
  '/warm',
  rateLimit({ limit: 30, windowMs: 60_000, message: 'Already awake.' }),
  handle(async (_req, res) => {
    await prisma.category.findFirst({ select: { id: true } });
    res.status(204).end();
  }),
);

// GET /api/demo/sample-statement.csv — fictional bank statement for trying Import (dates relative to today)
router.get('/sample-statement.csv', (_req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="alex-revolut-statement.csv"');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(buildAlexStatementCsv());
});

export default router;

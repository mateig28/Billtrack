import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { materializeDueThrottled } from '../recurring/engine';
import { loadInsights } from '../engine/insight-data';

const router = Router();

// GET /api/insights — up to 5 cards for Home
router.get(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    await materializeDueThrottled(userId);
    res.json({ insights: await loadInsights(userId) });
  }),
);

// POST /api/insights/dismiss { id }
router.post(
  '/dismiss',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ id: z.string().min(1).max(200) }), req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    await prisma.dismissal.upsert({ where: { userId_key: { userId, key: body.id } }, create: { userId, key: body.id }, update: {} });
    res.json({ ok: true });
  }),
);

export default router;

import { Router } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, rateLimit, z } from '../lib/http';
import { aiObject } from '../ai/generate';
import { sendAiError } from '../ai/errors';
import { modelChain } from '../ai/model';

const router = Router();

// GET /api/ai/health — is the AI reachable, and which model answered?
router.get(
  '/health',
  rateLimit({ limit: 10, windowMs: 60_000, message: 'Easy. Try again in a minute.' }),
  authenticate,
  handle<AuthRequest>(async (_req, res) => {
    try {
      const { object, model, cached } = await aiObject({
        feature: 'health',
        schema: z.object({ ok: z.boolean() }),
        prompt: 'Return {"ok": true}.',
        cacheInput: { v: 1, minute: Math.floor(Date.now() / 60_000) },
        cacheTtlMs: 60_000,
      });
      res.json({ ok: object.ok, model, cached, chain: modelChain() });
    } catch (err) {
      sendAiError(res, err);
    }
  }),
);

export default router;

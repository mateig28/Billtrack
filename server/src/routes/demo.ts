import { Router } from 'express';
import { handle, rateLimit } from '../lib/http';
import { signToken, toPublicUser } from '../lib/users';
import { createAlexDemo, deleteExpiredDemoUsers } from '../demo/alex';

const router = Router();

// POST /api/demo/start — a fresh, isolated demo account for every visitor (expires after 24 h)
router.post(
  '/start',
  rateLimit({ limit: 20, windowMs: 60_000, message: 'Lots of demos started from here. Try again in a minute.' }),
  handle(async (_req, res) => {
    await deleteExpiredDemoUsers().catch((err) => console.error('Demo cleanup failed:', err));
    const { user } = await createAlexDemo();
    res.status(201).json({ token: signToken(user, '1d'), user: toPublicUser(user) });
  }),
);

export default router;

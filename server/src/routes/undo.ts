import { Router } from 'express';
import { prisma } from '../db';
import { handle, parseOr400, rateLimit, z } from '../lib/http';
import { readUndoToken, type Undoable } from '../lib/undo';
import { isUniqueViolation } from '../lib/users';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
const TOO_LATE = { error: 'Too late to undo that one.' };

async function restore({ kind, row }: Undoable) {
  if (kind === 'transaction') return prisma.transaction.create({ data: row });
  if (kind === 'budget') return prisma.monthlyBudget.create({ data: row });
  if (kind === 'deposit') return prisma.savingsDeposit.create({ data: row });
  return prisma.wishlistItem.create({ data: row });
}

// POST /api/undo { token } — puts back something deleted a moment ago
router.post(
  '/',
  rateLimit({ limit: 60, windowMs: 60_000, message: 'Easy there. Try again in a minute.' }),
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ token: z.string().max(8000) }), req.body, res);
    if (!body) return;
    const deleted = readUndoToken(body.token, req.user!.userId);
    if (!deleted) return res.status(410).json(TOO_LATE);
    try {
      await restore(deleted);
    } catch (err) {
      // Tapped twice, or a new budget took its place: either way there is nothing left to bring back.
      if (isUniqueViolation(err)) return res.status(409).json({ error: 'That’s already back.' });
      // Something it belonged to (a category, an import) has gone in the meantime.
      if ((err as { code?: string }).code === 'P2003') return res.status(410).json(TOO_LATE);
      throw err;
    }
    res.status(201).json({ ok: true });
  }),
);

export default router;

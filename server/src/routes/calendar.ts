import { Router } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, rateLimit, z } from '../lib/http';
import { addDays, todayUtcNoon, utcNoon } from '../lib/dates';
import { loadCalendar } from '../calendar/load';

const router = Router();
const limit = rateLimit({ limit: 120, windowMs: 60_000, message: 'Easy on the calendar flipping. Try again in a minute.' });

/** How far the calendar goes, in months either side of this one. */
const BACK = 36;
const FORWARD = 12;

const monthSchema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Pick a month') });

// GET /api/calendar/month?month=2026-12
router.get(
  '/month',
  limit,
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const query = parseOr400(monthSchema, req.query, res);
    if (!query) return;
    const [year, month] = query.month.split('-').map(Number);
    const now = new Date();
    const offset = (year - now.getUTCFullYear()) * 12 + (month - 1 - now.getUTCMonth());
    if (offset < -BACK || offset > FORWARD) return res.status(400).json({ error: 'That month is out of reach', field: 'month' });
    const data = await loadCalendar(req.user!.userId, utcNoon(year, month - 1, 1), utcNoon(year, month - 1, 31), now);
    res.json({ month: query.month, ...data });
  }),
);

// GET /api/calendar/upcoming — today and the six days after it
router.get(
  '/upcoming',
  limit,
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const now = new Date();
    const today = todayUtcNoon(now);
    res.json(await loadCalendar(req.user!.userId, today, addDays(today, 6), now));
  }),
);

export default router;

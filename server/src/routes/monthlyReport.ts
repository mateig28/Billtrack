import crypto from 'crypto';
import { Router } from 'express';
import { prisma } from '../db';
import { aiConfigured } from '../ai/model';
import { authenticate, AuthRequest } from '../middleware/auth';
import { monthQuery } from '../lib/fields';
import { handle, parseOr400, rateLimit } from '../lib/http';
import { loadReportData } from '../report/data';
import { futureNote } from '../report/note';
import { renderReport } from '../report/render';

const router = Router();

// One entry per person and month, per server instance. A change in the month's data changes the fingerprint.
const MAX_CACHED = 20;
const cache = new Map<string, { fingerprint: string; pdf: Buffer; until: number }>();
// A report with the stand-in note (the AI was busy) is kept briefly, then tried again.
const RETRY_MS = 2 * 60_000;

const limiter = rateLimit({ limit: 20, windowMs: 10 * 60_000, message: 'That’s a lot of reports. Give it a few minutes.' });

// GET /api/reports/monthly.pdf?month=&year= — "Your month with Vireo" as a PDF
router.get(
  '/monthly.pdf',
  limiter,
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const q = parseOr400(monthQuery, req.query, res);
    if (!q) return;
    const userId = req.user!.userId;
    const now = new Date();
    if (q.year * 12 + q.month > now.getUTCFullYear() * 12 + now.getUTCMonth() + 1) {
      res.status(400).json({ error: 'That month hasn’t happened yet.' });
      return;
    }
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { ageConfirmedAt: true, isDemo: true } });
    if (!user) {
      res.status(404).json({ error: 'We couldn’t find that account.' });
      return;
    }
    const data = await loadReportData(userId, q, now);
    // Demo accounts never spend AI quota, and AI is for confirmed adults only.
    const useAi = !user.isDemo && !!user.ageConfirmedAt && aiConfigured();
    const fingerprint = crypto.createHash('sha256').update(JSON.stringify([useAi, data])).digest('hex');
    const key = `${userId}:${q.year}-${q.month}`;

    const hit = cache.get(key);
    let pdf = hit && hit.fingerprint === fingerprint && hit.until > Date.now() ? hit.pdf : null;
    if (!pdf) {
      const { ok, ...note } = await futureNote(data, useAi);
      pdf = await renderReport(data, note);
      cache.delete(key);
      cache.set(key, { fingerprint, pdf, until: ok ? Infinity : Date.now() + RETRY_MS });
      if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="vireo-${q.year}-${String(q.month).padStart(2, '0')}.pdf"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(pdf);
  }),
);

export default router;

// "Speak it": read a voice note or a typed line, then save what the person approved.
import { Router, type RequestHandler } from 'express';
import { prisma } from '../db';
import { authenticate, requireAdult, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { aiConfigured } from '../ai/model';
import { AiError, sendAiError, toAiError } from '../ai/errors';
import { extract, systemPrompt, type Heard } from '../voice/ai';
import { parseSimple } from '../voice/simple';
import { buildDrafts, categoryList, knownPeople } from '../voice/draft';
import { resolveToday } from '../voice/dates';
import { saveItems } from '../voice/save';
import { sampleDrafts, SAMPLE_TRANSCRIPT } from '../demo/voice';
import type { ParsedItem } from '../voice/types';

const router = Router();

/** Per person (per serverless instance), so one account can't burn the AI quota from many addresses. */
function perUser(limit: number, message: string): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: AuthRequest, res, next) => {
    const now = Date.now();
    const key = req.user!.userId;
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + 60_000 };
      hits.set(key, entry);
      if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    }
    if (++entry.count > limit) {
      res.status(429).json({ error: message });
      return;
    }
    next();
  };
}

const guard = [authenticate, requireAdult];
const listenLimit = perUser(15, 'That’s a lot of talking for one minute. Take a breath.');
const saveLimit = perUser(20, 'Saving a bit too fast. Give it a moment.');
const day = z.string().max(10).optional();

// GET /api/voice/status — whether live AI is on, so the app can pick its fallback up front
router.get('/status', ...guard, (_req, res) => {
  res.json({ ai: aiConfigured() });
});

const parseSchema = z
  .object({
    text: z.string().trim().min(1, 'Type something first').max(500, 'Keep it under 500 characters').optional(),
    audio: z.string().max(3_000_000, 'That recording is too long. Keep it under 30 seconds.').regex(/^[A-Za-z0-9+/]+=*$/, 'We couldn’t read that recording').optional(),
    mediaType: z.string().regex(/^audio\/(webm|mp4|ogg|wav|mpeg|aac)(;.*)?$/, 'That kind of recording isn’t supported').optional(),
    today: day,
  })
  .refine((b) => (b.text ? !b.audio : Boolean(b.audio && b.mediaType)), 'Send a recording or some text');

// POST /api/voice/parse — words or audio → items to review. Nothing is stored.
router.post(
  '/parse',
  ...guard,
  listenLimit,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(parseSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const today = resolveToday(body.today);
    const [user, categories, people] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true } }),
      categoryList(),
      knownPeople(userId),
    ]);
    const names = (type: string) => categories.filter((c) => c.type === type).map((c) => c.name);
    const heard: Heard = body.text ? { text: body.text } : { audio: Buffer.from(body.audio!, 'base64'), mediaType: body.mediaType!.split(';')[0] };

    let transcript = body.text ?? '';
    let items: ParsedItem[];
    let engine: 'ai' | 'simple' = 'ai';
    let notice: string | null = null;
    try {
      if (!aiConfigured()) throw new AiError('AI_UNAVAILABLE');
      const result = await extract(heard, systemPrompt(today, user.currency, { expense: names('expense'), income: names('income') }));
      items = result.items;
      transcript = body.text ?? result.transcript.trim();
    } catch (err) {
      // Audio can't be read without the AI; words can.
      if (!body.text) {
        sendAiError(res, err);
        return;
      }
      items = parseSimple(body.text, { today, knownNames: people.map((p) => p.name) });
      engine = 'simple';
      notice = `${toAiError(err).code === 'AI_BUSY' ? 'The AI is busy' : 'The AI is off'}, so we read this the simple way. Give it a quick check.`;
    }
    res.json({ transcript, engine, notice, today, items: await buildDrafts(userId, items, today, categories, people), people, categories });
  }),
);

// POST /api/voice/sample — demo only: a ready-made result for visitors without a mic
router.post(
  '/sample',
  ...guard,
  listenLimit,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ today: day }), req.body ?? {}, res);
    if (!body) return;
    const userId = req.user!.userId;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
    if (!user?.isDemo) {
      res.status(403).json({ error: 'The sample is part of the demo' });
      return;
    }
    const today = resolveToday(body.today);
    const [categories, people] = await Promise.all([categoryList(), knownPeople(userId)]);
    res.json({ transcript: SAMPLE_TRANSCRIPT, engine: 'sample', notice: null, today, items: sampleDrafts(today, categories, people), people, categories });
  }),
);

// POST /api/voice/save — the reviewed items
router.post(
  '/save',
  ...guard,
  saveLimit,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ items: z.array(z.unknown()).min(1, 'Nothing to save').max(10, 'Save 10 at a time'), today: day }), req.body, res);
    if (!body) return;
    const result = await saveItems(req.user!.userId, body.items, resolveToday(body.today));
    res.status(result.saved.length ? 201 : 400).json({ ...result, error: result.saved.length ? undefined : result.errors[0]?.message });
  }),
);

export default router;

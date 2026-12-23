import crypto from 'crypto';
import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, requireAdult, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, rateLimit, z } from '../lib/http';
import { aiObject } from '../ai/generate';
import { sendAiError } from '../ai/errors';
import { categorize, fallbackCleanName } from '../import/categorize';
import { importHash, merchantKey, parseDate } from '../import/normalize';

const router = Router();

const snapSchema = z.object({
  kind: z.enum(['receipt', 'bank_screenshot', 'other']),
  merchant: z.string().nullable(),
  date: z.string().nullable().describe('YYYY-MM-DD'),
  currency: z.string().nullable().describe('ISO 4217 code, e.g. EUR'),
  total: z.number().nullable(),
  items: z.array(z.object({ name: z.string(), amount: z.number() })).nullable(),
  transactions: z
    .array(z.object({ date: z.string().nullable().describe('YYYY-MM-DD'), description: z.string(), amount: z.number().describe('negative = money out') }))
    .nullable(),
});
type SnapResult = z.infer<typeof snapSchema>;

/** What the demo's sample receipt says (client/public/demo/sample-receipt.jpg). */
function sampleReceipt(): SnapResult {
  const items: Array<[string, number]> = [
    ['Oat milk 1L', 1.89], ['Bananas 1kg', 1.29], ['Pasta fusilli 500g', 1.98], ['Tomato sauce', 1.49], ['Greek yogurt 4x', 2.39],
    ['Granola bar 6x', 2.79], ['Apples 1kg', 1.99], ['Sparkling water 6x', 2.49], ['Toothpaste', 1.85], ['Chocolate 100g', 2.3],
  ];
  return {
    kind: 'receipt',
    merchant: 'FreshMart',
    date: new Date().toISOString().slice(0, 10),
    currency: 'EUR',
    total: 20.46,
    items: items.map(([name, amount]) => ({ name, amount })),
    transactions: null,
  };
}

/** Readable lines, with a discount ("-0.50") taken off the item above it, the way receipts print them. */
export function receiptLines(raw: { name: string; amount: number }[]): { name: string; amount: number }[] {
  const lines: { name: string; amount: number }[] = [];
  for (const { name, amount } of raw) {
    if (!Number.isFinite(amount) || amount === 0) continue;
    const last = lines[lines.length - 1];
    if (amount < 0) {
      if (last && last.amount + amount > 0) last.amount = Math.round((last.amount + amount) * 100) / 100;
    } else if (name.trim()) lines.push({ name: name.trim().slice(0, 60), amount: Math.round(amount * 100) / 100 });
  }
  return lines.filter((l) => l.amount > 0).slice(0, 60);
}

const limiter = rateLimit({ limit: 8, windowMs: 60_000, message: 'That’s a lot of photos in a minute. Give it a moment.' });

// POST /api/snap — read a receipt or a banking screenshot. The image is processed in memory and never stored.
router.post(
  '/',
  authenticate,
  requireAdult,
  limiter,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(
      z.object({
        image: z.string().regex(/^data:image\/(jpeg|png|webp);base64,/, 'Send a JPEG, PNG or WebP photo').max(3_000_000, 'That photo is too big. Try a smaller one.'),
        sample: z.boolean().optional(),
      }),
      req.body,
      res,
    );
    if (!body) return;
    const started = Date.now();
    // The function stops at 60 s: what reading the photo doesn't use is left for picking categories.
    const timeLeft = () => 54_000 - (Date.now() - started);
    const userId = req.user!.userId;
    const [, mediaType, b64] = body.image.match(/^data:(image\/\w+);base64,(.*)$/)!;
    const bytes = Buffer.from(b64, 'base64');
    const sha = crypto.createHash('sha256').update(bytes).digest('hex');

    let result: SnapResult;
    let model = 'cache';
    // The sample receipt is our own drawing, so its contents are already known: no AI call, and nobody
    // can plant another picture's reading under the shared "sample" button.
    if (body.sample) {
      result = sampleReceipt();
      model = 'sample';
    } else {
      try {
        const r = await aiObject({
          feature: 'snap',
          schema: snapSchema,
          system:
            'You read photos for a budgeting app. Decide if the image is a shop receipt, a screenshot of a banking app listing transactions, or something else. ' +
            'Receipt: merchant (shop name as printed), date (YYYY-MM-DD), currency, total paid, and line items with their amounts. ' +
            'Bank screenshot: every visible transaction with date, description and signed amount (negative = money out). ' +
            'Use null for anything you cannot read. Never invent values.',
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Read this image.' },
                { type: 'image', image: bytes, mediaType },
              ],
            },
          ],
          cacheInput: { v: 1, sha },
          cacheTtlMs: 7 * 24 * 3_600_000,
          timeoutMs: 20_000,
          maxTotalMs: 42_000,
        });
        result = r.object;
        model = r.model;
      } catch (err) {
        sendAiError(res, err);
        return;
      }
    }

    if (result.kind === 'other') {
      res.json({ kind: 'other', message: 'That doesn’t look like a receipt or a banking screenshot. Try another photo.' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const safeDate = (d: string | null) => {
      const p = d ? parseDate(d, 'YMD') : null;
      return p && p <= today ? p : today;
    };

    if (result.kind === 'receipt') {
      const merchant = result.merchant?.trim().slice(0, 80) || 'Receipt';
      const total = Math.abs(result.total ?? (result.items ?? []).reduce((s, i) => s + i.amount, 0));
      if (!total) {
        res.json({ kind: 'other', message: 'We couldn’t find a total on that receipt. Try a sharper photo.' });
        return;
      }
      const date = safeDate(result.date);
      const key = merchantKey(merchant);
      const items = receiptLines(result.items ?? []);
      const { suggestions, aiError } = await categorize(
        userId,
        [
          { merchantKey: key, type: 'expense', samples: [merchant, ...items.slice(0, 3).map((i) => i.name)] },
          ...items.map((i) => ({ merchantKey: merchantKey(i.name), type: 'expense' as const, samples: [i.name] })),
        ],
        timeLeft(),
      );
      const [shop, ...itemCats] = suggestions;
      res.json({
        kind: 'receipt',
        model,
        currency: result.currency,
        receipt: {
          merchant,
          merchantKey: key,
          date,
          total: Math.round(total * 100) / 100,
          importHash: importHash(date, -total, key),
          suggestion: shop,
          items: items.map((i, n) => ({ name: i.name, amount: i.amount, suggestion: itemCats[n] })),
        },
        aiError: aiError ? { code: aiError.code, message: aiError.message } : null,
      });
      return;
    }

    // Bank screenshot → several transactions
    const txs = (result.transactions ?? []).filter((t) => t.description && Number.isFinite(t.amount) && t.amount !== 0).slice(0, 100);
    if (!txs.length) {
      res.json({ kind: 'other', message: 'We couldn’t read any transactions in that screenshot. Try a clearer one.' });
      return;
    }
    const rows = txs.map((t) => {
      const date = safeDate(t.date);
      const key = merchantKey(t.description);
      return {
        date,
        description: t.description.trim().slice(0, 200),
        merchantKey: key,
        cleanName: fallbackCleanName(t.description, key),
        amount: Math.round(Math.abs(t.amount) * 100) / 100,
        type: (t.amount < 0 ? 'expense' : 'income') as 'income' | 'expense',
        importHash: importHash(date, t.amount, key),
      };
    });
    const existing = await prisma.transaction.findMany({ where: { userId, importHash: { in: rows.map((r) => r.importHash) } }, select: { importHash: true } });
    const dup = new Set(existing.map((e) => e.importHash));
    const uniq = [...new Map(rows.map((r) => [`${r.type}:${r.merchantKey}`, { merchantKey: r.merchantKey, type: r.type, samples: [r.description] }])).values()];
    const { suggestions, aiError } = await categorize(userId, uniq, timeLeft());
    const sug = new Map(suggestions.map((s, i) => [`${uniq[i].type}:${uniq[i].merchantKey}`, s]));
    res.json({
      kind: 'bank_screenshot',
      model,
      currency: result.currency,
      rows: rows.map((r) => ({ ...r, duplicate: dup.has(r.importHash) ? 'existing' : null, suggestion: sug.get(`${r.type}:${r.merchantKey}`) })),
      aiError: aiError ? { code: aiError.code, message: aiError.message } : null,
    });
  }),
);

export default router;

import { Router } from 'express';
import { prisma } from '../db';
import { insertInBatches } from '../lib/batch';
import { authenticate, requireAdult, AuthRequest } from '../middleware/auth';
import { dateField, MAX_AMOUNT } from '../lib/fields';
import { handle, parseOr400, rateLimit, z } from '../lib/http';
import { aiObject } from '../ai/generate';
import { toAiError } from '../ai/errors';
import { detectPreset } from '../import/presets';
import { merchantKey, normalizeRows, toDate, type ColumnMapping } from '../import/normalize';
import { addDays } from '../lib/dates';
import { categorize, rememberMerchants } from '../import/categorize';

const router = Router();
router.use(authenticate);

const MAX_ROWS = 2000;
const UNDO_HOURS = 24;

const cell = z.string().max(500);
const mappingSchema = z.object({
  date: z.number().int().min(0),
  description: z.number().int().min(0),
  amount: z.number().int().min(0).optional(),
  debit: z.number().int().min(0).optional(),
  credit: z.number().int().min(0).optional(),
  currency: z.number().int().min(0).optional(),
  kind: z.number().int().min(0).optional(),
  state: z.number().int().min(0).optional(),
  fee: z.number().int().min(0).optional(),
});
const dateFormat = z.enum(['YMD', 'DMY', 'MDY']);

// POST /api/import/detect — which layout is this file? Known presets by header; otherwise AI maps the columns.
router.post(
  '/detect',
  requireAdult,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ headers: z.array(cell).min(2, 'That file needs a header row and at least two columns').max(60), rows: z.array(z.array(cell)).max(5) }), req.body, res);
    if (!body) return;
    const found = detectPreset(body.headers, body.rows);
    if (found.mapping) {
      res.json({ ...found, aiUsed: false });
      return;
    }
    try {
      const names = body.headers;
      const col = z.string().nullable();
      const { object } = await aiObject({
        feature: 'import-detect',
        schema: z.object({
          date: col,
          description: col,
          amount: col,
          debit: col,
          credit: col,
          currency: col,
          dateFormat,
          confidence: z.number().min(0).max(1),
        }),
        system:
          'You map bank statement CSV columns. Answer with exact header names from the list (or null). ' +
          'Use "amount" for a single signed amount column; use "debit"/"credit" when money out and money in are separate columns. ' +
          'dateFormat is the order of day/month/year in the date column: YMD, DMY or MDY.',
        prompt: `Headers: ${JSON.stringify(names)}\nFirst rows: ${JSON.stringify(body.rows.map((r) => r.map((c) => c.slice(0, 60))))}`,
        cacheInput: { v: 1, headers: names },
        cacheTtlMs: 30 * 24 * 3_600_000,
        timeoutMs: 12_000,
        maxTotalMs: 20_000,
      });
      const idx = (n: string | null) => (n === null ? undefined : (() => { const i = names.indexOf(n); return i >= 0 ? i : undefined; })());
      const mapping: Partial<ColumnMapping> = {
        date: idx(object.date),
        description: idx(object.description),
        amount: idx(object.amount),
        debit: idx(object.debit),
        credit: idx(object.credit),
        currency: idx(object.currency),
      };
      const usable = mapping.date !== undefined && mapping.description !== undefined && (mapping.amount !== undefined || (mapping.debit !== undefined && mapping.credit !== undefined));
      res.json({
        preset: usable ? 'ai' : 'unknown',
        label: usable ? 'Mapped by AI — check the columns' : 'We couldn’t work out this layout — pick the columns',
        mapping: usable ? mapping : null,
        dateFormat: object.dateFormat,
        confidence: object.confidence,
        aiUsed: true,
      });
    } catch (err) {
      const e = toAiError(err);
      res.json({ ...found, label: 'Pick the columns yourself', aiUsed: false, aiError: { code: e.code, message: e.message } });
    }
  }),
);

// POST /api/import/preview — clean rows, flag duplicates (already in Vireo or repeated in the file) and transfers
router.post(
  '/preview',
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(
      z.object({
        rows: z.array(z.array(cell)).min(1, 'That file has no rows').max(MAX_ROWS, `That’s a big one. Import up to ${MAX_ROWS} rows at a time.`),
        mapping: mappingSchema,
        dateFormat,
      }),
      req.body,
      res,
    );
    if (!body) return;
    const userId = req.user!.userId;
    const { rows, skipped } = normalizeRows(body.rows, body.mapping as ColumnMapping, body.dateFormat);
    if (!rows.length) {
      res.status(400).json({ error: 'We couldn’t read any transactions from that file. Check the columns and date format.' });
      return;
    }

    const dates = rows.map((r) => r.date).sort();
    const existing = await prisma.transaction.findMany({
      where: { userId, date: { gte: addDays(toDate(dates[0]), -1), lt: addDays(toDate(dates[dates.length - 1]), 1) } },
      select: { date: true, amount: true, type: true, merchant: true, note: true, importHash: true },
    });
    const hashes = new Set(existing.map((t) => t.importHash).filter(Boolean));
    const fuzzy = new Set(existing.map((t) => `${t.date.toISOString().slice(0, 10)}|${t.amount.toFixed(2)}|${t.type}|${merchantKey(t.merchant || t.note || '')}`));
    const seen = new Set<string>();

    const out = rows.map((r) => {
      let duplicate: null | 'existing' | 'file' = null;
      if (hashes.has(r.importHash) || fuzzy.has(`${r.date}|${r.amount.toFixed(2)}|${r.type}|${r.merchantKey}`)) duplicate = 'existing';
      else if (seen.has(r.importHash)) duplicate = 'file';
      seen.add(r.importHash);
      return { ...r, duplicate };
    });

    const currencies = [...new Set(out.map((r) => r.currency).filter(Boolean))];
    res.json({
      rows: out,
      summary: {
        total: out.length,
        skippedUnreadable: skipped,
        duplicates: out.filter((r) => r.duplicate).length,
        transfers: out.filter((r) => r.isTransfer && !r.duplicate).length,
        from: dates[0],
        to: dates[dates.length - 1],
        currencies,
      },
    });
  }),
);

const aiLimiter = rateLimit({ limit: 12, windowMs: 60_000, message: 'Lots of imports at once. Give it a minute.' });

// POST /api/import/categorize — category suggestions per unique merchant (rules → AI → keywords)
router.post(
  '/categorize',
  aiLimiter,
  requireAdult,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(
      z.object({
        items: z
          .array(z.object({ merchantKey: z.string().min(1).max(80), type: z.enum(['income', 'expense']), samples: z.array(z.string().max(200)).max(3) }))
          .min(1)
          .max(MAX_ROWS),
      }),
      req.body,
      res,
    );
    if (!body) return;
    const { suggestions, aiUsed, aiError } = await categorize(req.user!.userId, body.items);
    res.json({ suggestions, aiUsed, aiError: aiError ? { code: aiError.code, message: aiError.message } : null });
  }),
);

const commitSchema = z.object({
  source: z.enum(['csv', 'snap']),
  label: z.string().trim().min(1).max(80),
  rowCount: z.number().int().min(0).max(MAX_ROWS * 2),
  duplicateCount: z.number().int().min(0).max(MAX_ROWS * 2).default(0),
  rows: z
    .array(
      z.object({
        date: dateField(),
        description: z.string().max(200),
        merchant: z.string().trim().max(80).nullable().optional(),
        merchantKey: z.string().max(80).optional(),
        amount: z.number().positive().max(MAX_AMOUNT),
        type: z.enum(['income', 'expense']),
        categoryId: z.string().min(1),
        importHash: z.string().min(8).max(64),
        aiCategorized: z.boolean().default(false),
        paymentMethod: z.enum(['card', 'cash']).default('card'),
      }),
    )
    .min(1, 'Pick at least one transaction to import')
    .max(MAX_ROWS * 2),
  remember: z.array(z.object({ merchantKey: z.string().min(1).max(80), categoryId: z.string().min(1) })).max(500).default([]),
});

// POST /api/import/commit — create the batch and its transactions (re-importing the same rows adds nothing)
router.post(
  '/commit',
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(commitSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const [cats, user] = await Promise.all([
      prisma.category.findMany({ select: { id: true, name: true, type: true } }),
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true } }),
    ]);
    const catById = new Map(cats.map((c) => [c.id, c]));
    if (body.rows.some((r) => catById.get(r.categoryId)?.type !== r.type)) {
      res.status(400).json({ error: 'Some rows have a category that doesn’t match money in or out.' });
      return;
    }
    const { batch, count, skipped } = await prisma.$transaction(
      async (tx) => {
        const created = await tx.importBatch.create({
          data: { userId, source: body.source, label: body.label, rowCount: body.rowCount, importedCount: 0, duplicateCount: body.duplicateCount },
        });
        const count = await insertInBatches(
          body.rows.map((r) => ({
            userId,
            type: r.type,
            amount: r.amount,
            currency: user.currency,
            categoryId: r.categoryId,
            merchant: r.merchant || null,
            note: r.description,
            date: r.date,
            paymentMethod: r.paymentMethod,
            source: body.source,
            importHash: r.importHash,
            importBatchId: created.id,
            aiCategorized: r.aiCategorized,
          })),
          (data) => tx.transaction.createMany({ data, skipDuplicates: true }),
        );
        const skipped = body.rows.length - count;
        const batch = await tx.importBatch.update({ where: { id: created.id }, data: { importedCount: count, duplicateCount: body.duplicateCount + skipped } });
        return { batch, count, skipped };
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
    // Nice to have: the import itself already worked.
    await rememberMerchants(userId, body.remember.filter((r) => catById.has(r.categoryId))).catch((err) => console.error('Remembering categories failed:', err));

    const imported = await prisma.transaction.findMany({ where: { importBatchId: batch.id }, select: { amount: true, type: true, categoryId: true } });
    const totals = new Map<string, number>();
    for (const t of imported.filter((t) => t.type === 'expense')) totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amount);
    const topCategories = [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, total]) => ({ id, name: catById.get(id)?.name ?? 'Other', total: Math.round(total * 100) / 100 }));
    const sum = (type: string) => Math.round(imported.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0) * 100) / 100;

    res.status(201).json({
      batch: { id: batch.id, label: body.label, source: body.source, createdAt: batch.createdAt },
      imported: count,
      skippedDuplicates: skipped,
      moneyIn: sum('income'),
      moneyOut: sum('expense'),
      topCategories,
      undoUntil: new Date(batch.createdAt.getTime() + UNDO_HOURS * 3_600_000),
    });
  }),
);

// GET /api/import/batches — recent imports, with whether they can still be undone
router.get(
  '/batches',
  handle<AuthRequest>(async (req, res) => {
    const batches = await prisma.importBatch.findMany({ where: { userId: req.user!.userId }, orderBy: { createdAt: 'desc' }, take: 20 });
    const now = Date.now();
    res.json(batches.map((b) => ({ ...b, canUndo: now - b.createdAt.getTime() < UNDO_HOURS * 3_600_000 })));
  }),
);

// DELETE /api/import/batches/:id — undo an import (within 24 h): removes its transactions
router.delete(
  '/batches/:id',
  handle<AuthRequest>(async (req, res) => {
    const batch = await prisma.importBatch.findFirst({ where: { id: req.params.id, userId: req.user!.userId } });
    if (!batch) {
      res.status(404).json({ error: 'Import not found' });
      return;
    }
    if (Date.now() - batch.createdAt.getTime() > UNDO_HOURS * 3_600_000) {
      res.status(400).json({ error: 'Imports can be undone for 24 hours. Delete single transactions instead.' });
      return;
    }
    await prisma.importBatch.delete({ where: { id: batch.id } });
    res.status(204).end();
  }),
);

export default router;

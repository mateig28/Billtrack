import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { amountField, categoryOfType, dateField, monthQuery, ownsSubcategory, pageQuery, paymentMethodField, WRONG_CATEGORY, WRONG_SUBCATEGORY } from '../lib/fields';
import { handle, parseOr400, z } from '../lib/http';
import { monthRange } from '../lib/dates';
import { SHARED_ROW_MESSAGE } from '../social/constants';
import { undoToken } from '../lib/undo';

const router = Router();
const include = { category: true, subcategory: true } as const;
const NOT_FOUND = { error: 'Transaction not found' };

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .nullish()
    .transform((s) => (s === undefined ? undefined : s || null));

const createSchema = z.object({
  type: z.enum(['income', 'expense'], { error: 'Type must be "income" or "expense"' }),
  amount: amountField(),
  currency: z.string().regex(/^[A-Z]{3}$/, 'Check that currency').optional(),
  note: text(200),
  merchant: text(80),
  date: dateField().optional(),
  categoryId: z.string({ error: 'Pick a category' }).min(1, 'Pick a category'),
  subcategoryId: z.string().nullish().transform((s) => (s === undefined ? undefined : s || null)),
  paymentMethod: paymentMethodField.nullish(),
  isPending: z.boolean().optional(),
});
const updateSchema = createSchema.partial();

// POST /api/finance/transactions
router.post(
  '/transactions',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(createSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    if (!(await categoryOfType(body.categoryId, body.type))) {
      res.status(400).json(WRONG_CATEGORY);
      return;
    }
    if (body.subcategoryId && !(await ownsSubcategory(userId, body.subcategoryId, body.categoryId))) {
      res.status(400).json(WRONG_SUBCATEGORY);
      return;
    }
    res.status(201).json(await prisma.transaction.create({ data: { ...body, userId }, include }));
  }),
);

const listQuery = pageQuery.extend({
  type: z.enum(['income', 'expense']).optional().catch(undefined),
  categoryId: z.string().optional().catch(undefined),
  pending: z.string().optional().catch(undefined),
  /** Search across the whole history: every word must appear in the place, note, category or subcategory. */
  q: z.string().trim().max(80).optional().catch(undefined),
  /** Several categories, comma separated. */
  categories: z.string().max(2000).optional().catch(undefined),
  method: paymentMethodField.optional().catch(undefined),
  sources: z.string().max(100).optional().catch(undefined),
  /** Also return totals and the filters that apply (asked for with the first page). */
  facets: z.string().optional().catch(undefined),
});
const listOf = (s: string | undefined) => {
  const items = s?.split(',').filter(Boolean);
  return items?.length ? { in: items } : undefined;
};

/** Totals for everything that matches, plus the categories and sources there are to filter by. */
async function loadFacets(scope: Prisma.TransactionWhereInput, where: Prisma.TransactionWhereInput) {
  const [sums, byCategory, bySource, all] = await Promise.all([
    prisma.transaction.groupBy({ by: ['type'], where, _sum: { amount: true } }),
    prisma.transaction.groupBy({ by: ['categoryId'], where: scope, _count: true }),
    prisma.transaction.groupBy({ by: ['source'], where: scope }),
    prisma.category.findMany({ select: { id: true, name: true, icon: true, color: true } }),
  ]);
  const sum = (type: string) => sums.find((s) => s.type === type)?._sum.amount ?? 0;
  return {
    totals: { income: sum('income'), out: sum('expense') },
    categories: byCategory
      .map((c) => ({ ...all.find((x) => x.id === c.categoryId)!, count: c._count }))
      .sort((a, b) => b.count - a.count),
    sources: bySource.map((s) => s.source),
  };
}

// GET /api/finance/transactions?month=&year=&type=&categoryId=&page=&limit= — `pending=true` lists planned ones instead
router.get(
  '/transactions',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const { page, limit, type, categoryId, pending, q: search, categories, method, sources, facets } = listQuery.parse(req.query);
    let date: ReturnType<typeof monthRange> | undefined;
    if (req.query.month !== undefined || req.query.year !== undefined) {
      const q = parseOr400(monthQuery, req.query, res);
      if (!q) return;
      date = monthRange(q.year, q.month);
    }
    const scope: Prisma.TransactionWhereInput = { userId: req.user!.userId, isPending: pending === 'true', date };
    const words = search ? search.split(/\s+/).slice(0, 6) : [];
    const where: Prisma.TransactionWhereInput = {
      ...scope,
      type,
      categoryId: categoryId ?? listOf(categories),
      paymentMethod: method,
      source: listOf(sources),
      AND: words.map((w) => {
        const has = { contains: w, mode: 'insensitive' as const };
        return { OR: [{ merchant: has }, { note: has }, { category: { name: has } }, { subcategory: { name: has } }] };
      }),
    };
    const [data, total, extra] = await Promise.all([
      // The second sort key keeps pages stable: many transactions share a date.
      prisma.transaction.findMany({ where, include, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit }),
      prisma.transaction.count({ where }),
      facets ? loadFacets(scope, where) : undefined,
    ]);
    res.json({ data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }, ...extra });
  }),
);

// PUT /api/finance/transactions/:id
router.put(
  '/transactions/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(updateSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const existing = await prisma.transaction.findFirst({ where: { id: req.params.id, userId } });
    if (!existing) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    if (existing.sharedRef) {
      res.status(409).json({ error: SHARED_ROW_MESSAGE });
      return;
    }
    const categoryId = body.categoryId ?? existing.categoryId;
    if ((body.categoryId || body.type) && !(await categoryOfType(categoryId, body.type ?? existing.type))) {
      res.status(400).json(WRONG_CATEGORY);
      return;
    }
    if (body.subcategoryId && !(await ownsSubcategory(userId, body.subcategoryId, categoryId))) {
      res.status(400).json(WRONG_SUBCATEGORY);
      return;
    }
    // A subcategory can't follow a transaction to another category.
    const subcategoryId = body.subcategoryId === undefined && categoryId !== existing.categoryId ? null : body.subcategoryId;
    res.json(await prisma.transaction.update({ where: { id: existing.id }, data: { ...body, subcategoryId }, include }));
  }),
);

// POST /api/finance/transactions/:id/complete — a planned transaction happened: dated today, counts from now on
router.post(
  '/transactions/:id/complete',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const existing = await prisma.transaction.findFirst({ where: { id: req.params.id, userId } });
    if (!existing) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    if (!existing.isPending) {
      res.status(400).json({ error: 'This transaction is not planned' });
      return;
    }
    res.json(await prisma.transaction.update({ where: { id: existing.id }, data: { isPending: false, date: new Date() }, include }));
  }),
);

// DELETE /api/finance/transactions/:id
router.delete(
  '/transactions/:id',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const where = { id: req.params.id, userId: req.user!.userId };
    if (await prisma.transaction.count({ where: { ...where, sharedRef: { not: null } } })) {
      res.status(409).json({ error: SHARED_ROW_MESSAGE });
      return;
    }
    const row = await prisma.transaction.findFirst({ where });
    const { count } = await prisma.transaction.deleteMany({ where });
    if (!row || !count) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    res.json({ message: 'Transaction deleted', undo: undoToken({ kind: 'transaction', row }) });
  }),
);

export default router;

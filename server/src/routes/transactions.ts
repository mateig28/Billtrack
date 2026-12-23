import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { amountField, categoryOfType, dateField, monthQuery, ownsSubcategory, pageQuery, paymentMethodField, WRONG_CATEGORY, WRONG_SUBCATEGORY } from '../lib/fields';
import { handle, parseOr400, z } from '../lib/http';
import { monthRange } from '../lib/dates';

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
});

// GET /api/finance/transactions?month=&year=&type=&categoryId=&page=&limit= — `pending=true` lists planned ones instead
router.get(
  '/transactions',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const { page, limit, type, categoryId, pending } = listQuery.parse(req.query);
    let date: ReturnType<typeof monthRange> | undefined;
    if (req.query.month !== undefined || req.query.year !== undefined) {
      const q = parseOr400(monthQuery, req.query, res);
      if (!q) return;
      date = monthRange(q.year, q.month);
    }
    const where = { userId: req.user!.userId, isPending: pending === 'true', type, categoryId, date };
    const [data, total] = await Promise.all([
      // The second sort key keeps pages stable: many transactions share a date.
      prisma.transaction.findMany({ where, include, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit }),
      prisma.transaction.count({ where }),
    ]);
    res.json({ data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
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
    const { count } = await prisma.transaction.deleteMany({ where: { id: req.params.id, userId: req.user!.userId } });
    if (!count) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    res.json({ message: 'Transaction deleted' });
  }),
);

export default router;

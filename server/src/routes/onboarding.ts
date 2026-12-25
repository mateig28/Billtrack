import { Router } from 'express';
import type { RecurringRule } from '@prisma/client';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { toPublicUser } from '../lib/users';
import { amountField, dateField } from '../lib/fields';
import { categoryIds, requireCategory } from '../lib/category-lookup';
import { addDays, nextMonthlyDate, todayUtcNoon } from '../lib/dates';
import { changeCurrency } from '../social/currency';
import { SocialError } from '../social/service';
import { answersSchema, mergePreferences, toJson } from '../lib/preferences';
import { COST_PRESETS, INCOME_PRESETS, perMonth, type CostKey, type IncomeKey } from '../engine/personalize';
import { anchorOf, materializeDue } from '../recurring/engine';
import { BIRTH_YEAR_NEEDED, hasAdultBirthYear, profileSchema } from './auth';

const router = Router();

const keys = <K extends string>(presets: Record<K, unknown>) => z.enum(Object.keys(presets) as [K, ...K[]]);

const itemFields = {
  /** The rule this answer already created, when the setup is run again. */
  id: z.string().max(60).optional(),
  name: z.string().trim().max(60, 'Keep the name under 60 characters').optional(),
  amount: amountField('Add an amount above zero'),
  frequency: z.enum(['weekly', 'biweekly', 'monthly']),
  /** Day of the month (1–31), or day of the week (0 = Sunday) for weekly ones. */
  day: z.number().int().min(0).max(31),
};
const checkDay = (i: { frequency: string; day: number }) => (i.frequency === 'monthly' ? i.day >= 1 : i.day <= 6);

const onboardingSchema = profileSchema.pick({ displayName: true, currency: true, birthYear: true }).extend({
  preferences: answersSchema.optional(),
  income: z.array(z.object({ key: keys(INCOME_PRESETS), ...itemFields }).refine(checkDay, 'Check that day')).max(12).optional(),
  costs: z.array(z.object({ key: keys(COST_PRESETS), ...itemFields }).refine(checkDay, 'Check that day')).max(20).optional(),
  /** Repeating payments switched off while running the setup again. */
  removedRuleIds: z.array(z.string().max(60)).max(40).optional(),
  goals: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Give your goal a name').max(60, 'Keep the goal name under 60 characters'),
        targetAmount: amountField('The target should be more than zero'),
        deadline: dateField('Check that deadline').nullable().optional(),
      }),
    )
    .max(3, 'Three goals is plenty to start with')
    .optional(),
  budgets: z.array(z.object({ category: z.string().max(40), amount: amountField() })).max(8).optional(),
});

type Item = { id?: string; name?: string; amount: number; frequency: 'weekly' | 'biweekly' | 'monthly'; day: number };

/** When it next happens, today included. */
function firstDate(item: Item): Date {
  if (item.frequency === 'monthly') return nextMonthlyDate(item.day);
  const today = todayUtcNoon();
  return addDays(today, (item.day - today.getUTCDay() + 7) % 7);
}

const presentRule = (r: RecurringRule) => ({
  id: r.id,
  name: r.name,
  type: r.type,
  amount: r.amount,
  frequency: r.frequency,
  interval: r.interval,
  day: r.frequency === 'monthly' ? anchorOf(r) : r.nextDate.getUTCDay(),
});

// GET /api/onboarding — what is already set up, so running the setup again starts from there
router.get(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const now = new Date();
    const [rules, goals, budgets] = await Promise.all([
      prisma.recurringRule.findMany({ where: { userId, active: true }, orderBy: { createdAt: 'asc' } }),
      prisma.savingGoal.findMany({ where: { userId, isCompleted: false }, orderBy: { priority: 'asc' }, select: { id: true, name: true, targetAmount: true } }),
      prisma.monthlyBudget.findMany({ where: { userId, month: now.getUTCMonth() + 1, year: now.getUTCFullYear() }, select: { amount: true, category: { select: { name: true } } } }),
    ]);
    res.json({ rules: rules.map(presentRule), goals, budgets: budgets.map((b) => ({ category: b.category.name, amount: b.amount })) });
  }),
);

// POST /api/onboarding — save the answers and set everything up. Every part is optional (each step can be skipped);
// a part that is missing is left as it was. Sending the same thing twice doesn't create anything twice.
router.post(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(onboardingSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    if (!(await hasAdultBirthYear(userId, body.birthYear))) {
      res.status(400).json(BIRTH_YEAR_NEEDED);
      return;
    }
    if (body.currency) {
      try {
        await changeCurrency(userId, body.currency);
      } catch (err) {
        if (!(err instanceof SocialError)) throw err;
        res.status(err.status).json({ error: err.message, field: 'currency' });
        return;
      }
    }
    const cats = await categoryIds();
    const { income, costs, goals, budgets, removedRuleIds } = body;
    const wanted = [
      ...(income ?? []).map((i) => ({ ...i, type: 'income' as const, preset: INCOME_PRESETS[i.key as IncomeKey], subscription: false })),
      ...(costs ?? []).map((i) => ({ ...i, type: 'expense' as const, preset: COST_PRESETS[i.key as CostKey], subscription: 'subscription' in COST_PRESETS[i.key as CostKey] })),
    ];

    const setup = await prisma.$transaction(
      async (tx) => {
        const current = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { preferences: true } });
        const now = new Date();
        const preferences = mergePreferences(current.preferences, {
          ...body.preferences,
          ...(income && { sources: income.map((i) => i.key as IncomeKey) }),
          completedAt: now.toISOString(),
        });

        if (removedRuleIds?.length) await tx.recurringRule.updateMany({ where: { userId, id: { in: removedRuleIds } }, data: { active: false } });

        const existing = await tx.recurringRule.findMany({ where: { userId } });
        const rules: RecurringRule[] = [];
        for (const item of wanted) {
          const name = item.name || item.preset.name;
          const same = existing.find((r) => r.id === item.id) ?? existing.find((r) => r.origin === 'onboarding' && r.type === item.type && r.name.toLowerCase() === name.toLowerCase());
          const schedule = { amount: item.amount, frequency: item.frequency === 'monthly' ? 'monthly' : 'weekly', interval: item.frequency === 'biweekly' ? 2 : 1 };
          if (same) {
            const before = presentRule(same);
            const moved = before.frequency !== schedule.frequency || before.interval !== schedule.interval || before.day !== item.day || !same.active;
            const nextDate = firstDate(item);
            // The date only moves when the schedule changed, so a payment that already happened isn't added again.
            rules.push(await tx.recurringRule.update({ where: { id: same.id }, data: { ...schedule, name, active: true, ...(moved && { nextDate, anchorDay: item.frequency === 'monthly' ? item.day : nextDate.getUTCDate() }) } }));
          } else {
            const nextDate = firstDate(item);
            rules.push(
              await tx.recurringRule.create({
                data: {
                  ...schedule, userId, type: item.type, name, nextDate, categoryId: requireCategory(cats, item.type, item.preset.category),
                  anchorDay: item.frequency === 'monthly' ? item.day : nextDate.getUTCDate(), isSubscription: item.subscription, origin: 'onboarding',
                },
              }),
            );
          }
        }

        const saved = [];
        if (goals?.length) {
          const active = await tx.savingGoal.findMany({ where: { userId, isCompleted: false }, orderBy: { priority: 'desc' } });
          let priority = active[0]?.priority ?? 0;
          for (const g of goals) {
            const same = active.find((a) => a.name.toLowerCase() === g.name.toLowerCase());
            const data = { name: g.name, targetAmount: g.targetAmount, deadline: g.deadline ?? null };
            saved.push(same ? await tx.savingGoal.update({ where: { id: same.id }, data }) : await tx.savingGoal.create({ data: { ...data, userId, priority: ++priority } }));
          }
        }

        const month = { month: now.getUTCMonth() + 1, year: now.getUTCFullYear() };
        const set = (budgets ?? []).filter((b) => cats.has(`expense:${b.category}`));
        for (const b of set) {
          const key = { categoryId: requireCategory(cats, 'expense', b.category), userId, ...month };
          await tx.monthlyBudget.upsert({ where: { categoryId_month_year_userId: key }, update: { amount: b.amount }, create: { ...key, amount: b.amount } });
        }

        const monthly = (income ?? []).filter((i) => i.frequency === 'monthly').sort((a, b) => b.amount - a.amount)[0];
        const user = await tx.user.update({
          where: { id: userId },
          data: {
            ...(body.displayName !== undefined && { displayName: body.displayName || null }),
            birthYear: body.birthYear,
            ...(income?.length && { monthlyIncome: Math.round(income.reduce((s, i) => s + perMonth(i), 0) * 100) / 100, ...(monthly && { payday: monthly.day }) }),
            preferences: toJson(preferences),
            onboardingCompleted: true,
          },
        });
        return { user, rules, goals: saved, budgets: set };
      },
      { maxWait: 10_000, timeout: 20_000 },
    );
    // Something may be due today already.
    await materializeDue(userId).catch((err) => console.error('Adding due payments after setup failed:', err));

    res.json({
      ...toPublicUser(setup.user),
      setup: { rules: setup.rules.map(presentRule), goals: setup.goals.map((g) => ({ id: g.id, name: g.name, targetAmount: g.targetAmount })), budgets: setup.budgets },
    });
  }),
);

// POST /api/onboarding/later — an existing account said "not now" to the new setup; it isn't offered again
router.post(
  '/later',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const { preferences } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { preferences: true } });
    const user = await prisma.user.update({ where: { id: userId }, data: { preferences: toJson(mergePreferences(preferences, { offerDismissedAt: new Date().toISOString() })) } });
    res.json(toPublicUser(user));
  }),
);

export default router;

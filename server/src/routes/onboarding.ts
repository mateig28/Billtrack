import { Router } from 'express';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, z } from '../lib/http';
import { toPublicUser } from '../lib/users';
import { amountField, dateField } from '../lib/fields';
import { categoryIds, requireCategory } from '../lib/category-lookup';
import { nextMonthlyDate } from '../lib/dates';
import { BIRTH_YEAR_NEEDED, hasAdultBirthYear, profileSchema } from './auth';

const router = Router();

const onboardingSchema = profileSchema
  .pick({ displayName: true, currency: true, birthYear: true, monthlyIncome: true, payday: true })
  .extend({
    goal: z
      .object({
        name: z.string().trim().min(1, 'Give your goal a name').max(60, 'Keep the goal name under 60 characters'),
        targetAmount: amountField('The target should be more than zero'),
        deadline: dateField('Check that deadline').nullable().optional(),
      })
      .nullable()
      .optional(),
  });

// POST /api/onboarding — save the answers, create the income rule and the first goal, mark onboarding done.
// Every field is optional (each step can be skipped).
router.post(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(onboardingSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const { goal, ...profile } = body;
    if (!(await hasAdultBirthYear(userId, profile.birthYear))) {
      res.status(400).json(BIRTH_YEAR_NEEDED);
      return;
    }

    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: { ...profile, displayName: profile.displayName || null, onboardingCompleted: true },
      });

      if (profile.monthlyIncome && profile.monthlyIncome > 0) {
        const cats = await categoryIds();
        const rule = {
          type: 'income',
          name: 'Monthly money in',
          amount: profile.monthlyIncome,
          categoryId: requireCategory(cats, 'income', 'Other Income'),
          frequency: 'monthly',
          nextDate: nextMonthlyDate(profile.payday ?? 1),
          anchorDay: profile.payday ?? 1,
          origin: 'onboarding',
        };
        const existing = await tx.recurringRule.findFirst({ where: { userId, origin: 'onboarding' } });
        if (existing) await tx.recurringRule.update({ where: { id: existing.id }, data: rule });
        else await tx.recurringRule.create({ data: { ...rule, userId } });
      }

      if (goal) {
        const top = await tx.savingGoal.findFirst({ where: { userId }, orderBy: { priority: 'desc' } });
        await tx.savingGoal.create({
          data: { userId, name: goal.name, targetAmount: goal.targetAmount, deadline: goal.deadline ?? null, priority: (top?.priority ?? 0) + 1 },
        });
      }
      return updated;
    });

    res.json(toPublicUser(user));
  }),
);

export default router;

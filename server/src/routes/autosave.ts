import { Router } from 'express';
import type { AutoRule } from '@prisma/client';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { runAutoSave } from '../autosave/run';
import { monthBounds, planTransactions, usedThisMonth } from '../autosave/run';
import { CONFIG_SCHEMAS, dayKey, lastMonth, preview, RULE_TYPES, sweepAmount, type PlanTx, type RuleConfig, type RuleType } from '../autosave/plan';
import { loadForecast } from '../engine/context';
import { amountField } from '../lib/fields';
import { todayUtcNoon } from '../lib/dates';
import { money } from '../lib/money';
import { handle, parseOr400, rateLimit, z } from '../lib/http';
import { notify } from '../notifications/notify';

const router = Router();
router.use(authenticate);
const writes = rateLimit({ limit: 60, windowMs: 10 * 60_000, message: 'Easy there. Try again in a few minutes.' });

const MAX_RULES = 12;
const NOT_FOUND = { error: 'Rule not found' };

const capField = amountField('The monthly cap should be more than zero').nullable();
const ruleSchema = z.object({
  type: z.enum(RULE_TYPES, { error: 'Pick a kind of rule' }),
  goalId: z.string({ error: 'Pick a goal' }).min(1, 'Pick a goal').max(40),
  config: z.record(z.string(), z.unknown(), { error: 'Finish setting up the rule' }),
  capMonthly: capField.optional(),
});
const patchSchema = z.object({
  goalId: ruleSchema.shape.goalId.optional(),
  config: ruleSchema.shape.config.optional(),
  capMonthly: capField.optional(),
  active: z.boolean().optional(),
});

const ownsGoal = async (userId: string, goalId: string) =>
  (await prisma.savingGoal.count({ where: { id: goalId, userId, isCompleted: false } })) > 0;

/** A failed run must not take the page down: the hourly job tries again. */
const catchUp = (userId: string) =>
  runAutoSave(userId).catch((err) => {
    console.error('Auto-save on read failed:', err);
    return 0;
  });

/** Runs that still hold money: applied, this month, and their deposit hasn't been removed by hand. */
async function monthTotal(userId: string, now: Date) {
  const runs = await prisma.autoRuleRun.findMany({ where: { userId, status: 'applied', createdAt: monthBounds(now) }, select: { depositId: true } });
  if (!runs.length) return 0;
  const sum = await prisma.savingsDeposit.aggregate({ where: { userId, id: { in: runs.map((r) => r.depositId ?? '') } }, _sum: { amount: true } });
  return Math.round((sum._sum.amount ?? 0) * 100) / 100;
}

/** "Last month this would have saved X". A sweep answers "if it ran today" instead. */
async function previewer(userId: string, now: Date) {
  const { from, to } = lastMonth(now);
  let txs: Promise<PlanTx[]> | undefined;
  let forecast: ReturnType<typeof loadForecast> | undefined;
  return async (type: RuleType, config: RuleConfig, capMonthly: number | null) => {
    if (type === 'sweep') {
      const f = await (forecast ??= loadForecast(userId, now));
      const spare = sweepAmount(f.balance, f.safeToSpend, f.buffer, config.keep ?? 0);
      return { basis: 'now' as const, amount: capMonthly === null ? spare : Math.min(spare, capMonthly), count: spare > 0 ? 1 : 0 };
    }
    return { basis: 'lastMonth' as const, ...preview(type, config, capMonthly, await (txs ??= planTransactions(userId, from, to))) };
  };
}

function parseConfig(type: RuleType, config: unknown) {
  const result = CONFIG_SCHEMAS[type].safeParse(config);
  if (!result.success) return { error: result.error.issues[0]?.message ?? 'Check the rule settings' };
  return { config: result.data as RuleConfig };
}

// GET /api/autosave — rules, this month's total and the run log
router.get(
  '/',
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const ran = await catchUp(userId);
    const now = new Date();
    const [rules, runs, goals, used, total, user] = await Promise.all([
      prisma.autoRule.findMany({ where: { userId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
      prisma.autoRuleRun.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 30 }),
      prisma.savingGoal.findMany({ where: { userId }, select: { id: true, name: true, isCompleted: true }, orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }] }),
      usedThisMonth(userId, now),
      monthTotal(userId, now),
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { monthlyIncome: true } }),
    ]);
    const kept = new Set(
      (await prisma.savingsDeposit.findMany({ where: { userId, id: { in: runs.map((r) => r.depositId ?? '') } }, select: { id: true } })).map((d) => d.id),
    );
    const open = new Map(goals.filter((g) => !g.isCompleted).map((g) => [g.id, g.name]));
    const run = await previewer(userId, now);
    res.json({
      applied: ran,
      monthTotal: total,
      defaults: { minIncome: user.monthlyIncome ? Math.max(1, Math.round(user.monthlyIncome * 0.25)) : 100 },
      goals: goals.filter((g) => !g.isCompleted).map((g) => ({ id: g.id, name: g.name })),
      rules: await Promise.all(
        rules.map(async (r) => ({
          id: r.id,
          type: r.type,
          goalId: r.goalId,
          goalName: (r.goalId && open.get(r.goalId)) || null,
          config: r.config,
          capMonthly: r.capMonthly,
          active: r.active,
          usedThisMonth: Math.round((used.get(r.id) ?? 0) * 100) / 100,
          preview: await run(r.type as RuleType, r.config as unknown as RuleConfig, r.capMonthly),
        })),
      ),
      runs: runs.map((r) => ({
        id: r.id,
        ruleId: r.ruleId,
        amount: r.amount,
        status: r.status === 'applied' && !kept.has(r.depositId ?? '') ? 'removed' : r.status,
        note: r.note,
        createdAt: r.createdAt,
      })),
    });
  }),
);

// GET /api/autosave/summary — the Home card
router.get(
  '/summary',
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const rules = await prisma.autoRule.findMany({ where: { userId }, select: { active: true } });
    const applied = rules.length ? await catchUp(userId) : 0;
    res.json({ applied, rules: rules.length, active: rules.filter((r) => r.active).length, monthTotal: rules.length ? await monthTotal(userId, new Date()) : 0 });
  }),
);

// POST /api/autosave/preview — what a rule being set up would have saved
router.post(
  '/preview',
  rateLimit({ limit: 120, windowMs: 10 * 60_000, message: 'Easy there. Try again in a few minutes.' }),
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(ruleSchema.omit({ goalId: true }), req.body, res);
    if (!body) return;
    const parsed = parseConfig(body.type, body.config);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error, field: 'config' });
      return;
    }
    const run = await previewer(req.user!.userId, new Date());
    res.json(await run(body.type, parsed.config, body.capMonthly ?? null));
  }),
);

// POST /api/autosave/rules
router.post(
  '/rules',
  writes,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(ruleSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const parsed = parseConfig(body.type, body.config);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error, field: 'config' });
      return;
    }
    if (!(await ownsGoal(userId, body.goalId))) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }
    if ((await prisma.autoRule.count({ where: { userId } })) >= MAX_RULES) {
      res.status(400).json({ error: `That’s the limit of ${MAX_RULES} rules. Delete one first.` });
      return;
    }
    const rule = await prisma.autoRule.create({
      data: { userId, type: body.type, goalId: body.goalId, capMonthly: body.capMonthly ?? null, config: { ...parsed.config, since: dayKey(todayUtcNoon()) } },
    });
    await catchUp(userId);
    res.status(201).json(rule);
  }),
);

// PATCH /api/autosave/rules/:id — edit, pause or resume
router.patch(
  '/rules/:id',
  writes,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(patchSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const find = () => prisma.autoRule.findFirst({ where: { id: req.params.id, userId } });
    let rule: AutoRule | null = await find();
    if (!rule) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    const old = rule.config as unknown as RuleConfig;
    let config: RuleConfig | undefined;
    if (body.config) {
      const parsed = parseConfig(rule.type as RuleType, body.config);
      if ('error' in parsed) {
        res.status(400).json({ error: parsed.error, field: 'config' });
        return;
      }
      config = { ...parsed.config, since: old.since };
    }
    if (body.goalId && !(await ownsGoal(userId, body.goalId))) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }
    // Settle what's already due under the old settings first.
    await catchUp(userId);
    rule = await find();
    if (!rule) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    // Nothing from before a resume, or before a change of what counts, is picked up later.
    const resumed = body.active === true && !rule.active;
    const rematched = !!config && JSON.stringify({ ...config, since: 0 }) !== JSON.stringify({ ...old, since: 0 });
    if (resumed || rematched) config = { ...(config ?? old), since: dayKey(todayUtcNoon()) };
    const saved = await prisma.autoRule.update({
      where: { id: rule.id },
      data: { goalId: body.goalId, capMonthly: body.capMonthly, active: body.active, ...(config && { config: { ...config } }) },
    });
    await catchUp(userId);
    res.json(saved);
  }),
);

// DELETE /api/autosave/rules/:id — money already set aside stays where it is
router.delete(
  '/rules/:id',
  writes,
  handle<AuthRequest>(async (req, res) => {
    const { count } = await prisma.autoRule.deleteMany({ where: { id: req.params.id, userId: req.user!.userId } });
    if (!count) {
      res.status(404).json(NOT_FOUND);
      return;
    }
    res.json({ message: 'Rule deleted' });
  }),
);

// POST /api/autosave/runs/:id/undo — the run stays in the log, so it is never applied again
router.post(
  '/runs/:id/undo',
  writes,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const run = await prisma.autoRuleRun.findFirst({ where: { id: req.params.id, userId } });
    if (!run) {
      res.status(404).json({ error: 'Run not found' });
      return;
    }
    const undone = await prisma.$transaction(async (tx) => {
      const { count } = await tx.autoRuleRun.updateMany({ where: { id: run.id, userId, status: 'applied' }, data: { status: 'undone' } });
      if (count) await tx.savingsDeposit.deleteMany({ where: { id: run.depositId ?? '', userId } });
      return count;
    });
    if (!undone) {
      res.status(400).json({ error: 'There’s nothing to undo there' });
      return;
    }
    res.json({ message: 'Undone' });
  }),
);

// POST /api/autosave/remind — a nudge in the inbox to do the real transfer
router.post(
  '/remind',
  writes,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const now = new Date();
    const [total, user] = await Promise.all([monthTotal(userId, now), prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true } })]);
    if (total <= 0) {
      res.status(400).json({ error: 'Nothing set aside this month yet' });
      return;
    }
    await notify(userId, 'autosave', {
      title: `Move ${money(total, user.currency)} in your bank app`,
      body: 'That’s what auto-save set aside in Vireo this month. Make it real.',
      link: '/goals?tab=autosave',
      dedupeKey: `autosave:remind:${dayKey(now)}:${Math.round(total * 100)}`,
    });
    res.json({ message: 'Added to your notifications' });
  }),
);

export default router;

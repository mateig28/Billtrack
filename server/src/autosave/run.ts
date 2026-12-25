// Applies auto-save rules that are due. A run row is claimed first (unique rule + period), so nothing happens twice.
import type { AutoRule, AutoRuleRun } from '@prisma/client';
import { inTransaction, prisma } from '../db';
import { loadForecast } from '../engine/context';
import { GOAL_PURCHASE } from '../engine/goals';
import { money } from '../lib/money';
import { addDays, todayUtcNoon } from '../lib/dates';
import { isUniqueViolation } from '../lib/users';
import { notify } from '../notifications/notify';
import { materializeDueThrottled } from '../recurring/engine';
import { decide, effectiveStart, planRuns, sweepAmount, type Candidate, type PlanTx, type RuleConfig, type RuleType } from './plan';

export const monthBounds = (now: Date) => ({
  gte: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
  lt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
});

/** What each rule has set aside this month (undone runs don't count towards its cap). */
export async function usedThisMonth(userId: string, now: Date): Promise<Map<string, number>> {
  const rows = await prisma.autoRuleRun.groupBy({
    by: ['ruleId'],
    where: { userId, status: 'applied', createdAt: monthBounds(now) },
    _sum: { amount: true },
  });
  return new Map(rows.map((r) => [r.ruleId, r._sum.amount ?? 0]));
}

/** Transactions that rules can react to, from `from` on. */
export async function planTransactions(userId: string, from: Date, to: Date): Promise<PlanTx[]> {
  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      isPending: false,
      type: { in: ['income', 'expense'] },
      date: { gte: new Date(from.getTime() - 43_200_000), lt: new Date(to.getTime() + 43_200_000) },
      OR: [{ note: null }, { NOT: { note: { startsWith: GOAL_PURCHASE } } }],
    },
    select: { id: true, type: true, amount: true, date: true, categoryId: true, recurringRuleId: true, source: true, category: { select: { name: true } } },
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
  });
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    amount: r.amount,
    date: r.date,
    categoryId: r.categoryId,
    recurring: !!r.recurringRuleId || r.source === 'recurring',
    refund: r.category.name === 'Refunds',
  }));
}

/** One claim: the run row and its deposit are written together, or not at all. */
async function claim(rule: AutoRule, c: Candidate, decision: ReturnType<typeof decide>, goalName: string, now: Date): Promise<AutoRuleRun | null> {
  try {
    return await inTransaction(async (tx) => {
      const run = await tx.autoRuleRun.create({
        data: { ruleId: rule.id, userId: rule.userId, periodKey: c.periodKey, amount: decision.amount, status: decision.status, note: decision.note ?? c.reason, createdAt: now },
      });
      if (decision.status !== 'applied') return run;
      const deposit = await tx.savingsDeposit.create({
        data: { userId: rule.userId, goalId: rule.goalId, amount: decision.amount, date: now, paymentMethod: 'card', note: `Auto-save: ${c.reason} → ${goalName}`.slice(0, 200) },
      });
      return tx.autoRuleRun.update({ where: { id: run.id }, data: { depositId: deposit.id } });
    });
  } catch (err) {
    if (isUniqueViolation(err)) return null;
    throw err;
  }
}

async function runForUser(userId: string, now: Date): Promise<number> {
  await materializeDueThrottled(userId);
  const [rules, openGoals] = await Promise.all([
    prisma.autoRule.findMany({ where: { userId, active: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
    prisma.savingGoal.findMany({ where: { userId, isCompleted: false }, select: { id: true, name: true } }),
  ]);
  if (!rules.length) return 0;

  // A rule whose goal is finished or gone waits until a new one is picked.
  const goals = new Map(openGoals.map((g) => [g.id, g.name]));
  const live = rules.filter((r) => r.goalId && goals.has(r.goalId));
  if (!live.length) return 0;

  const planned = live.map((rule) => ({ rule, type: rule.type as RuleType, config: rule.config as unknown as RuleConfig, createdAt: rule.createdAt }));
  const from = planned.map((p) => effectiveStart(p, now)).reduce((a, b) => (a < b ? a : b));
  const [txs, runs] = await Promise.all([
    planned.some((p) => p.type !== 'sweep') ? planTransactions(userId, from, todayUtcNoon(now)) : [],
    prisma.autoRuleRun.findMany({ where: { userId, createdAt: { gte: addDays(from, -40) } }, select: { ruleId: true, periodKey: true } }),
  ]);
  const done = new Set(runs.map((r) => `${r.ruleId}|${r.periodKey}`));
  const due = planned
    .flatMap((p) => planRuns(p, txs, now).filter((c) => !done.has(`${p.rule.id}|${c.periodKey}`)).map((c) => ({ ...p, c })))
    // Sweeps go last: they take what the others left.
    .sort((a, b) => Number(a.type === 'sweep') - Number(b.type === 'sweep') || a.c.date.getTime() - b.c.date.getTime());
  if (!due.length) return 0;

  const forecast = await loadForecast(userId, now);
  let available = forecast.balance;
  let safe = forecast.safeToSpend;
  const used = await usedThisMonth(userId, now);
  const applied: { run: AutoRuleRun; payday: boolean; goal: string }[] = [];

  for (const { rule, type, config, c } of due) {
    const goal = goals.get(rule.goalId!)!;
    const capLeft = rule.capMonthly === null ? null : rule.capMonthly - (used.get(rule.id) ?? 0);
    let decision: ReturnType<typeof decide>;
    if (type === 'sweep') {
      const leftover = sweepAmount(available, safe, forecast.buffer, config.keep ?? 0);
      decision = leftover < 1 ? { status: 'skipped', amount: 0, note: 'Nothing spare to sweep this month' } : decide(leftover, capLeft, leftover);
    } else {
      decision = decide(c.amount, capLeft, available - forecast.buffer);
    }
    const run = await claim(rule, c, decision, goal, now);
    if (run?.status !== 'applied') continue;
    available -= run.amount;
    safe = Math.max(0, safe - run.amount);
    used.set(rule.id, (used.get(rule.id) ?? 0) + run.amount);
    applied.push({ run, payday: c.payday, goal });
  }
  if (!applied.length) return 0;

  // Another server instance may have set money aside at the same moment: take back what crossed the buffer.
  let balance = (await loadForecast(userId, now)).balance;
  while (applied.length && balance < forecast.buffer - 0.001) {
    const { run } = applied.pop()!;
    await prisma.$transaction([
      prisma.savingsDeposit.deleteMany({ where: { id: run.depositId!, userId } }),
      prisma.autoRuleRun.update({ where: { id: run.id }, data: { status: 'skipped', depositId: null, note: 'Skipped to keep your safety buffer' } }),
    ]);
    balance += run.amount;
  }
  await tell(userId, applied);
  return applied.length;
}

async function tell(userId: string, applied: { run: AutoRuleRun; payday: boolean; goal: string }[]) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { currency: true } });
  for (const payday of [true, false]) {
    const rows = applied.filter((a) => a.payday === payday);
    if (!rows.length) continue;
    const total = rows.reduce((sum, a) => sum + a.run.amount, 0);
    const names = [...new Set(rows.map((a) => a.goal))];
    const where = names.length === 1 ? names[0] : `${names.length} goals`;
    await notify(userId, payday ? 'payday' : 'autosave', {
      title: payday ? `Payday: ${money(total, user?.currency)} set aside` : `${money(total, user?.currency)} set aside`,
      body: `Auto-save put it towards ${where}. Vireo only sets it aside on paper, so move it in your bank app too.`,
      link: '/goals?tab=autosave',
      dedupeKey: `autosave:${rows[0].run.id}`,
    });
  }
}

// One run per person at a time on this server, so two rules can't both spend the same spare euro.
const queues = new Map<string, Promise<unknown>>();
function inTurn<T>(userId: string, job: () => Promise<T>): Promise<T> {
  const next = (queues.get(userId) ?? Promise.resolve()).then(job, job);
  const settled = next.catch(() => {});
  queues.set(userId, settled);
  void settled.then(() => queues.get(userId) === settled && queues.delete(userId));
  return next;
}

/** Applies auto-save rules that are due, for one person or everyone. Idempotent. Returns how many were applied. */
export async function runAutoSave(userId?: string, now = new Date()): Promise<number> {
  if (userId) return inTurn(userId, () => runForUser(userId, now));
  const owners = await prisma.autoRule.findMany({ where: { active: true, user: { isBot: false } }, select: { userId: true }, distinct: ['userId'] });
  let applied = 0;
  let failed = 0;
  for (const owner of owners) {
    try {
      applied += await inTurn(owner.userId, () => runForUser(owner.userId, now));
    } catch (err) {
      failed += 1;
      console.error('Auto-save failed:', err);
    }
  }
  if (failed) throw new Error(`Auto-save failed for ${failed} of ${owners.length} people`);
  return applied;
}

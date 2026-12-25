// Reads what each rule needs, saves progress, tells people, and unlocks badges. Safe to run again and again.
import type { Challenge, ChallengeParticipant } from '@prisma/client';
import { prisma } from '../db';
import { GOAL_PURCHASE } from '../engine/goal-note';
import { isUniqueViolation } from '../lib/users';
import { notify } from '../notifications/notify';
import { BADGES, catalogEntry, type ChallengeConfig } from './catalog';
import { bestStreak, botResult, dayKey, earnedBadges, evaluate, ruleFor, shiftDay, todayIn, type Facts, type Result, type Rule } from './evaluate';

export type FullChallenge = Challenge & { participants: ChallengeParticipant[] };

export const configOf = (c: Challenge) => (c.config ?? {}) as unknown as ChallengeConfig;

const from = (day: string) => new Date(`${day}T00:00:00Z`);
const until = (day: string) => new Date(`${shiftDay(day, 1)}T00:00:00Z`);

/** Days with something written down. Bills that write themselves don't count. */
export async function loggedDays(userId: string, since?: string): Promise<Set<string>> {
  const rows = await prisma.transaction.findMany({
    where: { userId, isPending: false, type: { in: ['income', 'expense'] }, source: { not: 'recurring' }, ...(since && { date: { gte: from(since) } }) },
    select: { date: true },
  });
  return new Set(rows.map((r) => dayKey(r.date)));
}

async function factsFor(userId: string, rule: Rule, config: ChallengeConfig, start: string, end: string): Promise<Facts> {
  const window = { gte: from(start), lt: until(end) };
  if (rule.kind === 'log') return { logged: await loggedDays(userId, start) };
  if (rule.kind === 'save') {
    const rows = await prisma.savingsDeposit.findMany({ where: { userId, date: window }, select: { amount: true, date: true } });
    return { deposits: rows.map((r) => ({ day: dayKey(r.date), amount: r.amount })) };
  }
  if (rule.kind === 'impulse') {
    const rows = await prisma.wishlistItem.findMany({ where: { userId, status: 'skipped', decidedAt: window }, select: { decidedAt: true } });
    return { skipped: rows.map((r) => dayKey(r.decidedAt!)) };
  }
  if (rule.kind === 'subs') {
    const ids = config.snapshots?.[userId] ?? [];
    const stillOn = await prisma.recurringRule.count({ where: { userId, id: { in: ids }, active: true } });
    return { cancelled: ids.length - stillOn };
  }
  const rows = await prisma.transaction.findMany({
    where: { userId, type: 'expense', isPending: false, recurringRuleId: null, date: window },
    select: { date: true, amount: true, categoryId: true, merchant: true, note: true, category: { select: { name: true } } },
  });
  return {
    expenses: rows
      .filter((r) => !r.note?.startsWith(GOAL_PURCHASE))
      .map((r) => ({ day: dayKey(r.date), amount: r.amount, category: r.category.name, categoryId: r.categoryId, text: `${r.merchant ?? ''} ${r.note ?? ''}` })),
  };
}

export async function measure(userId: string, challenge: Challenge, today: string): Promise<Result | null> {
  const entry = catalogEntry(challenge.key);
  if (!entry) return null;
  const config = configOf(challenge);
  const rule = ruleFor(entry, config);
  const start = dayKey(challenge.startDate);
  const end = dayKey(challenge.endDate);
  return evaluate(rule, await factsFor(userId, rule, config, start, end), start, end, today);
}

/** Brings every participant of one challenge up to date and returns it. Finished runs are never re-judged. */
export async function evaluateChallenge(challenge: FullChallenge, now = new Date()): Promise<FullChallenge> {
  const users = await prisma.user.findMany({ where: { id: { in: challenge.participants.map((p) => p.userId) } }, select: { id: true, isBot: true, timezone: true } });
  const start = dayKey(challenge.startDate);
  const end = dayKey(challenge.endDate);
  const link = `/goals?tab=challenges&challenge=${challenge.id}`;

  for (const p of challenge.participants) {
    const user = users.find((u) => u.id === p.userId);
    if (!user) continue;
    const today = todayIn(user.timezone, now);
    if (p.status === 'invited' && today > end) {
      await prisma.challengeParticipant.updateMany({ where: { id: p.id, status: 'invited' }, data: { status: 'declined' } });
      p.status = 'declined';
      continue;
    }
    if (p.status !== 'active') continue;
    const result = user.isBot ? botResult(`${p.userId}:${challenge.id}`, start, end, today, configOf(challenge).botsHold) : await measure(p.userId, challenge, today);
    if (!result) continue;
    const finished = result.status !== 'active';
    const status = finished ? result.status : 'active';
    if (status !== p.status || result.progress !== p.progress) {
      // The status check makes a second run (or a cron overlap) a no-op.
      const { count } = await prisma.challengeParticipant.updateMany({
        where: { id: p.id, status: 'active' },
        data: { status, progress: result.progress, finishedAt: finished ? now : null },
      });
      if (!count) continue;
      p.status = status;
      p.progress = result.progress;
      p.finishedAt = finished ? now : null;
    }
    if (user.isBot) continue;
    if (finished) {
      await notify(p.userId, 'challenge', {
        title: status === 'won' ? `You did it: ${challenge.title}` : `${challenge.title} got away this time`,
        body: status === 'won' ? 'Challenge complete. Come and take a bow.' : 'No drama. Another round is one tap away.',
        link,
        dedupeKey: `ch:${challenge.id}:done`,
      });
    } else if (result.progress >= 50 && today > start) {
      await notify(p.userId, 'challenge', { title: `Halfway through ${challenge.title}`, body: 'The hard part is behind you. Probably.', link, dedupeKey: `ch:${challenge.id}:half` });
    }
  }
  return challenge;
}

async function badgeStats(userId: string) {
  const [splits, settlements, logged, wins, autoSaved, skipped, goalsReached] = await Promise.all([
    prisma.sharedExpense.count({ where: { OR: [{ creatorId: userId }, { payer: userId }, { shares: { some: { party: userId } } }] } }),
    prisma.payment.count({ where: { status: 'confirmed', OR: [{ fromParty: userId }, { toParty: userId }] } }),
    loggedDays(userId),
    prisma.challengeParticipant.findMany({
      where: { userId, status: 'won' },
      select: { challenge: { select: { participants: { where: { status: { in: ['active', 'won', 'lost'] } }, select: { id: true } } } } },
    }),
    prisma.autoRuleRun.aggregate({ where: { userId, status: 'applied' }, _sum: { amount: true } }),
    prisma.wishlistItem.findMany({ where: { userId, status: 'skipped', decidedAt: { not: null } }, select: { decidedAt: true } }),
    prisma.savingGoal.count({ where: { userId, isCompleted: true } }),
  ]);
  return {
    splits,
    settlements,
    bestStreak: bestStreak(logged),
    wins: wins.length,
    friendWins: wins.filter((w) => w.challenge.participants.length > 1).length,
    autoSaved: autoSaved._sum.amount ?? 0,
    skipped: skipped.map((s) => dayKey(s.decidedAt!)),
    goalsReached,
  };
}

/** Unlocks whatever is newly earned. The unique index means each badge happens exactly once. */
export async function unlockBadges(userId: string): Promise<string[]> {
  const have = new Set((await prisma.badge.findMany({ where: { userId }, select: { key: true } })).map((b) => b.key));
  if (have.size >= BADGES.length) return [];
  const fresh: string[] = [];
  for (const key of earnedBadges(await badgeStats(userId))) {
    if (have.has(key)) continue;
    try {
      await prisma.badge.create({ data: { userId, key } });
    } catch (err) {
      if (isUniqueViolation(err)) continue;
      throw err;
    }
    fresh.push(key);
    const badge = BADGES.find((b) => b.key === key)!;
    await notify(userId, 'badge', { title: `Badge unlocked: ${badge.name}`, body: badge.description, link: '/settings', dedupeKey: `badge:${key}` });
  }
  return fresh;
}

const open = { participants: { some: { status: { in: ['active', 'invited'] } } } };

/** Updates progress, finishes challenges and unlocks badges. Idempotent. */
export async function runChallenges(userId?: string, now = new Date()): Promise<void> {
  const challenges = await prisma.challenge.findMany({
    where: userId ? { participants: { some: { userId, status: { in: ['active', 'invited'] } } } } : open,
    include: { participants: true },
    orderBy: { endDate: 'asc' },
    take: 500,
  });
  for (const c of challenges) await evaluateChallenge(c, now);

  let ids = userId ? [userId] : [];
  if (!userId) {
    const since = new Date(now.getTime() - 2 * 86_400_000);
    const active = await prisma.user.findMany({
      where: { isBot: false, OR: [{ transactions: { some: { createdAt: { gte: since } } } }, { challenges: { some: { finishedAt: { gte: since } } } }] },
      select: { id: true },
      take: 500,
    });
    ids = active.map((u) => u.id);
  }
  for (const id of ids) await unlockBadges(id);
}

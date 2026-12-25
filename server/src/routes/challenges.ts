import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { MAX_AMOUNT } from '../lib/fields';
import { handle, parseOr400, rateLimit, z } from '../lib/http';
import { money } from '../lib/money';
import { readPreferences } from '../lib/preferences';
import { notify } from '../notifications/notify';
import { publicHandle } from '../social/rules';
import { friendIds, partyInfo } from '../social/service';
import { BADGES, CATALOG, catalogEntry, type ChallengeConfig } from '../challenges/catalog';
import { dayKey, daysBetween, isCafe, loggingStreak, nextSaturday, shiftDay, suggest, todayIn } from '../challenges/evaluate';
import { configOf, evaluateChallenge, loggedDays, measure, unlockBadges, type FullChallenge } from '../challenges/run';

const router = Router();
const NOT_FOUND = { error: 'We couldn’t find that challenge' };
const REACTIONS = ['👏', '🔥', '💪'] as const;
const MAX_RUNNING = 6;

const createLimit = rateLimit({ limit: 30, windowMs: 60 * 60_000, message: 'That’s a lot of challenges. Finish one and come back in a bit.' });
const reactLimit = rateLimit({ limit: 60, windowMs: 10 * 60_000, message: 'Easy on the applause. Try again in a few minutes.' });

interface Reaction {
  from: string;
  emoji: string;
  at: string;
}
const reactionsOf = (raw: unknown) => (Array.isArray(raw) ? (raw as Reaction[]) : []);

async function me(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true, timezone: true, preferences: true, displayName: true, handle: true } });
  return { ...user, today: todayIn(user.timezone), name: user.displayName || (user.handle ? `@${publicHandle(user.handle)}` : 'A friend') };
}

/** The challenges this person is (or was) part of, newest first, brought up to date. */
async function mine(userId: string): Promise<FullChallenge[]> {
  const list = await prisma.challenge.findMany({
    where: { participants: { some: { userId, status: { in: ['invited', 'active', 'won', 'lost'] } } } },
    include: { participants: true },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  return Promise.all(list.map((c) => (c.participants.some((p) => p.status === 'active' || p.status === 'invited') ? evaluateChallenge(c) : c)));
}

/** What counts, in plain words. Amounts here are the challenge's own rules, the same for everyone in it. */
function rules(key: string, config: ChallengeConfig, currency: string): string[] {
  const entry = catalogEntry(key);
  if (!entry) return [];
  const autopilot = 'Bills on autopilot, transfers and goal purchases never count.';
  switch (entry.kind) {
    case 'avoid':
      return [`No spending in: ${entry.categories!.join(', ')}.`, key === 'no_spend_weekend' ? 'Groceries, transport and bills are fine.' : 'Cooking and eating out are fine.', autopilot];
    case 'cap_amount':
      return [`${config.categoryName ?? entry.categories!.join(' + ')} stays at or under ${money(config.cap ?? 0, currency)} in total.`, autopilot];
    case 'cap_count':
      return [`At most ${config.limit} café purchases.`, 'A café purchase is an Eating Out entry that mentions coffee, a latte, a café or a kiosk.'];
    case 'save':
      return [`Set aside at least ${money(config.target ?? 0, currency)} in total.`, 'Every deposit into savings counts, auto-save included.'];
    case 'subs':
      return ['Open Activity → Repeating → Subscriptions and look through them.', 'Pause or remove at least one you had when you started.'];
    case 'impulse':
      return ['Let go of 2 wishlist items (“skip it”) before time runs out.'];
    case 'log':
      return ['Add at least one expense or income every day.', 'One missed day is forgiven. Two ends the run.'];
  }
}

async function present(challenges: FullChallenge[], userId: string) {
  const [viewer, people] = await Promise.all([me(userId), partyInfo(challenges.flatMap((c) => c.participants.map((p) => p.userId)))]);
  return Promise.all(
    challenges.map(async (c) => {
      const own = c.participants.find((p) => p.userId === userId)!;
      const entry = catalogEntry(c.key);
      const start = dayKey(c.startDate);
      const end = dayKey(c.endDate);
      const shown = c.participants.filter((p) => p.status !== 'declined' && p.status !== 'left');
      const creator = c.participants.find((p) => p.userId === c.creatorId);
      // Only my own numbers are ever worked out for the answer. Friends get a name, a percentage and a status.
      const result = own.status === 'invited' ? null : await measure(userId, c, own.finishedAt ? dayKey(own.finishedAt) : viewer.today);
      return {
        id: c.id,
        key: c.key,
        title: c.title,
        icon: entry?.icon ?? 'Trophy',
        startDate: start,
        endDate: end,
        totalDays: daysBetween(start, end) + 1,
        daysLeft: Math.max(0, daysBetween(viewer.today > start ? viewer.today : start, end) + 1),
        startsIn: Math.max(0, daysBetween(viewer.today, start)),
        status: own.status,
        progress: own.progress,
        finishedAt: own.finishedAt,
        today: own.status === 'won' ? 'done' : own.status === 'lost' ? 'broken' : (result?.today ?? 'upcoming'),
        streak: result?.streak ?? 0,
        measure: result && { value: result.value, target: result.target, unit: result.unit },
        rules: rules(c.key, configOf(c), viewer.currency),
        invitedBy: c.creatorId !== userId ? (people.get(creator?.userId ?? c.creatorId)?.name ?? 'A friend') : null,
        participants:
          shown.length > 1
            ? shown
                .map((p) => {
                  const who = people.get(p.userId);
                  const got = reactionsOf(p.reactions);
                  return {
                    id: p.id,
                    name: who?.name ?? 'A friend',
                    isMe: p.userId === userId,
                    isBot: who?.isBot ?? false,
                    status: p.status,
                    progress: p.status === 'invited' ? 0 : p.progress,
                    reactions: REACTIONS.map((emoji) => ({ emoji, count: got.filter((r) => r.emoji === emoji).length, mine: got.some((r) => r.emoji === emoji && r.from === userId) })),
                  };
                })
                .sort((a, b) => Number(b.status === 'won') - Number(a.status === 'won') || b.progress - a.progress)
            : [],
      };
    }),
  );
}

async function streakFor(userId: string, today: string) {
  return loggingStreak(await loggedDays(userId, shiftDay(today, -400)), today);
}

async function badgesFor(userId: string) {
  const have = await prisma.badge.findMany({ where: { userId } });
  return BADGES.map((b) => ({ ...b, unlockedAt: have.find((h) => h.key === b.key)?.unlockedAt ?? null }));
}

async function suggestions(userId: string, taken: string[]) {
  const viewer = await me(userId);
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [rows, subscriptions, openWishes, entries] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, type: 'expense', isPending: false, date: { gte: since }, category: { name: { in: ['Eating Out', 'Food Delivery'] } } },
      select: { amount: true, merchant: true, note: true, categoryId: true, category: { select: { name: true } } },
    }),
    prisma.recurringRule.count({ where: { userId, active: true, isSubscription: true } }),
    prisma.wishlistItem.count({ where: { userId, status: { in: ['cooling', 'ready'] } } }),
    prisma.transaction.count({ where: { userId } }),
  ]);
  const expenses = rows.map((r) => ({ day: '', amount: r.amount, category: r.category.name, categoryId: r.categoryId, text: `${r.merchant ?? ''} ${r.note ?? ''}` }));
  const total = (name: string) => Math.round(expenses.filter((e) => e.category === name).reduce((s, e) => s + e.amount, 0));
  return suggest(
    { delivery: total('Food Delivery'), eatingOut: total('Eating Out'), cafeVisits: expenses.filter(isCafe).length, subscriptions, openWishes, entries, struggles: readPreferences(viewer.preferences)?.struggles ?? [], taken },
    (n) => money(n, viewer.currency, 0),
  );
}

// GET /api/challenges — everything the Challenges tab shows
router.get(
  '/',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const list = await mine(userId);
    await unlockBadges(userId);
    const { today } = await me(userId);
    const taken = list.filter((c) => c.participants.some((p) => p.userId === userId && p.status === 'active')).map((c) => c.key);
    const [views, streak, badges, ideas] = await Promise.all([present(list, userId), streakFor(userId, today), badgesFor(userId), suggestions(userId, taken)]);
    const running = views.filter((v) => v.status === 'active');
    res.json({
      active: running,
      invites: views.filter((v) => v.status === 'invited'),
      finished: views.filter((v) => v.status === 'won' || v.status === 'lost').slice(0, 12),
      streak,
      badges,
      catalog: CATALOG,
      suggestions: ideas,
    });
  }),
);

// GET /api/challenges/summary — the Home card: one invite or running challenge, or nothing
router.get(
  '/summary',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const list = (await mine(userId)).filter((c) => c.participants.some((p) => p.userId === userId && (p.status === 'active' || p.status === 'invited')));
    // An invite needs an answer first; after that, whatever ends soonest.
    const invited = (c: FullChallenge) => c.participants.some((p) => p.userId === userId && p.status === 'invited');
    list.sort((a, b) => Number(invited(b)) - Number(invited(a)) || a.endDate.getTime() - b.endDate.getTime());
    const [first] = await present(list.slice(0, 1), userId);
    res.json({ challenge: first ?? null, more: Math.max(0, list.length - 1) });
  }),
);

// GET /api/challenges/badges — the badge shelf
router.get(
  '/badges',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const [{ today }] = await Promise.all([me(userId), unlockBadges(userId)]);
    const [badges, streak] = await Promise.all([badgesFor(userId), streakFor(userId, today)]);
    res.json({ badges, streak });
  }),
);

// GET /api/challenges/friends — who can be invited
router.get(
  '/friends',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const info = await partyInfo(await friendIds(req.user!.userId));
    res.json({ friends: [...info.values()].map((f) => ({ id: f.party, name: f.name, isBot: f.isBot })).sort((a, b) => a.name.localeCompare(b.name)) });
  }),
);

const amount = z.number({ error: 'Enter a number' }).positive('It should be more than zero').max(MAX_AMOUNT, 'That amount is too large').transform((n) => Math.round(n * 100) / 100);

const createSchema = z.object({
  key: z.string().max(40),
  days: z.number().int().min(1, 'At least 1 day').max(60, 'Keep it to 60 days or less').optional(),
  cap: amount.optional(),
  target: amount.optional(),
  limit: z.number().int().min(0).max(100, 'Keep it to 100 or less').optional(),
  categoryId: z.string().max(40).optional(),
  friendIds: z.array(z.string().max(40)).max(7, 'Up to 7 friends per challenge').default([]),
});

// POST /api/challenges — start one, alone or with friends
router.post(
  '/',
  createLimit,
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(createSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const fail = (error: string, field?: string) => res.status(400).json({ error, field });
    const entry = catalogEntry(body.key);
    if (!entry) return fail('Pick a challenge from the list', 'key');
    const viewer = await me(userId);

    const config: ChallengeConfig = {};
    let title = entry.title;
    let days = entry.durations[0];
    if (body.days !== undefined) {
      if (entry.input !== 'custom' && !entry.durations.includes(body.days)) return fail('Pick one of the offered lengths', 'days');
      days = body.days;
    }
    if (entry.input === 'cap') config.cap = body.cap ?? entry.defaults!.cap;
    if (entry.input === 'target') config.target = body.target ?? entry.defaults!.target;
    if (entry.input === 'limit') config.limit = body.limit ?? entry.defaults!.limit;
    if (entry.input === 'custom') {
      const category = body.categoryId ? await prisma.category.findUnique({ where: { id: body.categoryId } }) : null;
      if (category?.type !== 'expense') return fail('Pick a spending category', 'categoryId');
      if (body.cap === undefined) return fail('Set a cap', 'cap');
      Object.assign(config, { cap: body.cap, categoryId: category.id, categoryName: category.name });
      title = `${category.name} cap`;
    }
    if (entry.durations.length > 1) title = `${entry.title} · ${days} days`;

    const running = await prisma.challengeParticipant.findMany({ where: { userId, status: 'active' }, select: { challenge: { select: { key: true, title: true } } } });
    if (running.length >= MAX_RUNNING) return fail(`You have ${MAX_RUNNING} on the go already. Finish one first.`);
    if (running.some((r) => r.challenge.key === entry.key && (entry.key !== 'custom' || r.challenge.title === title))) return fail('You’re already doing this one.');

    const invited = [...new Set(body.friendIds)].filter((id) => id !== userId);
    let bots = new Set<string>();
    if (invited.length) {
      const allowed = new Set(await friendIds(userId));
      if (invited.some((id) => !allowed.has(id))) return fail('You can only challenge your friends', 'friendIds');
      const friends = await prisma.user.findMany({ where: { id: { in: invited } }, select: { id: true, isBot: true, currency: true, displayName: true } });
      bots = new Set(friends.filter((f) => f.isBot).map((f) => f.id));
      const odd = friends.find((f) => !f.isBot && f.currency !== viewer.currency);
      if (odd && (config.cap !== undefined || config.target !== undefined)) return fail(`${odd.displayName || 'Your friend'} uses ${odd.currency}, so a money target wouldn’t mean the same thing. Pick another challenge together.`, 'friendIds');
    }

    if (entry.kind === 'subs') {
      // Each person's starting list is taken when they join.
      const subs = await prisma.recurringRule.findMany({ where: { userId, active: true, isSubscription: true }, select: { id: true } });
      if (!subs.length) return fail('You aren’t tracking any subscriptions yet. Add one under Activity → Repeating first.');
      config.snapshots = { [userId]: subs.map((s) => s.id) };
    }

    const start = entry.weekend ? nextSaturday(viewer.today) : viewer.today;
    const challenge = await prisma.challenge.create({
      data: {
        key: entry.key,
        creatorId: userId,
        title,
        config: config as unknown as Prisma.InputJsonValue,
        startDate: new Date(`${start}T12:00:00Z`),
        endDate: new Date(`${shiftDay(start, days - 1)}T12:00:00Z`),
        // Test friends say yes straight away.
        participants: { create: [{ userId }, ...invited.map((id) => ({ userId: id, status: bots.has(id) ? 'active' : 'invited' }))] },
      },
      include: { participants: true },
    });
    await Promise.all(
      invited.map((id) =>
        notify(id, 'challenge', { title: `${viewer.name} challenged you`, body: `${title}. Are you in?`, link: `/goals?tab=challenges&challenge=${challenge.id}`, dedupeKey: `ch:${challenge.id}:invite` }),
      ),
    );
    const [view] = await present([await evaluateChallenge(challenge)], userId);
    await unlockBadges(userId);
    res.status(201).json({ challenge: view });
  }),
);

const own = (userId: string, challengeId: string) =>
  prisma.challengeParticipant.findUnique({ where: { challengeId_userId: { challengeId, userId } }, include: { challenge: { include: { participants: true } } } });

// POST /api/challenges/:id/respond { accept }
router.post(
  '/:id/respond',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ accept: z.boolean() }), req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const row = await own(userId, String(req.params.id));
    if (!row) return res.status(404).json(NOT_FOUND);
    if (row.status !== 'invited') return res.status(409).json({ error: 'You’ve already answered this one' });
    const viewer = await me(userId);
    if (body.accept && viewer.today > dayKey(row.challenge.endDate)) return res.status(409).json({ error: 'This one has already finished' });
    if (body.accept && catalogEntry(row.challenge.key)?.kind === 'subs') {
      const subs = await prisma.recurringRule.findMany({ where: { userId, active: true, isSubscription: true }, select: { id: true } });
      const config = configOf(row.challenge);
      config.snapshots = { ...config.snapshots, [userId]: subs.map((s) => s.id) };
      await prisma.challenge.update({ where: { id: row.challengeId }, data: { config: config as unknown as Prisma.InputJsonValue } });
    }
    await prisma.challengeParticipant.updateMany({ where: { id: row.id, status: 'invited' }, data: { status: body.accept ? 'active' : 'declined' } });
    if (body.accept) {
      await notify(row.challenge.creatorId, 'challenge', { title: `${viewer.name} is in`, body: `${row.challenge.title} just got competitive.`, link: `/goals?tab=challenges&challenge=${row.challengeId}`, dedupeKey: `ch:${row.challengeId}:joined:${userId}` });
    }
    res.json({ ok: true });
  }),
);

// POST /api/challenges/:id/leave — stop a running one
router.post(
  '/:id/leave',
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const row = await own(userId, String(req.params.id));
    if (!row) return res.status(404).json(NOT_FOUND);
    if (row.status !== 'active') return res.status(409).json({ error: 'That one isn’t running' });
    if (row.challenge.participants.length === 1) await prisma.challenge.delete({ where: { id: row.challengeId } });
    else await prisma.challengeParticipant.update({ where: { id: row.id }, data: { status: 'left' } });
    res.json({ ok: true });
  }),
);

// POST /api/challenges/:id/react { participantId, emoji } — tap again to take it back
router.post(
  '/:id/react',
  reactLimit,
  authenticate,
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ participantId: z.string().max(40), emoji: z.enum(REACTIONS) }), req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const row = await own(userId, String(req.params.id));
    if (!row || row.status === 'declined' || row.status === 'left') return res.status(404).json(NOT_FOUND);
    const target = row.challenge.participants.find((p) => p.id === body.participantId && p.status !== 'declined' && p.status !== 'left');
    if (!target) return res.status(404).json(NOT_FOUND);
    if (target.userId === userId) return res.status(400).json({ error: 'Cheering yourself on is allowed, just not here' });
    const before = reactionsOf(target.reactions);
    const had = before.some((r) => r.from === userId && r.emoji === body.emoji);
    const after = had ? before.filter((r) => !(r.from === userId && r.emoji === body.emoji)) : [...before, { from: userId, emoji: body.emoji, at: new Date().toISOString() }];
    await prisma.challengeParticipant.update({ where: { id: target.id }, data: { reactions: after as unknown as Prisma.InputJsonValue } });
    if (!had) {
      const friend = await prisma.user.findUnique({ where: { id: target.userId }, select: { isBot: true } });
      if (friend?.isBot) {
        // A test friend cheers back.
        const back = reactionsOf(row.reactions);
        if (!back.some((r) => r.from === target.userId && r.emoji === body.emoji)) {
          await prisma.challengeParticipant.update({ where: { id: row.id }, data: { reactions: [...back, { from: target.userId, emoji: body.emoji, at: new Date().toISOString() }] as unknown as Prisma.InputJsonValue } });
        }
      } else {
        const viewer = await me(userId);
        await notify(target.userId, 'challenge', { title: `${viewer.name} sent you ${body.emoji}`, body: row.challenge.title, link: `/goals?tab=challenges&challenge=${row.challengeId}`, dedupeKey: `ch:${row.challengeId}:react:${userId}:${body.emoji}` });
      }
    }
    res.json({ ok: true });
  }),
);

export default router;

// Alex's habits for the demo: auto-save rules with four months of runs, three challenges, badges and a logging
// streak. All written in bulk, matching what the engines would have produced.
import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { bestStreak, dayKey, earnedBadges, nextSaturday, shiftDay } from '../challenges/evaluate';
import { addDays, todayUtcNoon, utcNoon } from '../lib/dates';
import { academicYears, type Tx, type WishStory } from './history';

/** Days in a row with something written down, ending today. */
const STREAK = 23;
const round2 = (n: number) => Math.round(n * 100) / 100;
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

export async function createAlexHabits(
  userId: string,
  cat: (name: string) => string,
  goals: { id: string; name: string }[],
  history: Tx[],
  wishes: WishStory[],
  mara: string,
  now = new Date(),
) {
  const today = todayUtcNoon(now);
  const { second } = academicYears(today);
  const id = () => crypto.randomUUID();
  const todayKey = dayKey(today);

  // A streak has no holes: the odd day with nothing gets the kind of thing a student forgets to mention.
  const logged = new Set(history.filter((t) => t.source !== 'recurring').map((t) => dayKey(t.date)));
  const fillers: Prisma.TransactionCreateManyInput[] = [];
  for (let back = 0; back < STREAK; back++) {
    const date = addDays(today, -back);
    if (logged.has(dayKey(date))) continue;
    logged.add(dayKey(date));
    fillers.push({ userId, type: 'expense', amount: 1.2, categoryId: cat('Groceries'), merchant: 'Corner Shop', note: 'Water & gum', date, paymentMethod: 'card', source: 'manual' });
  }
  // The day before the streak stays empty, so it reads as exactly that long.

  const laptop = goals.find((g) => g.name === 'Laptop');
  const erasmus = goals.find((g) => g.name === 'Erasmus trip');
  const rules: Prisma.AutoRuleCreateManyInput[] = [];
  const runs: Prisma.AutoRuleRunCreateManyInput[] = [];
  const deposits: Prisma.SavingsDepositCreateManyInput[] = [];
  const since = utcNoon(today.getUTCFullYear(), today.getUTCMonth() - 4, today.getUTCDate());
  const recent = history.filter((t) => t.date > since && t.date < today);

  const rule = (type: string, goalId: string, config: Record<string, unknown>) => {
    const ruleId = id();
    rules.push({ id: ruleId, userId, type, goalId, config: { ...config, since: todayKey } as Prisma.InputJsonObject, createdAt: since });
    return ruleId;
  };
  const ran = (ruleId: string, goalId: string, periodKey: string, amount: number, date: Date, note: string, goal: string) => {
    const depositId = id();
    deposits.push({ id: depositId, userId, goalId, amount, date, paymentMethod: 'card', note: `Auto-save: ${note} → ${goal}` });
    runs.push({ ruleId, userId, periodKey, amount, depositId, status: 'applied', note, createdAt: date });
  };

  if (laptop) {
    const payday = rule('payday_percent', laptop.id, { percent: 10, minIncome: 50 });
    const tax = rule('guilty_tax', laptop.id, { categoryIds: [cat('Food Delivery')], mode: 'fixed', value: 1 });
    recent.forEach((t, i) => {
      if (t.note === 'Barista shifts') ran(payday, laptop.id, `tx:seed-${i}`, round2(t.amount * 0.1), t.date, '10% of café pay', laptop.name);
      if (t.cat === 'Food Delivery') ran(tax, laptop.id, `tx:seed-${i}`, 1, t.date, 'Delivery tax', laptop.name);
    });
  }
  if (erasmus) {
    const roundup = rule('roundup', erasmus.id, { to: 1, every: 'week' });
    const weeks = new Map<string, number>();
    for (const t of recent) {
      if (t.type !== 'expense') continue;
      const monday = dayKey(addDays(t.date, -((t.date.getUTCDay() + 6) % 7)));
      weeks.set(monday, (weeks.get(monday) ?? 0) + (Math.ceil(t.amount) - t.amount));
    }
    for (const [monday, extra] of weeks) {
      const amount = round2(extra);
      const sunday = noon(shiftDay(monday, 6));
      if (amount > 0 && sunday < today) ran(roundup, erasmus.id, `w:${monday}`, amount, sunday, 'Round-ups', erasmus.name);
    }
  }

  const detox = id();
  const coffee = id();
  const weekend = id();
  // Saturday to Sunday; on a Sunday the weekend already under way.
  const saturday = today.getUTCDay() === 0 ? shiftDay(todayKey, -1) : nextSaturday(todayKey);
  const detoxEnd = utcNoon(second, 9, 18);
  const coffeeEnd = utcNoon(second, 10, 15);
  const challenges: Prisma.ChallengeCreateManyInput[] = [
    { id: detox, key: 'delivery_detox', creatorId: userId, title: 'Delivery detox · 14 days', config: { days: 14 }, startDate: addDays(detoxEnd, -13), endDate: detoxEnd, createdAt: addDays(detoxEnd, -13) },
    { id: coffee, key: 'coffee_cap', creatorId: userId, title: 'Coffee cap', config: { limit: 5 }, startDate: addDays(coffeeEnd, -6), endDate: coffeeEnd, createdAt: addDays(coffeeEnd, -6) },
    { id: weekend, key: 'no_spend_weekend', creatorId: userId, title: 'No-spend weekend', config: { botsHold: true }, startDate: noon(saturday), endDate: noon(shiftDay(saturday, 1)), createdAt: addDays(today, -1) },
  ];
  const participants: Prisma.ChallengeParticipantCreateManyInput[] = [
    { challengeId: detox, userId, status: 'won', progress: 100, finishedAt: detoxEnd },
    { challengeId: coffee, userId, status: 'lost', progress: 40, finishedAt: coffeeEnd },
    { challengeId: weekend, userId, status: 'active', progress: 0, reactions: [{ from: mara, emoji: '💪', at: now.toISOString() }] },
    { challengeId: weekend, userId: mara, status: 'active', progress: 0 },
  ];

  const badges = earnedBadges({
    splits: 1,
    settlements: 1,
    bestStreak: bestStreak(logged),
    wins: 1,
    friendWins: 0,
    autoSaved: deposits.reduce((s, d) => s + d.amount, 0),
    skipped: wishes.filter((w) => w.status === 'skipped' && w.decidedAt).map((w) => dayKey(w.decidedAt!)),
    goalsReached: 3,
  });

  await Promise.all([
    prisma.transaction.createMany({ data: fillers }),
    prisma.autoRule.createMany({ data: rules }),
    prisma.savingsDeposit.createMany({ data: deposits }),
    prisma.challenge.createMany({ data: challenges }),
    prisma.badge.createMany({ data: badges.map((key, i) => ({ userId, key, unlockedAt: addDays(today, -3 - i * 11) })) }),
  ]);
  await Promise.all([prisma.autoRuleRun.createMany({ data: runs }), prisma.challengeParticipant.createMany({ data: participants })]);
}

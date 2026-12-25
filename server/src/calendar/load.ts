// Loads everything the calendar shows between two days, for one person.
import { scheduledSetAsides } from '../autosave/schedule';
import { prisma } from '../db';
import { loadForecast } from '../engine/context';
import { partyInfo } from '../social/service';
import { addDays, todayUtcNoon } from '../lib/dates';
import { materializeDueThrottled, occurrencesUntil } from '../recurring/engine';
import { buildDays, keyOf, type CalendarDay } from './aggregate';

export interface CalendarRange {
  today: string;
  days: CalendarDay[];
}

export async function loadCalendar(userId: string, from: Date, to: Date, now = new Date()): Promise<CalendarRange> {
  await materializeDueThrottled(userId);
  const today = todayUtcNoon(now);
  const ahead = to >= today;
  const range = { gte: new Date(`${keyOf(from)}T00:00:00.000Z`), lt: new Date(`${keyOf(addDays(to, 1))}T00:00:00.000Z`) };

  const [user, transactions, rules, debts, joined, runs, setAsides, forecast] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { payday: true } }),
    prisma.transaction.findMany({
      where: { userId, date: range },
      select: { id: true, type: true, amount: true, currency: true, date: true, merchant: true, note: true, isPending: true, source: true, recurringRuleId: true, sharedRef: true, category: { select: { name: true } } },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    }),
    ahead ? prisma.recurringRule.findMany({ where: { userId, active: true } }) : [],
    prisma.debt.findMany({ where: { OR: [{ creditor: userId }, { debtor: userId }] } }),
    prisma.challengeParticipant.findMany({
      where: { userId, status: { in: ['active', 'won', 'lost'] }, challenge: { startDate: { lt: range.lt }, endDate: { gte: range.gte } } },
      select: { challenge: { select: { id: true, title: true, startDate: true, endDate: true } } },
    }),
    prisma.autoRuleRun.findMany({
      where: { userId, status: 'applied', createdAt: range },
      select: { id: true, amount: true, createdAt: true, rule: { select: { goalId: true } } },
    }),
    ahead ? scheduledSetAsides(userId, from, to, now) : [],
    // The forecast only looks forward.
    ahead ? loadForecast(userId, now) : null,
  ]);

  const goalIds = [...new Set(runs.map((r) => r.rule.goalId).filter((id): id is string => !!id))];
  const goals = goalIds.length ? await prisma.savingGoal.findMany({ where: { userId, id: { in: goalIds } }, select: { id: true, name: true } }) : [];
  const goalName = new Map(goals.map((g) => [g.id, g.name]));

  const other = (d: (typeof debts)[number]) => (d.creditor === userId ? d.debtor : d.creditor);
  const people = await partyInfo(debts.map(other));

  const days = buildDays({
    from,
    to,
    today,
    payday: user.payday,
    transactions: transactions.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      currency: t.currency,
      date: t.date,
      title: t.merchant?.trim() || t.note?.trim() || t.category.name,
      isPending: t.isPending,
      recurring: !!t.recurringRuleId || t.source === 'recurring',
      shared: !!t.sharedRef,
    })),
    expected: rules.flatMap((r) =>
      occurrencesUntil(r, to)
        .filter((date) => date > today && date >= from)
        .map((date) => ({ ruleId: r.id, type: r.type, title: r.name, amount: r.amount, date })),
    ),
    debts: debts.map((d) => ({ ...d, owedToMe: d.creditor === userId, name: people.get(other(d))?.name ?? 'Someone' })),
    challenges: joined.map((p) => p.challenge),
    saves: [
      ...runs.map((r) => {
        const goal = r.rule.goalId ? goalName.get(r.rule.goalId) : undefined;
        return { id: r.id, amount: r.amount, date: r.createdAt, done: true, title: goal ? `Auto-save → ${goal}` : 'Auto-save' };
      }),
      ...setAsides.map((s, i) => ({ id: `next-${i}`, amount: s.amount, date: s.date, done: false, title: s.name })),
    ],
    balances: new Map(forecast?.enoughData ? forecast.points.map((p) => [p.date, p.balance]) : []),
    buffer: forecast?.buffer ?? 0,
  });

  return { today: keyOf(today), days };
}

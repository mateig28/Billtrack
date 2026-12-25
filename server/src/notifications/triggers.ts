/** Time-based notifications: bills, debts, budgets, wishlist, weekly recap, monthly report. Idempotent. */
import { prisma } from '../db';
import { monthRange } from '../lib/dates';
import { money } from '../lib/money';
import { isGuest } from '../social/constants';
import { partyInfo } from '../social/service';
import { notify, type NotificationPayload, type NotificationType } from './notify';
import { localTime, type LocalTime } from './prefs';
import { flushHeldPushes } from './push';
import { billDueTomorrow, billKey, budgetKey, budgetLevel, dayPlus, debtReminder, isRecapTime, recapKey, reportKey, reportMonth, wishlistJustReady, wishlistKey } from './select';

interface Due extends NotificationPayload {
  userId: string;
  type: NotificationType;
  dedupeKey: string;
}

/** Real accounts only: test friends can't read, and the demo inbox comes ready-made. */
const REAL = { isBot: false, isDemo: false };

interface Person {
  currency: string;
  local: LocalTime;
}

async function people(ids: string[], now: Date): Promise<Map<string, Person>> {
  if (!ids.length) return new Map();
  const users = await prisma.user.findMany({ where: { ...REAL, id: { in: [...new Set(ids)] } }, select: { id: true, currency: true, timezone: true } });
  return new Map(users.map((u) => [u.id, { currency: u.currency, local: localTime(now, u.timezone) }]));
}

const HOUR = 3_600_000;
/** The dates it can be somewhere on Earth right now, oldest first. */
const datesAnywhere = (now: Date) => [...new Set([-12, 0, 14].map((h) => new Date(now.getTime() + h * HOUR).toISOString().slice(0, 10)))];

async function bills(now: Date, userId?: string): Promise<Due[]> {
  const dates = datesAnywhere(now);
  const rules = await prisma.recurringRule.findMany({
    where: {
      userId,
      user: REAL,
      active: true,
      type: 'expense',
      nextDate: { gte: new Date(`${dates[0]}T00:00:00Z`), lte: new Date(`${dayPlus(dates[dates.length - 1], 1)}T23:59:59Z`) },
    },
  });
  const who = await people(rules.map((r) => r.userId), now);
  return rules.flatMap((r) => {
    const p = who.get(r.userId);
    if (!p || !billDueTomorrow(r, p.local.date)) return [];
    return [{ userId: r.userId, type: 'bill_due' as const, title: `${r.name} is due tomorrow`, body: `${money(r.amount, p.currency)} goes out. No surprises.`, link: '/activity?tab=recurring', dedupeKey: billKey(r.id, r.nextDate) }];
  });
}

async function debts(now: Date, userId?: string): Promise<Due[]> {
  // Anything dated up to the next couple of days, plus debts paid back in parts (their dates live in JSON).
  const horizon = new Date(now.getTime() + 3 * 24 * HOUR);
  const rows = await prisma.debt.findMany({
    where: {
      reminder: { not: 'none' },
      disputeNote: null,
      AND: [{ OR: [{ dueDate: { lte: horizon } }, { installments: { array_contains: [] } }] }, userId ? { OR: [{ creditor: userId }, { debtor: userId }] } : {}],
    },
  });
  const open = rows.filter((d) => d.amount - d.paid - d.forgiven > 0.004);
  if (!open.length) return [];
  const sides = open.flatMap((d) => [d.creditor, d.debtor]);
  const [who, names] = await Promise.all([people(sides.filter((p) => !isGuest(p) && (!userId || p === userId)), now), partyInfo(sides)]);
  const out: Due[] = [];
  for (const debt of open) {
    for (const [me, other, owes] of [[debt.debtor, debt.creditor, true], [debt.creditor, debt.debtor, false]] as const) {
      const p = who.get(me);
      const r = p && debtReminder(debt, p.local.date);
      if (!r) continue;
      const name = names.get(other)?.name ?? 'Someone';
      const sum = money(r.amount, debt.currency);
      const days = `${r.daysLate} ${r.daysLate === 1 ? 'day' : 'days'}`;
      const title = owes
        ? { tomorrow: `Due tomorrow: ${sum} to ${name}`, today: `Due today: ${sum} to ${name}`, overdue: `${sum} to ${name} is ${days} overdue` }[r.stage]
        : { tomorrow: `${name} owes you ${sum} tomorrow`, today: `${name}’s ${sum} is due today`, overdue: `${name}’s ${sum} is ${days} overdue` }[r.stage];
      const nudge = owes ? 'Settle it and enjoy the clean slate.' : r.stage === 'overdue' ? 'A friendly nudge?' : 'We’ll keep count.';
      out.push({ userId: me, type: r.stage === 'overdue' ? 'debt_overdue' : 'debt_due', title, body: `For ${debt.reason}. ${nudge}`, link: '/friends?tab=debts', dedupeKey: r.key });
    }
  }
  return out;
}

async function budgets(now: Date, userId?: string): Promise<Due[]> {
  const months = [...new Set(datesAnywhere(now).map((d) => d.slice(0, 7)))];
  const rows = await prisma.monthlyBudget.findMany({
    where: { userId, user: REAL, OR: months.map((m) => ({ year: Number(m.slice(0, 4)), month: Number(m.slice(5)) })) },
    include: { category: { select: { name: true } } },
  });
  if (!rows.length) return [];
  const who = await people(rows.map((b) => b.userId), now);
  const out: Due[] = [];
  for (const m of months) {
    const year = Number(m.slice(0, 4));
    const month = Number(m.slice(5));
    const mine = rows.filter((b) => b.year === year && b.month === month && who.get(b.userId)?.local.date.startsWith(m));
    if (!mine.length) continue;
    const spent = await prisma.transaction.groupBy({
      by: ['userId', 'categoryId'],
      where: { userId: { in: [...new Set(mine.map((b) => b.userId))] }, categoryId: { in: [...new Set(mine.map((b) => b.categoryId))] }, type: 'expense', isPending: false, date: monthRange(year, month) },
      _sum: { amount: true },
    });
    const spentBy = new Map(spent.map((s) => [`${s.userId}:${s.categoryId}`, s._sum.amount ?? 0]));
    for (const b of mine) {
      const used = spentBy.get(`${b.userId}:${b.categoryId}`) ?? 0;
      const level = budgetLevel(used, b.amount);
      if (!level) continue;
      const { currency } = who.get(b.userId)!;
      out.push({
        userId: b.userId,
        type: 'budget',
        title: level === 100 ? `${b.category.name} budget is used up` : `${b.category.name} budget is at ${Math.floor((used / b.amount) * 100)}%`,
        body: `${money(used, currency)} of ${money(b.amount, currency)} this month.${level === 100 ? ' Next month is a fresh start.' : ' Easy does it.'}`,
        link: '/budgets',
        dedupeKey: budgetKey(b.id, level),
      });
    }
  }
  return out;
}

async function wishlist(now: Date, userId?: string): Promise<Due[]> {
  const items = await prisma.wishlistItem.findMany({
    where: { userId, user: REAL, status: { in: ['cooling', 'ready'] }, cooldownEndsAt: { lte: now, gt: new Date(now.getTime() - 7 * 24 * HOUR) } },
    include: { user: { select: { currency: true } } },
  });
  return items
    .filter((i) => wishlistJustReady(i, now))
    .map((i) => ({ userId: i.userId, type: 'wishlist' as const, title: `${i.name} is ready to decide`, body: `It cooled off. Still worth ${money(i.price, i.user.currency)}?`, link: '/future?tab=wishlist', dedupeKey: wishlistKey(i.id) }));
}

async function weeklyRecap(now: Date, userId?: string): Promise<Due[]> {
  // Sunday evening anywhere falls on a UTC Sunday or Monday.
  if (now.getUTCDay() > 1) return [];
  const rows = await prisma.transaction.findMany({
    where: { userId, user: REAL, type: 'expense', isPending: false, date: { gte: new Date(now.getTime() - 9 * 24 * HOUR), lte: new Date(now.getTime() + 2 * 24 * HOUR) } },
    select: { userId: true, amount: true, date: true, category: { select: { name: true } } },
  });
  const who = await people(rows.map((r) => r.userId), now);
  const out: Due[] = [];
  for (const [id, p] of who) {
    if (!isRecapTime(p.local)) continue;
    const from = dayPlus(p.local.date, -6);
    const week = rows.filter((r) => {
      const d = r.date.toISOString().slice(0, 10);
      return r.userId === id && d >= from && d <= p.local.date;
    });
    if (!week.length) continue;
    const byCategory = new Map<string, number>();
    for (const r of week) byCategory.set(r.category.name, (byCategory.get(r.category.name) ?? 0) + r.amount);
    const [top] = [...byCategory].sort((a, b) => b[1] - a[1]);
    const total = week.reduce((s, r) => s + r.amount, 0);
    out.push({ userId: id, type: 'weekly_recap', title: 'Your week in money', body: `${money(total, p.currency)} spent across ${week.length} ${week.length === 1 ? 'purchase' : 'purchases'}. Top: ${top[0]}.`, link: '/reports', dedupeKey: recapKey(p.local.date) });
  }
  return out;
}

async function monthlyReport(now: Date, userId?: string): Promise<Due[]> {
  const start = datesAnywhere(now).find((d) => d.endsWith('-01'));
  if (!start) return [];
  const last = dayPlus(start, -1);
  const active = await prisma.transaction.findMany({
    where: { userId, user: REAL, isPending: false, date: monthRange(Number(last.slice(0, 4)), Number(last.slice(5, 7))) },
    select: { userId: true },
    distinct: ['userId'],
  });
  const who = await people(active.map((a) => a.userId), now);
  const name = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(`${last}T12:00:00Z`));
  return [...who].flatMap(([id, p]) => {
    const month = reportMonth(p.local);
    if (month !== last.slice(0, 7)) return [];
    return [{ userId: id, type: 'monthly_report' as const, title: `Your ${name} report is ready`, body: 'Where it went, what you kept, and one idea for next month.', link: `/reports?month=${month}`, dedupeKey: reportKey(month) }];
  });
}

/** Everything that is due now, minus what has already been said. */
async function send(due: Due[]): Promise<void> {
  if (!due.length) return;
  const sent = await prisma.notification.findMany({
    where: { userId: { in: [...new Set(due.map((d) => d.userId))] }, dedupeKey: { in: [...new Set(due.map((d) => d.dedupeKey))] } },
    select: { userId: true, dedupeKey: true },
  });
  const seen = new Set(sent.map((s) => `${s.userId}|${s.dedupeKey}`));
  for (const { userId, type, ...payload } of due) {
    if (!seen.has(`${userId}|${payload.dedupeKey}`)) await notify(userId, type, payload);
  }
}

/** For everyone (the hourly job), or for one person who has the app open. */
export async function runReminders(now = new Date(), userId?: string): Promise<void> {
  await flushHeldPushes(userId, now);
  const kinds = Object.entries({ bills, debts, budgets, wishlist, weeklyRecap, monthlyReport });
  // Looking is independent, so it happens at once. Sending stays in order: the push cap counts what went before.
  const found = await Promise.allSettled(kinds.map(([, find]) => find(now, userId)));
  const failed: string[] = [];
  for (const [i, [name]] of kinds.entries()) {
    try {
      const result = found[i];
      if (result.status === 'rejected') throw result.reason;
      await send(result.value);
    } catch (err) {
      console.error(`Reminder ${name} failed:`, err);
      failed.push(name);
    }
  }
  if (failed.length) throw new Error(`Reminders failed: ${failed.join(', ')}`);
}

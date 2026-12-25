import type { RecurringRule } from '@prisma/client';
import { prisma } from '../db';
import { addDays, todayUtcNoon, utcNoon } from '../lib/dates';

export type Frequency = 'weekly' | 'monthly' | 'yearly';

/** The occurrence after `date` for a rule. Monthly/yearly keep the anchor day (31 → last day of shorter months). */
export function nextOccurrence(date: Date, frequency: string, interval = 1, anchorDay = date.getUTCDate()): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  if (frequency === 'weekly') return addDays(date, 7 * interval);
  if (frequency === 'yearly') return utcNoon(y + interval, m, anchorDay);
  return utcNoon(y, m + interval, anchorDay);
}

type Schedule = Pick<RecurringRule, 'nextDate' | 'frequency' | 'interval' | 'endDate'> & { anchorDay?: number | null };

/** The day of the month a rule belongs on. Kept apart from nextDate, which moves to the 28th in February. */
export const anchorOf = (rule: Pick<Schedule, 'nextDate' | 'anchorDay'>): number => rule.anchorDay ?? rule.nextDate.getUTCDate();

/** All occurrences of a rule from its nextDate up to and including `until` (capped). */
export function occurrencesUntil(rule: Schedule, until: Date, cap = 400): Date[] {
  const out: Date[] = [];
  const anchor = anchorOf(rule);
  let d = rule.nextDate;
  while (d <= until && out.length < cap) {
    if (rule.endDate && d > rule.endDate) break;
    out.push(d);
    d = nextOccurrence(d, rule.frequency, rule.interval, anchor);
  }
  return out;
}

/** Monthly equivalent of a rule's amount (for "per month" totals). */
export function monthlyAmount(rule: Pick<RecurringRule, 'amount' | 'frequency' | 'interval'>): number {
  const per = rule.frequency === 'weekly' ? 52 / 12 : rule.frequency === 'yearly' ? 1 / 12 : 1;
  return Math.round(((rule.amount * per) / Math.max(1, rule.interval)) * 100) / 100;
}

/**
 * Create transactions for every occurrence of the user's active rules up to today, then move nextDate forward.
 * Idempotent: the unique (recurringRuleId, occurrenceDate) index makes repeated runs a no-op.
 */
export async function materializeDue(userId: string, now = new Date()): Promise<number> {
  const today = todayUtcNoon(now);
  const rules = await prisma.recurringRule.findMany({ where: { userId, active: true, nextDate: { lte: today } }, include: { user: { select: { currency: true } } } });
  let created = 0;
  for (const rule of rules) {
    const dates = occurrencesUntil(rule, today);
    if (dates.length) {
      const res = await prisma.transaction.createMany({
        data: dates.map((d) => ({
          userId,
          type: rule.type,
          amount: rule.amount,
          currency: rule.user.currency,
          categoryId: rule.categoryId,
          subcategoryId: rule.subcategoryId,
          merchant: rule.merchant,
          note: rule.name,
          date: d,
          paymentMethod: 'card',
          source: 'recurring',
          recurringRuleId: rule.id,
          occurrenceDate: d,
        })),
        skipDuplicates: true,
      });
      created += res.count;
    }
    const last = dates[dates.length - 1] ?? rule.nextDate;
    const next = nextOccurrence(last, rule.frequency, rule.interval, anchorOf(rule));
    const ended = rule.endDate && next > rule.endDate;
    await prisma.recurringRule.update({ where: { id: rule.id }, data: { nextDate: next, ...(ended && { active: false }) } });
  }
  return created;
}

// Cheap lazy trigger: at most once per user per 5 minutes per server instance. Requests that arrive while it
// runs wait for the same run, so none of them answers with yesterday's numbers.
const WINDOW_MS = 5 * 60_000;
const recent = new Map<string, { at: number; run: Promise<void> }>();
export function materializeDueThrottled(userId: string): Promise<void> {
  const last = recent.get(userId);
  if (last && Date.now() - last.at < WINDOW_MS) return last.run;
  if (recent.size > 5000) for (const [id, r] of recent) if (Date.now() - r.at >= WINDOW_MS) recent.delete(id);
  const run = materializeDue(userId).then(
    () => undefined,
    (err) => {
      recent.delete(userId);
      console.error('Recurring materialization failed:', err);
    },
  );
  recent.set(userId, { at: Date.now(), run });
  return run;
}

/** Cron: every user with something due. One user's failure doesn't stop the rest. */
export async function materializeAllDue(): Promise<{ users: number; created: number; failed: number }> {
  const due = await prisma.recurringRule.findMany({
    where: { active: true, nextDate: { lte: todayUtcNoon() } },
    select: { userId: true },
    distinct: ['userId'],
  });
  let created = 0;
  let failed = 0;
  for (const { userId } of due) {
    try {
      created += await materializeDue(userId);
    } catch (err) {
      failed += 1;
      console.error('Recurring materialization failed:', err);
    }
  }
  return { users: due.length, created, failed };
}

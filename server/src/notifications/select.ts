// Who should be told what, and under which key so they're told once. Pure functions: no database.
import { nextDue, type DebtLike } from '../engine/shared';
import type { LocalTime } from './prefs';

export const dayPlus = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
const day = (d: Date) => d.toISOString().slice(0, 10);

export function billDueTomorrow(rule: { nextDate: Date; endDate?: Date | null }, today: string): boolean {
  return day(rule.nextDate) === dayPlus(today, 1) && (!rule.endDate || rule.nextDate <= rule.endDate);
}

export interface DebtReminder {
  stage: 'tomorrow' | 'today' | 'overdue';
  date: string;
  amount: number;
  daysLate: number;
  key: string;
}

/**
 * What to say about a debt today. `reminder` is what was picked when it was written down:
 * before = the day before, the day itself and weekly once late; on = from the day itself; overdue = only once late.
 */
export function debtReminder(debt: DebtLike & { id: string; reminder: string }, today: string): DebtReminder | null {
  if (debt.reminder === 'none' || debt.disputeNote) return null;
  const due = nextDue(debt);
  if (!due) return null;
  const daysLate = daysBetween(due.date, today);
  const base = { date: due.date, amount: due.amount, daysLate };
  const key = `due:${debt.id}:${due.date}`;
  if (daysLate === -1) return debt.reminder === 'before' ? { ...base, stage: 'tomorrow', key: `${key}:before` } : null;
  if (daysLate === 0) return debt.reminder === 'overdue' ? null : { ...base, stage: 'today', key: `${key}:on` };
  // Once a week while it stays late.
  if (daysLate > 0) return { ...base, stage: 'overdue', key: `${key}:late${Math.floor((daysLate - 1) / 7)}` };
  return null;
}

/** The highest budget line crossed, to the cent. */
export function budgetLevel(spent: number, budget: number): 80 | 100 | null {
  const s = Math.round(spent * 100);
  const b = Math.round(budget * 100);
  if (b <= 0) return null;
  return s >= b ? 100 : s * 100 >= b * 80 ? 80 : null;
}

/** Cooled down within the last week: older ones are no longer news. */
export function wishlistJustReady(item: { status: string; cooldownEndsAt: Date }, now: Date): boolean {
  if (item.status !== 'cooling' && item.status !== 'ready') return false;
  const age = now.getTime() - item.cooldownEndsAt.getTime();
  return age >= 0 && age < 7 * 86_400_000;
}

/** Sunday from 18:00 where the person is. */
export const isRecapTime = (local: LocalTime) => local.weekday === 0 && local.minutes >= 18 * 60;

/** On the 1st: the month that just ended, as YYYY-MM. Null on other days. */
export function reportMonth(local: LocalTime): string | null {
  return local.date.endsWith('-01') ? dayPlus(local.date, -1).slice(0, 7) : null;
}

export const billKey = (ruleId: string, date: Date) => `bill:${ruleId}:${day(date)}`;
export const budgetKey = (budgetId: string, level: number) => `budget:${budgetId}:${level}`;
export const wishlistKey = (itemId: string) => `wish-ready:${itemId}`;
export const recapKey = (date: string) => `recap:${date}`;
export const reportKey = (month: string) => `report:${month}`;

import { formatDate } from '@/lib/format';

export type Frequency = 'weekly' | 'monthly' | 'yearly';

/** A repeating payment as GET /api/recurring returns it. */
export interface RecurringRule {
  id: string;
  type: 'income' | 'expense';
  name: string;
  merchant: string | null;
  amount: number;
  categoryId: string;
  subcategoryId: string | null;
  frequency: Frequency;
  interval: number;
  /** ISO, stored at 12:00 UTC. */
  nextDate: string;
  endDate: string | null;
  active: boolean;
  isSubscription: boolean;
  origin: string;
  monthlyAmount: number;
  category: { id: string; name: string; icon: string | null; color: string | null; type?: string };
}

export interface RecurringList {
  rules: RecurringRule[];
  monthlyIn: number;
  monthlyOut: number;
}

export interface UpcomingItem {
  ruleId: string;
  date: string;
  name: string;
  merchant: string | null;
  type: 'income' | 'expense';
  amount: number;
  isSubscription: boolean;
  category: { id: string; name: string; icon: string | null; color: string | null };
}

export interface UpcomingList {
  days: number;
  items: UpcomingItem[];
  totalIn: number;
  totalOut: number;
}

/** Rule dates live at 12:00 UTC, so read them in UTC to get the intended calendar day. */
export function ruleDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  return formatDate(iso, { ...opts, timeZone: 'UTC' });
}

/** YYYY-MM-DD of a rule date (UTC). */
export function ruleDateInput(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : '';
}

export function ordinal(n: number): string {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  const suffix = { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

const UNIT: Record<Frequency, string> = { weekly: 'week', monthly: 'month', yearly: 'year' };

/** "Every month on the 12th", "Every 2 weeks on Monday", "Every year on 3 Mar". */
export function frequencyLabel(rule: Pick<RecurringRule, 'frequency' | 'interval' | 'nextDate'>): string {
  const n = Math.max(1, rule.interval || 1);
  const every = n === 1 ? `Every ${UNIT[rule.frequency]}` : `Every ${n} ${UNIT[rule.frequency]}s`;
  const d = new Date(rule.nextDate);
  if (Number.isNaN(d.getTime())) return every;
  if (rule.frequency === 'weekly') return `${every} on ${ruleDate(rule.nextDate, { weekday: 'long' })}`;
  if (rule.frequency === 'yearly') return `${every} on ${ruleDate(rule.nextDate, { day: 'numeric', month: 'short' })}`;
  return `${every} on the ${ordinal(d.getUTCDate())}`;
}

/** Short version for small spaces: "Monthly", "Every 2 weeks". */
export function frequencyShort(rule: Pick<RecurringRule, 'frequency' | 'interval'>): string {
  const n = Math.max(1, rule.interval || 1);
  if (n === 1) return rule.frequency === 'weekly' ? 'Weekly' : rule.frequency === 'yearly' ? 'Yearly' : 'Monthly';
  return `Every ${n} ${UNIT[rule.frequency]}s`;
}

/** Whole days from today (local) to a rule date (UTC calendar day). */
export function daysUntil(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

/** "Today", "Tomorrow", "In 5 days" or "12 Mar". */
export function relativeDay(iso: string, lower = false): string {
  const diff = daysUntil(iso);
  const word = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff > 1 && diff <= 6 ? `In ${diff} days` : null;
  if (!word) return ruleDate(iso);
  return lower ? word.toLowerCase() : word;
}

export type RuleGroup = 'income' | 'bills' | 'other';

export const GROUP_LABELS: Record<RuleGroup, string> = {
  income: 'Income',
  bills: 'Bills & subscriptions',
  other: 'Other',
};

export function ruleGroup(rule: Pick<RecurringRule, 'type' | 'isSubscription' | 'category'>): RuleGroup {
  if (rule.type === 'income') return 'income';
  if (rule.isSubscription || rule.category.name === 'Subscriptions') return 'bills';
  return 'other';
}

/** How much a rule costs per year (for subscriptions). */
export function yearlyAmount(rule: Pick<RecurringRule, 'monthlyAmount'>): number {
  return Math.round(rule.monthlyAmount * 12 * 100) / 100;
}

export const RECURRING_CHANGED_EVENT = 'vireo:recurring-changed';

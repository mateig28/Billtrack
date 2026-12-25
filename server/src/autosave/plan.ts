// What each auto-save rule would set aside. Pure functions: no database, no clock.
import { amountField } from '../lib/fields';
import { addDays, atNoon, todayUtcNoon, utcNoon } from '../lib/dates';
import { z } from '../lib/http';

export const RULE_TYPES = ['payday_percent', 'payday_fixed', 'roundup', 'guilty_tax', 'sweep'] as const;
export type RuleType = (typeof RULE_TYPES)[number];

/** `since` (YYYY-MM-DD) is set by the server: the rule ignores anything before it. */
const since = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
const minIncome = amountField('The smallest income to count should be more than zero').optional();
const percent = z.number({ error: 'Pick a percentage' }).min(1, 'Use at least 1%').max(100, '100% is the limit');

export const CONFIG_SCHEMAS = {
  payday_percent: z.object({ percent: percent.max(90, 'Keep it at 90% or less, you still have to eat'), minIncome, since }),
  payday_fixed: z.object({ amount: amountField('Set an amount above zero'), minIncome, since }),
  roundup: z.object({ to: z.union([z.literal(1), z.literal(2), z.literal(5)], { error: 'Round up to 1, 2 or 5' }), every: z.enum(['day', 'week']), since }),
  guilty_tax: z
    .object({
      categoryIds: z.array(z.string().min(1).max(40)).min(1, 'Pick at least one category').max(30),
      mode: z.enum(['fixed', 'percent']),
      value: amountField('Set a value above zero'),
      since,
    })
    .refine((c) => c.mode !== 'percent' || c.value <= 100, { message: '100% is the limit', path: ['value'] }),
  sweep: z.object({ keep: z.number({ error: 'Enter how much to keep' }).min(0).max(1_000_000_000), since }),
} as const;

export interface RuleConfig {
  percent?: number;
  amount?: number;
  minIncome?: number;
  to?: 1 | 2 | 5;
  every?: 'day' | 'week';
  categoryIds?: string[];
  mode?: 'fixed' | 'percent';
  value?: number;
  keep?: number;
  since?: string;
}

export interface PlanRule {
  type: RuleType;
  config: RuleConfig;
  createdAt: Date;
}

export interface PlanTx {
  id: string;
  type: string;
  amount: number;
  date: Date;
  categoryId: string;
  recurring: boolean;
  /** Money back, not money earned. */
  refund?: boolean;
}

export interface Candidate {
  periodKey: string;
  amount: number;
  /** The day the thing that triggered it happened. */
  date: Date;
  /** Triggered by money coming in. */
  payday: boolean;
  reason: string;
}

const DAY = 86_400_000;
export const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const monthKey = (d: Date) => d.toISOString().slice(0, 7);
/** Monday of that week, at noon. */
export const weekStart = (d: Date) => addDays(atNoon(d), -((d.getUTCDay() + 6) % 7));
export const endOfMonth = (y: number, m: number) => utcNoon(y, m, 31);

/** How far back a run looks, so one that was missed still happens without digging through history. */
export const LOOKBACK_DAYS = 45;

/** The first day whose activity counts: the day the rule was made (or resumed), never older than the lookback. */
export function effectiveStart(rule: PlanRule, now: Date): Date {
  const own = rule.config.since ? atNoon(new Date(`${rule.config.since}T12:00:00Z`)) : atNoon(rule.createdAt);
  const floor = addDays(todayUtcNoon(now), -LOOKBACK_DAYS);
  return own > floor ? own : floor;
}

export function roundUpDifference(amount: number, to: number): number {
  const cents = Math.round(amount * 100);
  const step = to * 100;
  return ((step - (cents % step)) % step) / 100;
}

export const isQualifyingIncome = (t: PlanTx, min = 100) => t.type === 'income' && !t.refund && (t.recurring || t.amount >= min);

const floorCents = (n: number) => Math.floor(n * 100 + 1e-6) / 100;

/** What one income or expense is worth to a payday or guilty-pleasure rule (0 = not its business). */
function amountFor(type: RuleType, c: RuleConfig, t: PlanTx): number {
  if (type === 'payday_percent') return isQualifyingIncome(t, c.minIncome) ? floorCents((t.amount * c.percent!) / 100) : 0;
  if (type === 'payday_fixed') return isQualifyingIncome(t, c.minIncome) ? c.amount! : 0;
  if (type === 'roundup') return t.type === 'expense' ? roundUpDifference(t.amount, c.to!) : 0;
  if (type === 'guilty_tax') {
    if (t.type !== 'expense' || !c.categoryIds!.includes(t.categoryId)) return 0;
    return c.mode === 'fixed' ? c.value! : floorCents((t.amount * c.value!) / 100);
  }
  return 0;
}

const REASONS: Record<Exclude<RuleType, 'sweep'>, string> = {
  payday_percent: 'Money came in',
  payday_fixed: 'Payday',
  roundup: 'Round-ups',
  guilty_tax: 'Guilty-pleasure tax',
};

/** Groups the amounts the way they are set aside: per payday, per purchase, or per day or week of round-ups. */
function group(rule: PlanRule, txs: PlanTx[]): Candidate[] {
  const out = new Map<string, Candidate>();
  for (const t of txs) {
    const amount = amountFor(rule.type, rule.config, t);
    if (amount <= 0) continue;
    const date = atNoon(t.date);
    const periodKey =
      rule.type === 'roundup'
        ? rule.config.every === 'week' ? `w:${dayKey(weekStart(date))}` : `d:${dayKey(date)}`
        : rule.type === 'payday_fixed' ? `day:${dayKey(date)}` : `tx:${t.id}`;
    const found = out.get(periodKey);
    if (found) {
      // A fixed amount is once per payday, however many incomes land that day.
      if (rule.type === 'roundup') found.amount = Math.round((found.amount + amount) * 100) / 100;
      continue;
    }
    out.set(periodKey, { periodKey, amount, date, payday: rule.type.startsWith('payday'), reason: REASONS[rule.type as keyof typeof REASONS] });
  }
  return [...out.values()].sort((a, b) => a.date.getTime() - b.date.getTime() || a.periodKey.localeCompare(b.periodKey));
}

/**
 * Everything the rule should have set aside by now (already-run periods included; the caller drops those).
 * Sweep candidates carry no amount: what is left over is only known when it runs.
 */
export function planRuns(rule: PlanRule, txs: PlanTx[], now: Date): Candidate[] {
  const today = todayUtcNoon(now);
  const start = effectiveStart(rule, now);
  if (rule.type === 'sweep') {
    const y = today.getUTCFullYear();
    const m = today.getUTCMonth();
    // The last day of this month, or (if that run was missed) the first days of the next one.
    const last = today.getTime() === endOfMonth(y, m).getTime() ? today : today.getUTCDate() <= 3 ? endOfMonth(y, m - 1) : null;
    if (!last || last < start) return [];
    return [{ periodKey: `m:${monthKey(last)}`, amount: 0, date: last, payday: false, reason: 'Month-end sweep' }];
  }
  const inRange = txs.filter((t) => t.date.getTime() >= start.getTime() - DAY / 2 && atNoon(t.date) <= today);
  const found = group(rule, inRange);
  if (rule.type !== 'roundup') return found;
  // Round-ups wait until their day or week is over, so the sum doesn't change afterwards.
  const span = rule.config.every === 'week' ? 7 : 1;
  return found.filter((c) => addDays(new Date(`${c.periodKey.slice(2)}T12:00:00Z`), span) <= today);
}

export interface Decision {
  status: 'applied' | 'skipped';
  amount: number;
  note: string | null;
}

/** The monthly cap, then the safety buffer. `headroom` is what can leave "available" without touching the buffer. */
export function decide(amount: number, capLeft: number | null, headroom: number): Decision {
  const capped = capLeft === null ? amount : floorCents(Math.min(amount, Math.max(0, capLeft)));
  if (capped <= 0) return { status: 'skipped', amount, note: 'Monthly cap reached' };
  if (capped > headroom + 0.001) return { status: 'skipped', amount: capped, note: 'Skipped to keep your safety buffer' };
  return { status: 'applied', amount: capped, note: capped < amount ? 'Trimmed to your monthly cap' : null };
}

/** What a month-end sweep can move: the money left after upcoming bills and whichever cushion is bigger. */
export function sweepAmount(available: number, safeToSpend: number, buffer: number, keep: number): number {
  const extra = Math.max(0, keep - buffer);
  return floorCents(Math.max(0, Math.min(safeToSpend - extra, available - Math.max(buffer, keep))));
}

/** The calendar month before `now`, for the "last month this would have saved" preview. */
export function lastMonth(now: Date): { from: Date; to: Date } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return { from: utcNoon(y, m - 1, 1), to: endOfMonth(y, m - 1) };
}

/** Replays one month of activity through a transaction-driven rule. */
export function preview(type: Exclude<RuleType, 'sweep'>, config: RuleConfig, capMonthly: number | null, txs: PlanTx[]): { amount: number; count: number } {
  const found = group({ type, config, createdAt: new Date(0) }, txs);
  const total = Math.round(found.reduce((sum, c) => sum + c.amount, 0) * 100) / 100;
  return { amount: capMonthly === null ? total : Math.min(total, capMonthly), count: found.length };
}

export interface ScheduleRule {
  type: RuleType;
  config: RuleConfig;
  capMonthly: number | null;
  name: string;
  /** Already set aside by this rule in the current month. */
  usedThisMonth: number;
}

export interface SetAside {
  date: Date;
  amount: number;
  name: string;
}

/** Future payday set-asides from the dates money is expected to arrive. `incomes` must be future ones only. */
export function planSetAsides(rules: ScheduleRule[], incomes: { date: Date; amount: number; id: string }[], now: Date): SetAside[] {
  const out: SetAside[] = [];
  for (const rule of rules) {
    if (rule.type !== 'payday_percent' && rule.type !== 'payday_fixed') continue;
    const used = new Map<string, number>([[monthKey(todayUtcNoon(now)), rule.usedThisMonth]]);
    const txs: PlanTx[] = incomes.map((i) => ({ id: `${i.id}:${dayKey(i.date)}`, type: 'income', amount: i.amount, date: i.date, categoryId: '', recurring: true }));
    for (const c of group({ type: rule.type, config: rule.config, createdAt: new Date(0) }, txs)) {
      const month = monthKey(c.date);
      const spent = used.get(month) ?? 0;
      const amount = rule.capMonthly === null ? c.amount : floorCents(Math.min(c.amount, Math.max(0, rule.capMonthly - spent)));
      if (amount <= 0) continue;
      used.set(month, spent + amount);
      out.push({ date: c.date, amount, name: rule.name });
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

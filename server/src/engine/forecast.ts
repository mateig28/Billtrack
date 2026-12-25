// Where the balance is heading, and whether a purchase fits. Pure functions, no database.
import { round2 } from './math';

export const HORIZON = 90;
const MONTH_DAYS = 30.44;
/** A goal slipping by more than this turns "comfortably" into "tight". */
const SLIP_LIMIT_DAYS = 7;

export interface FlowEvent {
  date: Date;
  /** Signed: money in is positive. */
  amount: number;
  name: string;
  kind: 'income' | 'bill' | 'planned' | 'debt' | 'autosave';
}

/** A past, non-repeating transaction. */
export interface PastRow {
  date: Date;
  type: string;
  amount: number;
  category: string;
}

export interface DayPoint {
  date: string;
  balance: number;
  low: number;
  high: number;
}

export const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const monthOf = (d: Date) => dayKey(d).slice(0, 7);
const dayMs = 86_400_000;

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Everyday money per day from the last 3 full months: for each category the median month (so a one-off
 * splurge or birthday gift doesn't count), and how much spending jumps around from day to day.
 * With no full month yet, this month so far is used.
 */
export function dailyBaseline(rows: PastRow[], today: Date) {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const previous = [1, 2, 3].map((i) => monthOf(new Date(Date.UTC(y, m - i, 1))));
  const months = previous.filter((key) => rows.some((r) => monthOf(r.date) === key));

  let spend = 0;
  let income = 0;
  let from: Date;
  let to: Date;
  if (months.length) {
    const categories = new Set(rows.filter((r) => r.type === 'expense').map((r) => r.category));
    const total = (month: string, pick: (r: PastRow) => boolean) => rows.filter((r) => monthOf(r.date) === month && pick(r)).reduce((s, r) => s + r.amount, 0);
    for (const c of categories) spend += median(months.map((month) => total(month, (r) => r.type === 'expense' && r.category === c)));
    income = median(months.map((month) => total(month, (r) => r.type === 'income')));
    spend /= MONTH_DAYS;
    income /= MONTH_DAYS;
    from = new Date(Date.UTC(y, m - months.length, 1));
    to = new Date(Date.UTC(y, m, 1));
  } else {
    const current = rows.filter((r) => monthOf(r.date) === monthOf(today));
    const days = Math.max(14, today.getUTCDate());
    spend = current.filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount, 0) / days;
    from = new Date(Date.UTC(y, m, 1));
    to = new Date(today.getTime() + dayMs);
  }

  const perDay = new Map<string, number>();
  for (const r of rows) if (r.type === 'expense' && r.date >= from && r.date < to) perDay.set(dayKey(r.date), (perDay.get(dayKey(r.date)) ?? 0) + r.amount);
  const length = Math.max(1, Math.round((to.getTime() - from.getTime()) / dayMs));
  const values = [...perDay.values()].concat(Array(Math.max(0, length - perDay.size)).fill(0)).sort((a, b) => a - b);
  const cap = values[Math.floor((values.length - 1) * 0.95)] ?? 0;
  const capped = values.map((v) => Math.min(v, cap));
  const mean = capped.reduce((s, v) => s + v, 0) / capped.length;
  const sigma = Math.sqrt(capped.reduce((s, v) => s + (v - mean) ** 2, 0) / capped.length);
  return { dailySpend: round2(spend), dailyIncome: round2(income), sigma: round2(sigma) };
}

export interface ProjectionInput {
  start: number;
  today: Date;
  events: FlowEvent[];
  dailySpend: number;
  dailyIncome: number;
  sigma: number;
  days?: number;
}

/** Day 0 is today: only what's already due. Each later day adds its events and the everyday flow. */
export function projectBalance({ start, today, events, dailySpend, dailyIncome, sigma, days = HORIZON }: ProjectionInput): DayPoint[] {
  const byDay = new Map<string, number>();
  for (const e of events) {
    const key = dayKey(e.date < today ? today : e.date);
    byDay.set(key, (byDay.get(key) ?? 0) + e.amount);
  }
  const out: DayPoint[] = [];
  let balance = start;
  for (let d = 0; d <= days; d++) {
    const date = dayKey(new Date(today.getTime() + d * dayMs));
    balance += (byDay.get(date) ?? 0) + (d ? dailyIncome - dailySpend : 0);
    const spread = sigma * Math.sqrt(d);
    out.push({ date, balance: round2(balance), low: round2(balance - spread), high: round2(balance + spread) });
  }
  return out;
}

export function lowestPoint(points: DayPoint[], fromIndex = 0) {
  let low = points[fromIndex];
  for (let i = fromIndex + 1; i < points.length; i++) if (points[i].balance < low.balance) low = points[i];
  return { date: low.date, balance: low.balance };
}

/** What can be spent now: balance minus what is due before money next arrives, minus a cushion. */
export function safeToSpend(balance: number, events: FlowEvent[], nextIncome: Date, buffer: number): number {
  const due = events.filter((e) => e.amount < 0 && e.date < nextIncome).reduce((s, e) => s - e.amount, 0);
  return round2(Math.max(0, balance - due - buffer));
}

export type Verdict = 'comfortable' | 'tight' | 'not_yet';

export interface PurchaseInput {
  points: DayPoint[];
  amount: number;
  /** Days from today (0 = now). */
  day: number;
  buffer: number;
  /** What a typical month leaves over; goals are funded from it. */
  monthlyNet: number;
  goals: { name: string; remaining: number }[];
}

export function assessPurchase({ points, amount, day, buffer, monthlyNet, goals }: PurchaseInput) {
  const after = points.map((p, i) => (i < day ? p : { date: p.date, balance: round2(p.balance - amount), low: round2(p.low - amount), high: round2(p.high - amount) }));
  const lowest = lowestPoint(after, day);
  const slip = monthlyNet > 0 ? Math.ceil((amount / monthlyNet) * MONTH_DAYS) : 0;
  const goalImpacts = slip > 0 ? goals.filter((g) => g.remaining > 0).map((g) => ({ name: g.name, days: slip })) : [];

  const verdict: Verdict = lowest.balance < 0 ? 'not_yet' : lowest.balance < buffer || (goalImpacts.length > 0 && slip > SLIP_LIMIT_DAYS) ? 'tight' : 'comfortable';

  // First day from which paying for it never dips below the cushion.
  let comfortableFrom: string | null = null;
  if (verdict !== 'comfortable' && lowest.balance < buffer) {
    for (let d = day + 1; d < points.length; d++) {
      if (lowestPoint(points, d).balance - amount >= buffer) {
        comfortableFrom = points[d].date;
        break;
      }
    }
  }
  return { verdict, lowest, comfortableFrom, goalImpacts, points: after };
}

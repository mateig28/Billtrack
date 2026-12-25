// The money math behind Future You and What-if (and later Forecast, Impulse Guard, Insights).
// Pure functions with no imports: the client uses this file too, so sliders respond instantly.

export const DISCRETIONARY = ['Eating Out', 'Food Delivery', 'Shopping', 'Clothes & Sneakers', 'Tech & Gaming', 'Entertainment', 'Subscriptions'];

/** Bills that pay themselves every month: never a "splurge" or a "leak". */
export const FIXED_COSTS = ['Rent & Bills'];

/** Yearly growth assumed for money that just sits in an account. */
export const CASH_RETURN = 0.02;

export const round2 = (n: number) => Math.round(n * 100) / 100;

export interface YearPoint {
  /** Years from now (0 = today). */
  year: number;
  total: number;
  contributed: number;
  growth: number;
}

export interface ProjectionInput {
  monthly: number;
  years: number;
  /** 0.05 = 5% a year, compounded monthly. */
  annualReturn: number;
  startBalance?: number;
}

/** Monthly compounding, contributions at month end. A balance never goes below zero. */
export function projectSavings({ monthly, years, annualReturn, startBalance = 0 }: ProjectionInput): YearPoint[] {
  const rate = annualReturn / 12;
  let total = Math.max(0, startBalance);
  let contributed = total;
  const out: YearPoint[] = [{ year: 0, total: round2(total), contributed: round2(contributed), growth: 0 }];
  for (let month = 1; month <= Math.round(years * 12); month++) {
    total = Math.max(0, total * (1 + rate) + monthly);
    contributed = Math.max(0, contributed + monthly);
    if (month % 12 === 0) {
      out.push({ year: month / 12, total: round2(total), contributed: round2(Math.min(contributed, total)), growth: round2(Math.max(0, total - contributed)) });
    }
  }
  return out;
}

const addPaths = (a: YearPoint[], b: YearPoint[]): YearPoint[] =>
  a.map((p, i) => ({ year: p.year, total: round2(p.total + b[i].total), contributed: round2(p.contributed + b[i].contributed), growth: round2(p.growth + b[i].growth) }));

export interface PathsInput {
  startBalance: number;
  /** Money in minus money out in a typical month. Can be negative. */
  monthlyNet: number;
  /** Extra money freed each month by trimming. */
  trim: number;
  years: number;
  annualReturn: number;
}

/**
 * "Current you" keeps today's habits in a plain account. "Upgraded you" also trims, and invests
 * what the trimming frees up. When spending exceeds income, trimming covers the gap first.
 */
export function comparePaths({ startBalance, monthlyNet, trim, years, annualReturn }: PathsInput) {
  const current = projectSavings({ monthly: monthlyNet, years, annualReturn: CASH_RETURN, startBalance });
  if (monthlyNet >= 0) {
    return { current, upgraded: addPaths(current, projectSavings({ monthly: trim, years, annualReturn })) };
  }
  const combined = monthlyNet + trim;
  const upgraded =
    combined > 0
      ? addPaths(projectSavings({ monthly: 0, years, annualReturn: CASH_RETURN, startBalance }), projectSavings({ monthly: combined, years, annualReturn }))
      : projectSavings({ monthly: combined, years, annualReturn: CASH_RETURN, startBalance });
  return { current, upgraded };
}

/** Months until `saved` reaches `target`; null if it never does (within 50 years). */
export function monthsToReach(target: number, saved: number, monthly: number, annualReturn = 0): number | null {
  if (saved >= target) return 0;
  if (monthly <= 0) return null;
  let total = saved;
  for (let month = 1; month <= 600; month++) {
    total = total * (1 + annualReturn / 12) + monthly;
    if (total >= target - 0.005) return month;
  }
  return null;
}

export function goalEta(goal: { targetAmount: number; saved: number }, monthly: number, now = new Date()) {
  const months = monthsToReach(goal.targetAmount, goal.saved, monthly);
  if (months === null) return null;
  return { months, date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1, 12)) };
}

export interface MoneyRow {
  date: Date;
  type: string;
  amount: number;
  category: string;
}

export interface MonthStat {
  /** "YYYY-MM" */
  month: string;
  income: number;
  expenses: number;
  net: number;
  byCategory: Record<string, number>;
  count: number;
  /** false for the month still in progress */
  full: boolean;
}

export const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

/** The last `months` calendar months, oldest first, ending with the current one. */
export function buildMonthlyStats(rows: MoneyRow[], months: number, now = new Date()): MonthStat[] {
  const stats: MonthStat[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const month = monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)));
    stats.push({ month, income: 0, expenses: 0, net: 0, byCategory: {}, count: 0, full: i > 0 });
  }
  const index = new Map(stats.map((s) => [s.month, s]));
  for (const r of rows) {
    const s = index.get(monthKey(r.date));
    if (!s) continue;
    // Money moving between people is neither income nor spending.
    if (r.type !== 'income' && r.type !== 'expense') continue;
    s.count += 1;
    if (r.type === 'income') s.income += r.amount;
    else {
      s.expenses += r.amount;
      s.byCategory[r.category] = round2((s.byCategory[r.category] ?? 0) + r.amount);
    }
  }
  for (const s of stats) {
    s.income = round2(s.income);
    s.expenses = round2(s.expenses);
    s.net = round2(s.income - s.expenses);
  }
  return stats;
}

export interface TypicalMonth {
  income: number;
  expenses: number;
  net: number;
  byCategory: Record<string, number>;
  monthsUsed: number;
  /** true when there's no full month of history yet, so this is a rough guess. */
  estimate: boolean;
}

/** Average of the last 3 full months that have data; new users fall back to this month so far. */
export function typicalMonth(stats: MonthStat[], declaredIncome: number | null = null): TypicalMonth {
  const full = stats.filter((s) => s.full && s.count > 0).slice(-3);
  const used = full.length ? full : stats.filter((s) => !s.full && s.count > 0);
  const n = used.length || 1;
  const byCategory: Record<string, number> = {};
  for (const s of used) for (const [name, v] of Object.entries(s.byCategory)) byCategory[name] = (byCategory[name] ?? 0) + v;
  for (const name of Object.keys(byCategory)) byCategory[name] = round2(byCategory[name] / n);
  let income = round2(used.reduce((a, s) => a + s.income, 0) / n);
  const expenses = round2(used.reduce((a, s) => a + s.expenses, 0) / n);
  const estimate = full.length === 0;
  if (estimate && declaredIncome && declaredIncome > income) income = declaredIncome;
  return { income, expenses, net: round2(income - expenses), byCategory, monthsUsed: full.length, estimate };
}

// How challenges, streaks and badges are judged. Pure functions: days are "YYYY-MM-DD" strings, no database.
import { round2 } from '../engine/math';
import { DISCRETIONARY, type BadgeKey, type CatalogEntry, type ChallengeConfig, type RuleKind } from './catalog';

export const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export function shiftDay(day: string, by: number): string {
  return dayKey(new Date(Date.parse(`${day}T12:00:00Z`) + by * 86_400_000));
}

/** Whole days from `a` to `b` (negative if b is earlier). */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** Today where the person lives; UTC if we don't know or don't recognise the zone. */
export function todayIn(timezone: string | null | undefined, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return dayKey(now);
  }
}

export interface Rule {
  kind: RuleKind;
  categories?: string[];
  categoryId?: string;
  /** Most spend, most purchases, or the number to reach. */
  limit: number;
}

export function ruleFor(entry: CatalogEntry, config: ChallengeConfig): Rule {
  const base = { kind: entry.kind, categories: entry.categories, categoryId: config.categoryId };
  if (entry.kind === 'avoid') return { ...base, limit: 0 };
  if (entry.kind === 'cap_amount') return { ...base, limit: config.cap ?? entry.defaults?.cap ?? 0 };
  if (entry.kind === 'cap_count') return { ...base, limit: config.limit ?? entry.defaults?.limit ?? 5 };
  if (entry.kind === 'save') return { ...base, limit: config.target ?? entry.defaults?.target ?? 50 };
  if (entry.kind === 'impulse') return { ...base, limit: 2 };
  if (entry.kind === 'subs') return { ...base, limit: 1 };
  return { ...base, limit: 0 };
}

export interface Expense {
  day: string;
  amount: number;
  category: string;
  categoryId: string;
  /** merchant and note together */
  text: string;
}

export interface Facts {
  /** Expense rows only: no transfers, plans, bills on autopilot or goal purchases. */
  expenses?: Expense[];
  /** Days with at least one entry. */
  logged?: Set<string>;
  deposits?: { day: string; amount: number }[];
  /** The day each wishlist item was let go. */
  skipped?: string[];
  /** Subscriptions cut since joining. */
  cancelled?: number;
}

const CAFE = /caf[eé]|coffee|espresso|latte|cappuccino|flat white|americano|frapp|starbucks|kiosk/i;

export const isCafe = (e: Expense) => e.category === 'Eating Out' && CAFE.test(e.text);

/** Does this purchase count against the rule? */
export function counts(rule: Rule, e: Expense): boolean {
  if (rule.kind === 'cap_count') return isCafe(e);
  if (rule.categoryId) return e.categoryId === rule.categoryId;
  return (rule.categories ?? DISCRETIONARY).includes(e.category);
}

export type Outcome = 'active' | 'won' | 'lost';
export type TodayState = 'upcoming' | 'on_track' | 'todo' | 'broken' | 'done';

export interface Result {
  status: Outcome;
  /** 0–100 */
  progress: number;
  today: TodayState;
  value: number;
  target: number;
  unit: 'money' | 'count' | 'days';
  /** Days in a row that went well, up to today. */
  streak: number;
}

export function evaluate(rule: Rule, facts: Facts, start: string, end: string, today: string): Result {
  const total = daysBetween(start, end) + 1;
  const elapsed = Math.min(total, Math.max(0, daysBetween(start, today)));
  const upto = today < end ? today : end;
  const inWindow = (day: string) => day >= start && day <= upto;
  const over = today > end;
  const started = today >= start;
  const pct = (part: number, whole: number) => Math.min(99, Math.max(0, Math.floor((part / Math.max(whole, 1e-9)) * 100)));

  if (rule.kind === 'avoid' || rule.kind === 'cap_amount' || rule.kind === 'cap_count') {
    const hits = (facts.expenses ?? []).filter((e) => inWindow(e.day) && e.amount > 0 && counts(rule, e)).sort((a, b) => a.day.localeCompare(b.day));
    let value = 0;
    let brokenOn: string | null = null;
    for (const e of hits) {
      value = round2(value + (rule.kind === 'cap_count' ? 1 : e.amount));
      if (!brokenOn && value > rule.limit + 0.001) brokenOn = e.day;
    }
    const unit = rule.kind === 'cap_count' ? 'count' : 'money';
    const base = { value, target: rule.limit, unit } as const;
    if (brokenOn) {
      const good = daysBetween(start, brokenOn);
      return { ...base, status: 'lost', progress: pct(good, total), today: 'broken', streak: 0 };
    }
    if (over) return { ...base, status: 'won', progress: 100, today: 'done', streak: total };
    return { ...base, status: 'active', progress: pct(elapsed, total), today: started ? 'on_track' : 'upcoming', streak: elapsed };
  }

  if (rule.kind === 'log') {
    const logged = facts.logged ?? new Set<string>();
    let done = 0;
    let missed = 0;
    let streak = 0;
    for (let day = start; day <= upto; day = shiftDay(day, 1)) {
      if (logged.has(day)) {
        done += 1;
        streak += 1;
      } else if (day < today) {
        missed += 1;
        if (missed > Math.ceil(total / 7)) streak = 0;
      }
    }
    const freezes = Math.ceil(total / 7);
    const base = { value: done, target: total, unit: 'days' as const, streak };
    if (missed > freezes) return { ...base, status: 'lost', progress: pct(done, total), today: 'broken' };
    if (over || (today === end && logged.has(today))) return { ...base, status: 'won', progress: 100, today: 'done' };
    return { ...base, status: 'active', progress: pct(done + missed, total), today: !started ? 'upcoming' : logged.has(today) ? 'on_track' : 'todo' };
  }

  // Reach a number before the deadline.
  const value =
    rule.kind === 'save'
      ? round2((facts.deposits ?? []).filter((d) => inWindow(d.day)).reduce((s, d) => s + d.amount, 0))
      : rule.kind === 'impulse'
        ? (facts.skipped ?? []).filter(inWindow).length
        : (facts.cancelled ?? 0);
  const base = { value, target: rule.limit, unit: rule.kind === 'save' ? ('money' as const) : ('count' as const), streak: 0 };
  if (started && value >= rule.limit - 0.001) return { ...base, status: 'won', progress: 100, today: 'done' };
  if (over) return { ...base, status: 'lost', progress: pct(value, rule.limit), today: 'broken' };
  return { ...base, status: 'active', progress: pct(value, rule.limit), today: started ? 'todo' : 'upcoming' };
}

/** A small, stable number from a string. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Test friends have no transactions: their run is worked out from the dates, the same every time. */
export function botResult(seed: string, start: string, end: string, today: string, holds = false): { status: Outcome; progress: number } {
  const total = daysBetween(start, end) + 1;
  const elapsed = Math.min(total, Math.max(0, daysBetween(start, today)));
  const h = hash(seed);
  if (!holds && h % 5 === 0) {
    const slip = (h >>> 8) % total;
    if (elapsed > slip) return { status: 'lost', progress: Math.floor((slip / total) * 100) };
  }
  if (today > end) return { status: 'won', progress: 100 };
  if (today < start) return { status: 'active', progress: 0 };
  // A little ahead or behind the calendar, never finished early.
  const pace = 0.85 + ((h >>> 4) % 30) / 100;
  return { status: 'active', progress: Math.min(95, Math.round(((elapsed + 0.4) / total) * 100 * pace)) };
}

export interface Streak {
  /** Logged days in the current run. */
  days: number;
  loggedToday: boolean;
  /** The weekly freeze has been spent in the last 7 days. */
  freezeUsed: boolean;
}

/**
 * Consecutive logged days ending today (an unlogged today doesn't break it yet).
 * One missed day per week is frozen over; it keeps the run alive but doesn't add to it.
 */
export function loggingStreak(logged: Set<string>, today: string): Streak {
  let days = 0;
  let lastFreeze: string | null = null;
  let freezeUsed = false;
  let day = logged.has(today) ? today : shiftDay(today, -1);
  for (;;) {
    if (logged.has(day)) days += 1;
    else {
      const canFreeze = (!lastFreeze || daysBetween(day, lastFreeze) >= 7) && logged.has(shiftDay(day, -1));
      if (!canFreeze) break;
      // A gap right before today only counts as frozen if there is a run behind it.
      lastFreeze = day;
      if (daysBetween(day, today) < 7) freezeUsed = true;
    }
    day = shiftDay(day, -1);
  }
  return { days, loggedToday: logged.has(today), freezeUsed };
}

/** The longest run anywhere in the history, with the same freeze rule. */
export function bestStreak(logged: Set<string>): number {
  let best = 0;
  for (const day of logged) if (!logged.has(shiftDay(day, 1))) best = Math.max(best, loggingStreak(logged, day).days);
  return best;
}

export interface BadgeStats {
  splits: number;
  settlements: number;
  bestStreak: number;
  wins: number;
  friendWins: number;
  autoSaved: number;
  /** The day each wishlist item was let go. */
  skipped: string[];
  goalsReached: number;
}

export function earnedBadges(s: BadgeStats): BadgeKey[] {
  const skipped = [...s.skipped].sort();
  const twoInAMonth = skipped.some((day, i) => i > 0 && daysBetween(skipped[i - 1], day) <= 30);
  const rules: [BadgeKey, boolean][] = [
    ['first_split', s.splits > 0],
    ['settled_up', s.settlements > 0],
    ['streak_7', s.bestStreak >= 7],
    ['streak_30', s.bestStreak >= 30],
    ['first_challenge', s.wins >= 1],
    ['three_challenges', s.wins >= 3],
    ['team_player', s.friendWins > 0],
    ['auto_saved_100', s.autoSaved >= 100],
    ['impulse_hero', twoInAMonth],
    ['goal_getter', s.goalsReached > 0],
  ];
  return rules.filter(([, ok]) => ok).map(([key]) => key);
}

/** The coming Saturday, or today if it is one. */
export function nextSaturday(today: string): string {
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  return shiftDay(today, (6 - weekday + 7) % 7);
}

export interface SuggestionInput {
  delivery: number;
  eatingOut: number;
  cafeVisits: number;
  subscriptions: number;
  openWishes: number;
  entries: number;
  struggles: string[];
  /** Challenges already running. */
  taken: string[];
}

export interface Suggestion {
  key: string;
  reason: string;
  config: ChallengeConfig;
}

/** Up to three ideas: what the numbers show first, then what the person said they struggle with. */
export function suggest(s: SuggestionInput, money: (n: number) => string): Suggestion[] {
  const struggle = (name: string) => s.struggles.includes(name);
  const ideas: (Suggestion & { score: number })[] = [];
  const add = (score: number, key: string, reason: string, config: ChallengeConfig = {}) => {
    if (score > 0 && !s.taken.includes(key)) ideas.push({ score, key, reason, config });
  };
  if (s.delivery > 0) add(60 + (struggle('food') ? 40 : 0), 'delivery_detox', `You spent ${money(s.delivery)} on delivery in the last 30 days. Fancy a break?`);
  else if (struggle('food')) add(40, 'delivery_detox', 'You said food delivery gets you. Seven days is very doable.');
  if (s.cafeVisits >= 6) add(55, 'coffee_cap', `${s.cafeVisits} café stops in the last 30 days. A cap keeps the good ones.`, { limit: Math.max(2, Math.round((s.cafeVisits / 30) * 7 * 0.7)) });
  const food = s.eatingOut + s.delivery;
  if (food > 0) add(30 + (struggle('food') ? 30 : 0), 'cook_at_home', `Eating out and delivery came to ${money(food)} last month. Try a home-cooked week.`, { cap: Math.max(5, Math.round((food / 30) * 7 * 0.7)) });
  if (s.subscriptions >= 2) add(25 + (struggle('subscriptions') ? 60 : 0), 'subs_clean', `You track ${s.subscriptions} subscriptions. At least one is freeloading.`);
  if (s.openWishes >= 2) add(35 + (struggle('impulse') ? 50 : 0), 'impulse_hero', `${s.openWishes} things are waiting on your wishlist. Could two go?`);
  add(struggle('impulse') || struggle('payday') ? 70 : 10, 'no_spend_weekend', struggle('payday') ? 'A quiet weekend makes the end of the month kinder.' : 'Two days, no fun money. Surprisingly satisfying.');
  add(struggle('tracking') ? 80 : s.entries < 10 ? 50 : 5, 'log_week', s.entries < 10 ? 'Start here: a week of entries and Vireo gets useful fast.' : 'Seven days, nothing slips through.');
  add(struggle('pointless') ? 65 : 4, 'save_30', 'Give your money a job this month.');
  return ideas
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _score, ...idea }) => idea);
}

import { describe, expect, it } from 'vitest';
import { catalogEntry } from './catalog';
import { bestStreak, botResult, earnedBadges, evaluate, loggingStreak, nextSaturday, ruleFor, shiftDay, suggest, todayIn, type Expense } from './evaluate';

const spend = (day: string, amount: number, category = 'Food Delivery', text = ''): Expense => ({ day, amount, category, categoryId: category, text });
const rule = (key: string, config = {}) => ruleFor(catalogEntry(key)!, config);
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => shiftDay(from, i));

describe('spending rules', () => {
  const detox = rule('delivery_detox');
  it('stays on track, then wins once the last day is over', () => {
    const mid = evaluate(detox, {}, '2026-03-01', '2026-03-07', '2026-03-04');
    expect(mid).toMatchObject({ status: 'active', today: 'on_track', streak: 3 });
    expect(evaluate(detox, {}, '2026-03-01', '2026-03-07', '2026-03-07').status).toBe('active');
    expect(evaluate(detox, {}, '2026-03-01', '2026-03-07', '2026-03-08')).toMatchObject({ status: 'won', progress: 100 });
  });
  it('is lost the moment a purchase counts, and only for its own categories and dates', () => {
    const facts = { expenses: [spend('2026-02-28', 9), spend('2026-03-02', 20, 'Groceries'), spend('2026-03-03', 9)] };
    expect(evaluate(detox, facts, '2026-03-01', '2026-03-07', '2026-03-02').status).toBe('active');
    expect(evaluate(detox, facts, '2026-03-01', '2026-03-07', '2026-03-05')).toMatchObject({ status: 'lost', value: 9, today: 'broken' });
  });
  it('allows spending exactly the cap', () => {
    const cook = rule('cook_at_home', { cap: 20 });
    const facts = { expenses: [spend('2026-03-01', 12), spend('2026-03-02', 8, 'Eating Out')] };
    expect(evaluate(cook, facts, '2026-03-01', '2026-03-07', '2026-03-08').status).toBe('won');
    facts.expenses.push(spend('2026-03-03', 0.01));
    expect(evaluate(cook, facts, '2026-03-01', '2026-03-07', '2026-03-08').status).toBe('lost');
  });
  it('counts café visits, not restaurant dinners', () => {
    const coffee = rule('coffee_cap', { limit: 1 });
    const facts = { expenses: [spend('2026-03-01', 3, 'Eating Out', 'Library coffee'), spend('2026-03-02', 14, 'Eating Out', 'Ramen')] };
    expect(evaluate(coffee, facts, '2026-03-01', '2026-03-07', '2026-03-03')).toMatchObject({ status: 'active', value: 1 });
    facts.expenses.push(spend('2026-03-03', 3, 'Eating Out', 'Café Mocha'));
    expect(evaluate(coffee, facts, '2026-03-01', '2026-03-07', '2026-03-03').status).toBe('lost');
  });
  it('is idempotent', () => {
    const facts = { expenses: [spend('2026-03-03', 9)] };
    expect(evaluate(detox, facts, '2026-03-01', '2026-03-07', '2026-03-05')).toEqual(evaluate(detox, facts, '2026-03-01', '2026-03-07', '2026-03-05'));
  });
});

describe('logging week', () => {
  const log = rule('log_week');
  it('forgives one missed day and fails on the second', () => {
    const one = new Set(['2026-03-01', '2026-03-03', '2026-03-04']);
    expect(evaluate(log, { logged: one }, '2026-03-01', '2026-03-07', '2026-03-05')).toMatchObject({ status: 'active', today: 'todo' });
    expect(evaluate(log, { logged: one }, '2026-03-01', '2026-03-07', '2026-03-07').status).toBe('lost');
  });
  it('wins on the last day as soon as it is logged', () => {
    expect(evaluate(log, { logged: new Set(days('2026-03-01', 7)) }, '2026-03-01', '2026-03-07', '2026-03-07').status).toBe('won');
  });
});

describe('targets', () => {
  it('wins as soon as the savings target is reached, loses after the deadline', () => {
    const save = rule('save_30', { target: 50 });
    expect(evaluate(save, { deposits: [{ day: '2026-03-02', amount: 25 }] }, '2026-03-01', '2026-03-30', '2026-03-10')).toMatchObject({ status: 'active', progress: 50 });
    expect(evaluate(save, { deposits: [{ day: '2026-03-02', amount: 50 }] }, '2026-03-01', '2026-03-30', '2026-03-10').status).toBe('won');
    expect(evaluate(save, {}, '2026-03-01', '2026-03-30', '2026-03-31').status).toBe('lost');
  });
  it('needs two let-go wishes and one cancelled subscription', () => {
    expect(evaluate(rule('impulse_hero'), { skipped: ['2026-03-02', '2026-03-04'] }, '2026-03-01', '2026-03-30', '2026-03-05').status).toBe('won');
    expect(evaluate(rule('subs_clean'), { cancelled: 0 }, '2026-03-01', '2026-03-14', '2026-03-05').status).toBe('active');
    expect(evaluate(rule('subs_clean'), { cancelled: 1 }, '2026-03-01', '2026-03-14', '2026-03-05').status).toBe('won');
  });
});

describe('streaks', () => {
  it('counts back from yesterday when today is still empty', () => {
    expect(loggingStreak(new Set(days('2026-03-01', 5)), '2026-03-06')).toMatchObject({ days: 5, loggedToday: false, freezeUsed: false });
  });
  it('freezes one gap a week, not two', () => {
    const logged = new Set(days('2026-03-01', 20));
    logged.delete('2026-03-18');
    expect(loggingStreak(logged, '2026-03-20')).toMatchObject({ days: 19, freezeUsed: true });
    logged.delete('2026-03-15');
    expect(loggingStreak(logged, '2026-03-20').days).toBe(4);
    expect(bestStreak(logged)).toBe(16);
  });
  it('is zero with nothing logged', () => {
    expect(loggingStreak(new Set(), '2026-03-06').days).toBe(0);
  });
});

describe('badges, bots, dates and ideas', () => {
  const none = { splits: 0, settlements: 0, bestStreak: 0, wins: 0, friendWins: 0, autoSaved: 0, skipped: [], goalsReached: 0 };
  it('awards nothing for nothing, and each badge at its threshold', () => {
    expect(earnedBadges(none)).toEqual([]);
    expect(earnedBadges({ ...none, wins: 3, bestStreak: 7, autoSaved: 100 })).toEqual(['streak_7', 'first_challenge', 'three_challenges', 'auto_saved_100']);
    expect(earnedBadges({ ...none, skipped: ['2026-01-01', '2026-03-01'] })).toEqual([]);
    expect(earnedBadges({ ...none, skipped: ['2026-03-01', '2026-01-01', '2026-03-20'] })).toEqual(['impulse_hero']);
  });
  it('gives a bot the same believable run every time', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const mid = botResult(seed, '2026-03-01', '2026-03-07', '2026-03-04');
      expect(mid).toEqual(botResult(seed, '2026-03-01', '2026-03-07', '2026-03-04'));
      expect(mid.progress).toBeLessThan(100);
      expect(botResult(seed, '2026-03-01', '2026-03-07', '2026-03-09').status).not.toBe('active');
    }
  });
  it('finds the weekend and the local day', () => {
    expect(nextSaturday('2026-12-25')).toBe('2026-12-26');
    expect(nextSaturday('2026-12-26')).toBe('2026-12-26');
    expect(nextSaturday('2026-12-27')).toBe('2027-01-02');
    expect(todayIn('Europe/Bucharest', new Date('2026-03-01T23:00:00Z'))).toBe('2026-03-02');
    expect(todayIn('Nowhere/Land', new Date('2026-03-01T23:00:00Z'))).toBe('2026-03-01');
  });
  it('suggests from data and struggles, and starts a blank account gently', () => {
    const blank = { delivery: 0, eatingOut: 0, cafeVisits: 0, subscriptions: 0, openWishes: 0, entries: 0, struggles: [], taken: [] };
    expect(suggest(blank, String)[0].key).toBe('log_week');
    const hungry = suggest({ ...blank, delivery: 68, entries: 40, struggles: ['food'] }, (n) => `€${n}`);
    expect(hungry[0]).toMatchObject({ key: 'delivery_detox' });
    expect(hungry[0].reason).toContain('€68');
    expect(suggest({ ...blank, delivery: 68, taken: ['delivery_detox'] }, String).map((s) => s.key)).not.toContain('delivery_detox');
  });
});

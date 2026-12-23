import { describe, expect, it } from 'vitest';
import { fillGoals, splitSavings } from './goals';
import { buildInsights, type InsightData } from './insights';
import { money } from '../lib/money';

describe('savings and goal purchases', () => {
  it('pays a purchase from savings, never more than there is', () => {
    expect(splitSavings(500, 200)).toEqual({ savings: 300, covered: 200 });
    expect(splitSavings(50, 900)).toEqual({ savings: 0, covered: 50 });
  });
  it('fills earmarked goals first, then by priority', () => {
    const goals = [{ id: 'a', targetAmount: 100 }, { id: 'b', targetAmount: 100 }];
    const filled = fillGoals(goals, [{ amount: 60, goalId: 'b' }, { amount: 70, goalId: null }], 0);
    expect(filled.map((g) => g.currentAmount)).toEqual([70, 60]);
  });
  it('only says 100% when every cent is there', () => {
    const [almost] = fillGoals([{ id: 'a', targetAmount: 1000 }], [{ amount: 996, goalId: null }], 0);
    expect(almost.progressPercent).toBe(99);
    const [cents] = fillGoals([{ id: 'a', targetAmount: 0.3 }], [{ amount: 0.1, goalId: null }, { amount: 0.2, goalId: null }], 0);
    expect(cents.progressPercent).toBe(100);
  });
});

it('never writes a negative zero', () => {
  expect(money(-0.001)).toBe('€0');
  expect(money(-0)).toBe('€0');
  expect(money(-1.5)).toBe('-€1.50');
});

it('payday card never suggests moving nothing', () => {
  const data: InsightData = {
    currency: 'EUR', now: new Date(Date.UTC(2026, 11, 2)), monthlyIncome: 500, monthlyNet: 50, spentThisMonth: [], typical: {}, budgets: [],
    goals: [{ id: 'g', name: 'Laptop', target: 100, saved: 99.7, deadline: null }], newSubscriptions: Array.from({ length: 30 }, (_, i) => ({ name: `Service number ${i}`, yearly: 10 })),
    priceIncreases: [], recentIncome: { amount: 300, date: new Date(Date.UTC(2026, 11, 1)) }, savedSinceIncome: false, wishlist: { ready: [], savedTotal: 0, savedCount: 0 }, quietDays: null,
  };
  const cards = buildInsights(data, new Set());
  expect(cards.find((c) => c.id.startsWith('payday'))?.cta).toMatchObject({ deposit: { amount: 0.3 } });
  expect(cards.every((c) => c.id.length <= 200)).toBe(true);
});

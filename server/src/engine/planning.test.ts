import { describe, expect, it } from 'vitest';
import { assessPurchase, dailyBaseline, projectBalance, safeToSpend, type FlowEvent, type PastRow } from './forecast';
import { detectSubscriptions, priceIncrease, type Charge } from './subscriptions';
import { buildInsights, type InsightData } from './insights';

const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12));
const today = day(2026, 12, 22);

describe('forecast', () => {
  const rows: PastRow[] = [9, 10, 11].flatMap((m) => [
    { date: day(2026, m, 5), type: 'expense', amount: 304.4, category: 'Groceries' },
    { date: day(2026, m, 1), type: 'income', amount: 608.8, category: 'Part-time Job' },
  ]);
  rows.push({ date: day(2026, 10, 9), type: 'expense', amount: 500, category: 'Clothes & Sneakers' });

  it('ignores one-offs in the everyday baseline', () => {
    const b = dailyBaseline(rows, today);
    expect(b.dailySpend).toBe(10);
    expect(b.dailyIncome).toBe(20);
  });

  it('gives zeros, not NaN, with no history', () => {
    expect(dailyBaseline([], today)).toEqual({ dailySpend: 0, dailyIncome: 0, sigma: 0 });
  });

  const events: FlowEvent[] = [
    { date: day(2026, 12, 28), amount: -50, name: 'Gym', kind: 'bill' },
    { date: day(2027, 1, 1), amount: 200, name: 'Family Support', kind: 'income' },
  ];
  const points = projectBalance({ start: 300, today, events, dailySpend: 5, dailyIncome: 0, sigma: 4 });

  it('projects events and everyday spending', () => {
    expect(points).toHaveLength(91);
    expect(points[0].balance).toBe(300);
    expect(points[6].balance).toBe(220);
    expect(points[4].low).toBe(272);
  });

  it('keeps bills and a cushion out of safe-to-spend', () => {
    expect(safeToSpend(300, events, day(2027, 1, 1), 45)).toBe(205);
    expect(safeToSpend(20, events, day(2027, 1, 1), 45)).toBe(0);
  });

  it('changes verdict with the amount', () => {
    const short = points.slice(0, 15);
    const ask = (amount: number) => assessPurchase({ points: short, amount, day: 0, buffer: 45, monthlyNet: 150, goals: [{ name: 'Laptop', remaining: 500 }] });
    expect(ask(20).verdict).toBe('comfortable');
    expect(ask(120).verdict).toBe('tight');
    expect(ask(120).goalImpacts).toEqual([{ name: 'Laptop', days: 25 }]);
    expect(ask(900).verdict).toBe('not_yet');
  });

  it('says from when it gets comfortable', () => {
    const r = assessPurchase({ points: points.slice(0, 15), amount: 270, day: 0, buffer: 45, monthlyNet: 0, goals: [] });
    expect(r.comfortableFrom).toBe('2027-01-01');
  });
});

describe('subscriptions', () => {
  const charge = (key: string, m: number, d: number, amount: number, category = 'Subscriptions'): Charge => ({ id: `${key}${m}${d}`, key, name: key, amount, date: day(2026, m, d), categoryId: 'c', category });
  const charges = [
    ...[9, 10, 11, 12].map((m) => charge('flixbox', m, 18, 8.99)),
    ...[10, 11, 12].map((m) => charge('pharmacy', m, 20, 3 * (m - 9))),
    ...[10, 11, 12].map((m) => charge('market', m, 3, 10, 'Groceries')),
    ...[10, 11].map((m) => charge('twice', m, 3, 5)),
    ...[5, 6, 7].map((m) => charge('cancelled', m, 3, 5)),
  ];
  it('finds only steady, live, untracked charges', () => {
    expect(detectSubscriptions(charges, new Set(), today).map((s) => [s.key, s.frequency, s.yearly])).toEqual([['flixbox', 'monthly', 107.88]]);
    expect(detectSubscriptions(charges, new Set(['flixbox']), today)).toEqual([]);
  });
  it('flags a price rise', () => {
    expect(priceIncrease([8.99, 10.99])).toEqual({ from: 8.99, to: 10.99 });
    expect(priceIncrease([8.99, 9.2])).toBeNull();
  });
});

describe('insights', () => {
  const data: InsightData = {
    currency: 'EUR', now: today, monthlyIncome: 450, monthlyNet: 100,
    spentThisMonth: [{ category: 'Food Delivery', amount: 53, date: day(2026, 12, 9) }],
    typical: { 'Food Delivery': 60, Entertainment: 40 },
    budgets: [{ category: 'Food Delivery', limit: 40, spent: 53 }],
    goals: [{ id: 'g', name: 'Laptop', target: 900, saved: 380, deadline: day(2027, 3, 1) }],
    newSubscriptions: [{ name: 'FlixBox', yearly: 107.88 }], priceIncreases: [],
    recentIncome: { amount: 64, date: day(2026, 12, 19) }, savedSinceIncome: false,
    wishlist: { ready: [{ name: 'Keyboard', price: 79 }], savedTotal: 45, savedCount: 1 },
    quietDays: 1,
  };
  it('puts the urgent ones first, five at most', () => {
    const list = buildInsights(data, new Set());
    expect(list).toHaveLength(5);
    expect(list[0].title).toBe('Still want it?');
    expect(list[1].title).toBe('Food Delivery is over budget');
    expect(list[2].cta).toMatchObject({ deposit: { goalId: 'g', amount: 15 } });
  });
  it('leaves dismissed ones out', () => {
    expect(buildInsights(data, new Set(['ready:Keyboard']))[0].title).toBe('Food Delivery is over budget');
  });
});

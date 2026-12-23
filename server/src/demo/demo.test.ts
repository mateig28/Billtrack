import { describe, expect, it } from 'vitest';
import { alexBalances, alexGoals, alexImports, alexRules, alexWishlist, buildAlexTransactions } from './history';
import { GOAL_PURCHASE } from '../engine/goal-note';
import { detectSubscriptions } from '../engine/subscriptions';
import { merchantKey } from '../import/normalize';
import { fill } from './fill';
import { demoRoast } from './roast';
import type { RoastFacts } from '../engine/roast';

describe('demo persona', () => {
  // Whatever day someone taps "Try the demo", the story has to hold.
  const days = Array.from({ length: 80 }, (_, i) => new Date(Date.UTC(2026, 11, 22 + i, 12)));
  const DAY = 86_400_000;
  it('covers about 18 months with 1,000 to 1,400 transactions', () => {
    const txs = buildAlexTransactions(days[0]);
    expect(txs.length).toBeGreaterThan(1000);
    expect(txs.length).toBeLessThan(1400);
    expect((days[0].getTime() - txs[0].date.getTime()) / (30.4 * DAY)).toBeGreaterThan(17);
  });

  it('tells the same past whichever day it is opened', () => {
    const until = Date.UTC(2026, 11, 1);
    const past = (now: Date) => JSON.stringify(buildAlexTransactions(now).filter((t) => t.date.getTime() < until && t.source === 'recurring'));
    expect(past(days[70])).toBe(past(days[0]));
  });

  it('never runs out of money, and the closest call is late November of first year', () => {
    for (const now of days) {
      const all = alexBalances(now);
      const low = all.slice(20).reduce((min, x) => (x.balance < min.balance ? x : min));
      expect(low.balance, now.toISOString()).toBeGreaterThan(10);
      expect(low.balance).toBeLessThan(60);
      expect(low.date.toISOString().slice(0, 7)).toBe('2025-11');
      expect(all[all.length - 1].balance, now.toISOString()).toBeGreaterThan(250);
    }
  });

  it('pays for finished goals with exactly what was put aside', () => {
    for (const g of alexGoals(days[0]).filter((x) => x.completedAt)) {
      const paid = buildAlexTransactions(days[0]).filter((t) => t.note?.startsWith(`${GOAL_PURCHASE}${g.name}`)).reduce((s, t) => s + t.amount, 0);
      expect(paid, g.name).toBe(g.targetAmount);
      expect(g.deposits.reduce((s, d) => s + d.amount, 0), g.name).toBe(g.targetAmount);
    }
  });

  it('orders a lot less food than in first year, though it is still the biggest treat', () => {
    const txs = buildAlexTransactions(days[0]);
    const monthly = (cat: string, from: number, to: number, months: number) => txs.filter((t) => t.cat === cat && t.date.getTime() >= from && t.date.getTime() < to).reduce((s, t) => s + t.amount, 0) / months;
    const before = monthly('Food Delivery', Date.UTC(2025, 9, 1), Date.UTC(2026, 6, 1), 9);
    const lately = monthly('Food Delivery', Date.UTC(2026, 8, 1), Date.UTC(2026, 11, 1), 3);
    expect(1 - lately / before).toBeGreaterThan(0.35);
    expect(lately).toBeGreaterThan(monthly('Eating Out', Date.UTC(2026, 8, 1), Date.UTC(2026, 11, 1), 3));
  });

  it('gives every past import its transactions, and never repeats a payment', () => {
    for (const now of days) {
      const txs = buildAlexTransactions(now);
      for (const b of alexImports(now)) expect(txs.filter((t) => t.batch === b.label).length, b.label).toBeGreaterThan(0);
      const payments = txs.filter((t) => t.ruleName).map((t) => `${t.ruleName}|${t.date.getTime()}`);
      expect(new Set(payments).size).toBe(payments.length);
    }
  });

  it('has skipped a good few things', () => {
    expect(alexWishlist(days[0]).filter((w) => w.status === 'skipped').length).toBeGreaterThanOrEqual(7);
  });

  it('leaves exactly CloudNest and FlixBox for the detector to find', () => {
    for (const now of days) {
      const txs = buildAlexTransactions(now);
      const charges = txs
        .filter((t) => t.type === 'expense' && t.date.getTime() >= Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6, 1))
        .map((t, i) => ({ id: String(i), key: merchantKey(t.merchant ?? ''), name: t.merchant ?? '', amount: t.amount, date: t.date, categoryId: t.cat, category: t.cat }));
      const tracked = new Set([...alexRules(now).flatMap((r) => [r.merchant, r.name]), ...txs.filter((t) => t.ruleName).map((t) => t.merchant!)].map(merchantKey));
      const found = detectSubscriptions(charges, tracked, now);
      expect(found.map((s) => s.name).sort(), now.toISOString()).toEqual(['CloudNest', 'FlixBox']);
    }
  });
});

describe('demo answers', () => {
  it('fills known placeholders only', () => {
    expect(fill('{price} and {nope} and {toString}', { price: '€119' })).toBe('€119 and {nope} and {toString}');
  });

  const facts: RoastFacts = {
    month: '2026-12', currency: 'EUR', total: 270, income: 384, previousTotal: 333,
    categories: [{ name: 'Food Delivery', total: 53, changeVsLastMonth: 3 }], deliveries: 5,
    topMerchants: [], biggest: { what: 'Hoodie', amount: 18.9 }, overBudget: [{ category: 'Food Delivery', over: 12.7 }], goals: [{ name: 'Laptop', percent: 42 }],
  };

  it('roasts with 3 to 5 lines from the real totals', () => {
    for (const mode of ['gentle', 'brutal'] as const) {
      const r = demoRoast(facts, mode);
      expect(r.lines.length).toBeGreaterThanOrEqual(3);
      expect(r.lines.length).toBeLessThanOrEqual(5);
      expect(r.lines.join(' ')).toContain('5 food deliveries');
      expect(r.verdict).toContain('€114');
    }
  });

  it('copes with an empty-handed month', () => {
    const r = demoRoast({ ...facts, total: 10, income: 0, previousTotal: 0, categories: [], deliveries: 0, biggest: null, overBudget: [], goals: [] }, 'gentle');
    expect(r.lines).toHaveLength(3);
    expect(r.verdict).toContain('more than came in');
  });
});

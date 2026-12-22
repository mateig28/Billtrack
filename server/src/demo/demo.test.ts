import { describe, expect, it } from 'vitest';
import { ALEX_RULES, buildAlexTransactions } from './alex';
import { detectSubscriptions } from '../engine/subscriptions';
import { merchantKey } from '../import/normalize';
import { fill } from './fill';
import { demoRoast } from './roast';
import type { RoastFacts } from '../engine/roast';

describe('demo persona', () => {
  // Whatever day someone taps "Try the demo", the story has to hold.
  const days = Array.from({ length: 80 }, (_, i) => new Date(Date.UTC(2026, 11, 22 + i, 12)));
  const deposits = 380 + 150;

  it('never runs out of money', () => {
    for (const now of days) {
      const balance = buildAlexTransactions(now).reduce((s, t) => s + (t.type === 'income' ? Number(t.amount) : -Number(t.amount)), -deposits);
      expect(balance, now.toISOString()).toBeGreaterThan(100);
    }
  });

  it('leaves exactly CloudNest and FlixBox for the detector to find', () => {
    for (const now of days) {
      const txs = buildAlexTransactions(now);
      const charges = txs
        .filter((t) => t.type === 'expense')
        .map((t, i) => ({ id: String(i), key: merchantKey(t.merchant ?? ''), name: t.merchant ?? '', amount: Number(t.amount), date: t.date as Date, categoryId: t.cat, category: t.cat }));
      const tracked = new Set([...ALEX_RULES.flatMap((r) => [r.merchant, r.name]), ...txs.filter((t) => t.ruleName).map((t) => t.merchant!)].map(merchantKey));
      expect(detectSubscriptions(charges, tracked, now).map((s) => s.name).sort(), now.toISOString()).toEqual(['CloudNest', 'FlixBox']);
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

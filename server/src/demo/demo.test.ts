import { describe, expect, it } from 'vitest';
import { fill } from './fill';
import { demoRoast } from './roast';
import type { RoastFacts } from '../engine/roast';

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

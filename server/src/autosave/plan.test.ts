import { describe, expect, it } from 'vitest';
import { CONFIG_SCHEMAS, decide, planRuns, planSetAsides, preview, roundUpDifference, sweepAmount, type PlanRule, type PlanTx } from './plan';

const day = (s: string) => new Date(`${s}T12:00:00Z`);
const now = day('2026-12-25'); // a Friday
const tx = (id: string, type: 'income' | 'expense', amount: number, date: string, extra: Partial<PlanTx> = {}): PlanTx => ({
  id, type, amount, date: day(date), categoryId: 'food', recurring: false, ...extra,
});
const rule = (type: PlanRule['type'], config: PlanRule['config'], created = '2026-12-01'): PlanRule => ({ type, config, createdAt: day(created) });

describe('payday rules', () => {
  const txs = [
    tx('pay', 'income', 800, '2026-12-10'),
    tx('small', 'income', 20, '2026-12-11'),
    tx('repeat', 'income', 50, '2026-12-12', { recurring: true }),
    tx('refund', 'income', 900, '2026-12-13', { refund: true }),
    tx('before', 'income', 800, '2026-11-30'),
    tx('future', 'income', 800, '2026-12-30'),
  ];
  it('takes a percentage of real income since the rule was made', () => {
    const found = planRuns(rule('payday_percent', { percent: 10, minIncome: 100 }), txs, now);
    expect(found.map((c) => [c.periodKey, c.amount])).toEqual([['tx:pay', 80], ['tx:repeat', 5]]);
  });
  it('adds a fixed amount once per payday', () => {
    const found = planRuns(rule('payday_fixed', { amount: 25, minIncome: 100 }), [...txs, tx('again', 'income', 300, '2026-12-10')], now);
    expect(found.map((c) => [c.periodKey, c.amount])).toEqual([['day:2026-12-10', 25], ['day:2026-12-12', 25]]);
  });
  it('starts again from a resume date', () => {
    expect(planRuns(rule('payday_fixed', { amount: 25, since: '2026-12-11' }), txs, now).map((c) => c.periodKey)).toEqual(['day:2026-12-12']);
  });
});

describe('round-ups', () => {
  it('works out the difference in cents', () => {
    expect(roundUpDifference(3.4, 1)).toBe(0.6);
    expect(roundUpDifference(3.4, 2)).toBe(0.6);
    expect(roundUpDifference(3.4, 5)).toBe(1.6);
    expect(roundUpDifference(5, 5)).toBe(0);
    expect(roundUpDifference(0.1 + 0.2, 1)).toBe(0.7);
  });
  const txs = [tx('a', 'expense', 3.4, '2026-12-20'), tx('b', 'expense', 7.25, '2026-12-20'), tx('c', 'expense', 1.5, '2026-12-21'), tx('d', 'expense', 2.5, '2026-12-25')];
  it('adds up finished days only', () => {
    const found = planRuns(rule('roundup', { to: 1, every: 'day' }), txs, now);
    expect(found.map((c) => [c.periodKey, c.amount])).toEqual([['d:2026-12-20', 1.35], ['d:2026-12-21', 0.5]]);
  });
  it('adds up finished weeks only', () => {
    const found = planRuns(rule('roundup', { to: 1, every: 'week' }), txs, now);
    expect(found.map((c) => [c.periodKey, c.amount])).toEqual([['w:2026-12-14', 1.35]]);
  });
});

describe('guilty-pleasure tax', () => {
  const txs = [tx('a', 'expense', 20, '2026-12-20'), tx('b', 'expense', 9.99, '2026-12-21'), tx('c', 'expense', 50, '2026-12-22', { categoryId: 'rent' })];
  it('charges chosen categories only', () => {
    expect(planRuns(rule('guilty_tax', { categoryIds: ['food'], mode: 'fixed', value: 1 }), txs, now).map((c) => c.amount)).toEqual([1, 1]);
    expect(planRuns(rule('guilty_tax', { categoryIds: ['food'], mode: 'percent', value: 10 }), txs, now).map((c) => c.amount)).toEqual([2, 0.99]);
  });
});

describe('month-end sweep', () => {
  const sweep = rule('sweep', { keep: 100 });
  it('runs on the last day, or just after if that was missed', () => {
    expect(planRuns(sweep, [], now)).toEqual([]);
    expect(planRuns(sweep, [], day('2026-12-31')).map((c) => c.periodKey)).toEqual(['m:2026-12']);
    expect(planRuns(sweep, [], day('2027-01-02')).map((c) => c.periodKey)).toEqual(['m:2026-12']);
  });
  it('ignores months that ended before the rule existed', () => {
    expect(planRuns(rule('sweep', { keep: 0 }, '2027-01-01'), [], day('2027-01-02'))).toEqual([]);
  });
  it('never takes the buffer or money owed to bills', () => {
    expect(sweepAmount(1000, 600, 150, 0)).toBe(600);
    expect(sweepAmount(1000, 600, 150, 300)).toBe(450);
    expect(sweepAmount(200, 50, 150, 0)).toBe(50);
    expect(sweepAmount(100, 0, 150, 0)).toBe(0);
  });
});

describe('cap and safety buffer', () => {
  it('trims to the cap, then refuses to cross the buffer', () => {
    expect(decide(30, null, 500)).toEqual({ status: 'applied', amount: 30, note: null });
    expect(decide(30, 12, 500)).toEqual({ status: 'applied', amount: 12, note: 'Trimmed to your monthly cap' });
    expect(decide(30, 0, 500).note).toBe('Monthly cap reached');
    expect(decide(30, null, 29).status).toBe('skipped');
    expect(decide(30, null, -10).status).toBe('skipped');
  });
});

it('previews a month, capped', () => {
  const txs = [tx('a', 'expense', 3.4, '2026-11-02'), tx('b', 'expense', 7.25, '2026-11-20')];
  expect(preview('roundup', { to: 5, every: 'week' }, null, txs)).toEqual({ amount: 4.35, count: 2 });
  expect(preview('roundup', { to: 5, every: 'week' }, 3, txs).amount).toBe(3);
});

it('schedules set-asides for coming paydays within each month’s cap', () => {
  const incomes = ['2026-12-28', '2027-01-04', '2027-01-11'].map((d) => ({ id: 'job', date: day(d), amount: 400 }));
  const out = planSetAsides([{ type: 'payday_percent', config: { percent: 10 }, capMonthly: 60, name: 'Auto-save → Laptop', usedThisMonth: 50 }], incomes, now);
  expect(out.map((s) => [s.date.toISOString().slice(0, 10), s.amount])).toEqual([['2026-12-28', 10], ['2027-01-04', 40], ['2027-01-11', 20]]);
});

it('refuses settings that make no sense', () => {
  expect(CONFIG_SCHEMAS.payday_percent.safeParse({ percent: 95 }).success).toBe(false);
  expect(CONFIG_SCHEMAS.roundup.safeParse({ to: 3, every: 'day' }).success).toBe(false);
  expect(CONFIG_SCHEMAS.guilty_tax.safeParse({ categoryIds: [], mode: 'fixed', value: 1 }).success).toBe(false);
  expect(CONFIG_SCHEMAS.guilty_tax.safeParse({ categoryIds: ['a'], mode: 'percent', value: 150 }).success).toBe(false);
});

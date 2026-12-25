import { describe, expect, it } from 'vitest';
import { buildDays, heatLevels, openDues, type CalendarInput, type TxnInput } from './aggregate';

const d = (s: string) => new Date(`${s}T12:00:00Z`);
const base: CalendarInput = {
  from: d('2026-12-01'),
  to: d('2026-12-31'),
  today: d('2026-12-15'),
  transactions: [],
  expected: [],
  debts: [],
  challenges: [],
  saves: [],
  balances: new Map(),
  buffer: 100,
  payday: null,
};
const txn = (over: Partial<TxnInput>): TxnInput => ({ id: 't', type: 'expense', amount: 10, date: d('2026-12-10'), title: 'x', isPending: false, recurring: false, shared: false, ...over });
const day = (input: Partial<CalendarInput>, date: string) => buildDays({ ...base, ...input }).find((x) => x.date === date)!;

describe('buildDays', () => {
  it('returns every day of the range, empty when there is nothing', () => {
    const days = buildDays(base);
    expect(days).toHaveLength(31);
    expect(days.every((x) => !x.items.length && x.net === 0 && x.heat === 0)).toBe(true);
  });

  it('nets income and spending only, never transfers', () => {
    const r = day(
      { transactions: [txn({ type: 'income', amount: 100 }), txn({ amount: 30.1 }), txn({ type: 'transfer_out', amount: 50 }), txn({ type: 'transfer_in', amount: 7 })] },
      '2026-12-10',
    );
    expect(r.net).toBe(69.9);
    expect(r.spend).toBe(30.1);
    expect(r.items).toHaveLength(4);
    expect(r.markers).toEqual(['income', 'expense']);
  });

  it('leaves a missed plan out of the numbers but counts one still ahead', () => {
    const past = day({ transactions: [txn({ isPending: true })] }, '2026-12-10');
    expect([past.spend, past.items[0].status]).toEqual([0, 'planned']);
    expect(day({ transactions: [txn({ isPending: true, date: d('2026-12-20') })] }, '2026-12-20').spend).toBe(10);
  });

  it('adds repeating money still to come, with the forecast balance and its tint', () => {
    const input = {
      expected: [{ ruleId: 'r', type: 'expense', title: 'Rent', amount: 400, date: d('2026-12-20') }],
      balances: new Map([['2026-12-20', 50], ['2026-12-21', -5], ['2026-12-10', 1]]),
    };
    expect(day(input, '2026-12-20')).toMatchObject({ net: -400, balance: 50, alert: 'low', markers: ['bill'] });
    expect(day(input, '2026-12-21').alert).toBe('negative');
    expect(day(input, '2026-12-10').balance).toBeUndefined();
  });

  it('marks payday ahead, and in the past only when money arrived', () => {
    expect(day({ payday: 25 }, '2026-12-25').markers).toEqual(['payday']);
    expect(day({ payday: 10 }, '2026-12-10').markers).toEqual([]);
    expect(day({ payday: 10, transactions: [txn({ type: 'income' })] }, '2026-12-10').markers).toContain('payday');
    expect(day({ payday: 31, from: d('2027-02-01'), to: d('2027-02-28') }, '2027-02-28').markers).toEqual(['payday']);
  });

  it('shows debts on their due date, overdue once it has passed', () => {
    const debt = { id: 'a', owedToMe: false, name: 'Sam', reason: 'Pizza', amount: 20, paid: 5, forgiven: 0, dueDate: d('2026-12-10'), installments: null, currency: 'EUR' };
    const r = day({ debts: [debt] }, '2026-12-10');
    expect(r.items[0]).toMatchObject({ title: 'You owe Sam', amount: 15, status: 'overdue', flow: 'out' });
    expect(r.net).toBe(0);
  });

  it('numbers challenge days and flags the last one', () => {
    const challenges = [{ id: 'c', title: 'No takeaway', startDate: d('2026-12-14'), endDate: d('2026-12-16') }];
    expect(day({ challenges }, '2026-12-15').items[0].detail).toBe('Day 2 of 3');
    expect(day({ challenges }, '2026-12-16').items[0].detail).toBe('Challenge ends');
    expect(day({ challenges }, '2026-12-17').items).toHaveLength(0);
  });

  it('lists auto-saves without counting them as spending', () => {
    const r = day({ saves: [{ id: 's', title: 'Trip', amount: 25, date: d('2026-12-18'), done: false }] }, '2026-12-18');
    expect([r.spend, r.net, r.markers]).toEqual([0, 0, ['autosave']]);
  });
});

describe('openDues', () => {
  const parts = [
    { amount: 10, dueDate: '2026-12-01' },
    { amount: 10, dueDate: '2027-01-01' },
    { amount: 10, dueDate: '2027-02-01' },
  ];
  it('skips the parts already covered and splits a half-paid one', () => {
    expect(openDues({ amount: 30, paid: 15, forgiven: 0, dueDate: null, installments: parts })).toEqual([
      { date: '2027-01-01', amount: 5, part: 'part 2 of 3' },
      { date: '2027-02-01', amount: 10, part: 'part 3 of 3' },
    ]);
  });
  it('is empty when paid off or undated', () => {
    expect(openDues({ amount: 30, paid: 30, forgiven: 0, dueDate: d('2026-12-01'), installments: null })).toEqual([]);
    expect(openDues({ amount: 30, paid: 0, forgiven: 0, dueDate: null, installments: null })).toEqual([]);
  });
});

describe('heatLevels', () => {
  it('scales against the busier days and ignores quiet ones', () => {
    expect(heatLevels([0, 5, 10, 20, 20, 20, 20, 20, 20, 20, 900])).toEqual([0, 1, 2, 4, 4, 4, 4, 4, 4, 4, 4]);
    expect(heatLevels([0, 0])).toEqual([0, 0]);
  });
});

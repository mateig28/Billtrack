import { describe, expect, it } from 'vitest';
import { allocatePayment, debtStatus, netByParty, nextDue, planInstallments, remaining, simplifyDebts, splitAmount, standings, type SplitInput } from './shared';

const split = (input: Partial<SplitInput> & Pick<SplitInput, 'method' | 'total'>) => splitAmount({ parties: ['a', 'b', 'c'], payer: 'a', ...input });
const sum = (r: Record<string, number>) => Math.round(Object.values(r).reduce((s, n) => s + n, 0) * 100) / 100;
const debt = (id: string, debtor: string, creditor: string, amount: number, extra = {}) => ({ id, debtor, creditor, amount, paid: 0, forgiven: 0, dueDate: null, createdAt: new Date(2026, 0, Number(id.slice(1))), ...extra });

describe('splitAmount', () => {
  it('splits equally, the payer taking the odd cent', () => {
    expect(split({ method: 'equal', total: 10 })).toEqual({ a: 3.34, b: 3.33, c: 3.33 });
    expect(split({ method: 'equal', total: 10, payer: 'b' })).toEqual({ a: 3.33, b: 3.34, c: 3.33 });
  });
  it('takes exact amounts only when they add up', () => {
    expect(split({ method: 'exact', total: 10, values: { a: 5, b: 3, c: 2 } })).toEqual({ a: 5, b: 3, c: 2 });
    expect(() => split({ method: 'exact', total: 10, values: { a: 5, b: 3, c: 1 } })).toThrow(/add up/);
  });
  it('splits by percentage and by shares', () => {
    expect(split({ method: 'percent', total: 80, values: { a: 50, b: 25, c: 25 } })).toEqual({ a: 40, b: 20, c: 20 });
    expect(() => split({ method: 'percent', total: 80, values: { a: 50, b: 25, c: 20 } })).toThrow(/100/);
    expect(sum(split({ method: 'shares', total: 100, values: { a: 2, b: 1, c: 1 } }))).toBe(100);
  });
  it('spreads tip over items in proportion', () => {
    const r = split({ method: 'items', total: 33, items: [{ name: 'Pizza', amount: 20, parties: ['a', 'b'] }, { name: 'Wine', amount: 10, parties: ['c'] }] });
    expect(r).toEqual({ a: 11, b: 11, c: 11 });
    expect(() => split({ method: 'items', total: 10, items: [{ name: 'Tea', amount: 2, parties: [] }] })).toThrow(/Tea/);
  });
  it('always adds up', () => {
    for (const total of [0.01, 1, 9.99, 100.01, 1234.56]) expect(sum(split({ method: 'equal', total }))).toBe(total);
  });
});

describe('debts', () => {
  it('knows its status', () => {
    const now = new Date('2026-12-25T12:00:00Z');
    expect(debtStatus(debt('d1', 'a', 'b', 10), now)).toBe('open');
    expect(debtStatus(debt('d1', 'a', 'b', 10, { paid: 4 }), now)).toBe('partial');
    expect(debtStatus(debt('d1', 'a', 'b', 10, { dueDate: new Date('2026-12-22T12:00:00Z') }), now)).toBe('overdue');
    expect(debtStatus(debt('d1', 'a', 'b', 10, { paid: 10 }), now)).toBe('paid');
    expect(debtStatus(debt('d1', 'a', 'b', 10, { paid: 4, forgiven: 6 }), now)).toBe('forgiven');
    expect(remaining({ amount: 0.3, paid: 0.1, forgiven: 0.2 })).toBe(0);
  });
  it('follows installments', () => {
    const installments = planInstallments(150, 3, new Date('2026-10-31T12:00:00Z'));
    expect(installments.map((i) => i.dueDate)).toEqual(['2026-10-31', '2026-11-30', '2026-12-31']);
    expect(nextDue(debt('d1', 'a', 'b', 150, { paid: 70, installments }))).toEqual({ date: '2026-11-30', amount: 30 });
  });
  it('nets and simplifies', () => {
    const debts = [debt('d1', 'b', 'a', 30), debt('d2', 'a', 'b', 10), debt('d3', 'c', 'b', 20)];
    expect(netByParty(debts, 'a')).toEqual({ b: 20 });
    expect(simplifyDebts(standings(debts))).toEqual([{ from: 'c', to: 'a', amount: 20 }]);
  });
  it('allocates payments oldest first and offsets on a full settle', () => {
    const debts = [debt('d1', 'b', 'a', 30), debt('d2', 'b', 'a', 20), debt('d3', 'a', 'b', 10)];
    expect(allocatePayment(debts, 'b', 'a', 35)).toEqual([{ debtId: 'd1', amount: 30 }, { debtId: 'd2', amount: 5 }]);
    expect(allocatePayment(debts, 'b', 'a', 40)).toEqual([{ debtId: 'd3', amount: 10 }, { debtId: 'd1', amount: 30 }, { debtId: 'd2', amount: 20 }]);
    expect(() => allocatePayment(debts, 'b', 'a', 51)).toThrow(/more than/);
  });
});

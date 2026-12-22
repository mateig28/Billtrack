import { describe, expect, it } from 'vitest';
import { buildMonthlyStats, comparePaths, goalEta, monthsToReach, projectSavings, typicalMonth, type MoneyRow } from './math';

const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12));
const now = day(2026, 12, 23);

describe('projectSavings', () => {
  it('adds contributions with no growth', () => {
    const p = projectSavings({ monthly: 100, years: 2, annualReturn: 0, startBalance: 50 });
    expect(p.map((x) => x.total)).toEqual([50, 1250, 2450]);
    expect(p[2].growth).toBe(0);
  });
  it('compounds monthly', () => {
    const [, one] = projectSavings({ monthly: 0, years: 1, annualReturn: 0.12, startBalance: 100 });
    expect(one.total).toBeCloseTo(112.68, 2);
    expect(one.growth).toBeCloseTo(12.68, 2);
  });
  it('never goes below zero', () => {
    const p = projectSavings({ monthly: -100, years: 1, annualReturn: 0.02, startBalance: 300 });
    expect(p[1].total).toBe(0);
    expect(p[1].contributed).toBe(0);
  });
});

describe('comparePaths', () => {
  it('upgraded beats current by at least what was trimmed', () => {
    const { current, upgraded } = comparePaths({ startBalance: 500, monthlyNet: 100, trim: 30, years: 8, annualReturn: 0.05 });
    expect(upgraded.at(-1)!.total - current.at(-1)!.total).toBeGreaterThan(30 * 96);
  });
  it('trimming covers a monthly shortfall first', () => {
    const { current, upgraded } = comparePaths({ startBalance: 0, monthlyNet: -20, trim: 50, years: 1, annualReturn: 0 });
    expect(current.at(-1)!.total).toBe(0);
    expect(upgraded.at(-1)!.total).toBe(360);
  });
});

describe('goals', () => {
  it('counts months to a target', () => {
    expect(monthsToReach(900, 380, 100)).toBe(6);
    expect(monthsToReach(900, 900, 0)).toBe(0);
    expect(monthsToReach(900, 0, 0)).toBeNull();
  });
  it('gives a date', () => {
    expect(goalEta({ targetAmount: 300, saved: 100 }, 100, now)!.date.toISOString().slice(0, 7)).toBe('2027-02');
  });
});

describe('monthly stats', () => {
  const rows: MoneyRow[] = [
    { date: day(2026, 10, 1), type: 'income', amount: 400, category: 'Family Support' },
    { date: day(2026, 10, 5), type: 'expense', amount: 100, category: 'Eating Out' },
    { date: day(2026, 11, 1), type: 'income', amount: 500, category: 'Family Support' },
    { date: day(2026, 11, 5), type: 'expense', amount: 300, category: 'Eating Out' },
    { date: day(2026, 12, 2), type: 'expense', amount: 999, category: 'Travel' },
  ];
  it('averages full months only', () => {
    const t = typicalMonth(buildMonthlyStats(rows, 6, now));
    expect(t).toMatchObject({ income: 450, expenses: 200, net: 250, monthsUsed: 2, estimate: false });
    expect(t.byCategory['Eating Out']).toBe(200);
    expect(t.byCategory.Travel).toBeUndefined();
  });
  it('falls back to this month and the declared income for new users', () => {
    const t = typicalMonth(buildMonthlyStats(rows.slice(-1), 6, now), 1200);
    expect(t).toMatchObject({ income: 1200, expenses: 999, estimate: true, monthsUsed: 0 });
  });
});

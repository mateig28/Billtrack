import { describe, expect, it } from 'vitest';
import { monthlyAmount, nextOccurrence, occurrencesUntil } from './engine';
import { monthRange, utcNoon } from '../lib/dates';

const day = (y: number, m: number, d: number) => utcNoon(y, m - 1, d);
const ymd = (dates: Date[]) => dates.map((d) => d.toISOString().slice(0, 10));
const rule = { frequency: 'monthly', interval: 1, endDate: null };

describe('recurring dates', () => {
  it('keeps the 31st through short months', () => {
    expect(ymd(occurrencesUntil({ ...rule, nextDate: day(2027, 1, 31), anchorDay: 31 }, day(2027, 5, 31)))).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  });
  it('goes back to the 31st even when the next date is stored as 28 February', () => {
    expect(ymd(occurrencesUntil({ ...rule, nextDate: day(2027, 2, 28), anchorDay: 31 }, day(2027, 3, 31)))).toEqual(['2027-02-28', '2027-03-31']);
  });
  it('keeps 29 February for yearly rules', () => {
    expect(ymd([nextOccurrence(day(2028, 2, 29), 'yearly', 1, 29), nextOccurrence(day(2031, 2, 28), 'yearly', 1, 29)])).toEqual(['2029-02-28', '2032-02-29']);
  });
  it('steps weeks across a clock change and stops at the end date', () => {
    expect(ymd(occurrencesUntil({ ...rule, frequency: 'weekly', nextDate: day(2027, 3, 24), endDate: day(2027, 4, 1) }, day(2027, 6, 1)))).toEqual(['2027-03-24', '2027-03-31']);
  });
  it('gives monthly equivalents', () => {
    expect(monthlyAmount({ amount: 120, frequency: 'yearly', interval: 1 })).toBe(10);
    expect(monthlyAmount({ amount: 30, frequency: 'monthly', interval: 3 })).toBe(10);
  });
});

it('month ranges roll over years', () => {
  expect(monthRange(2026, 12).lt.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  expect(monthRange(2027, -1).gte.toISOString()).toBe('2026-11-01T00:00:00.000Z');
});

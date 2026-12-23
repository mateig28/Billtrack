import { describe, expect, it } from 'vitest';
import { amountField, dateField, pageQuery } from './fields';
import { money } from './money';

describe('shared request fields', () => {
  it('caps a page instead of ignoring a big limit', () => {
    expect(pageQuery.parse({ limit: '2000' })).toEqual({ page: 1, limit: 1000 });
    expect(pageQuery.parse({ limit: 'lots', page: '-3' })).toEqual({ page: 1, limit: 20 });
  });

  it('only takes real dates and sane amounts', () => {
    expect(dateField().parse('2026-02-28').toISOString()).toBe('2026-02-28T12:00:00.000Z');
    expect(dateField().safeParse('2026-02-31').success).toBe(false);
    expect(amountField().parse(12.345)).toBe(12.35);
    expect(amountField().safeParse(0).success).toBe(false);
  });
});

describe('money', () => {
  it('follows the currency and never shows minus zero', () => {
    expect(money(1500, 'JPY')).toBe('¥1,500');
    expect(money(12.5, 'EUR')).toBe('€12.50');
    expect(money(-0.001, 'EUR')).toBe('€0');
  });
});

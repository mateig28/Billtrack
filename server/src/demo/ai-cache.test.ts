import { describe, expect, it, vi } from 'vitest';

vi.mock('../ai/generate', () => ({ aiObject: vi.fn() }));
vi.mock('../ai/cache', () => ({ cacheKey: vi.fn(), getCached: vi.fn(), setCached: vi.fn() }));
const { fillTemplate, isTemplate } = await import('./ai-cache');

const p = { total: { value: '€270', meaning: 'spent' } };

describe('demo answer templates', () => {
  it('accepts only known placeholders and no typed numbers', () => {
    expect(isTemplate('You spent {total}. Bold.', p)).toBe(true);
    expect(isTemplate('You spent {totl}.', p)).toBe(false);
    expect(isTemplate('You spent {total}, up 12%.', p)).toBe(false);
    expect(isTemplate('That is €{total}.', p)).toBe(false);
    expect(isTemplate('A {toString} trick', p)).toBe(false);
  });
  it('fills every string', () => {
    expect(fillTemplate({ a: '{total}', b: ['is {total}'] }, p)).toEqual({ a: '€270', b: ['is €270'] });
  });
});

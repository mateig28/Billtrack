import { describe, expect, it } from 'vitest';
import { mergePreferences, readPreferences } from '../lib/preferences';
import { categoryEnabled, costKeysFor, DEFAULT_LAYOUT, HOME_CARDS, homeLayoutFor, incomeKeysFor, perMonth, STRUGGLES, suggestBudgets } from './personalize';

describe('Home from the answers', () => {
  it('falls back to the usual order when everything was skipped', () => {
    expect(homeLayoutFor({ struggles: [], logging: null })).toEqual(DEFAULT_LAYOUT);
  });
  it('puts the card for each struggle first, in the order they were picked', () => {
    expect(homeLayoutFor({ struggles: ['impulse', 'payday'], logging: 'snap' }).slice(0, 4)).toEqual(['guard', 'safe', 'ask', 'log']);
    expect(homeLayoutFor({ struggles: ['pointless'], logging: null }).slice(0, 2)).toEqual(['ask', 'goals']);
  });
  it('never repeats or loses a card', () => {
    for (const a of STRUGGLES)
      for (const b of STRUGGLES) {
        const layout = homeLayoutFor({ struggles: a === b ? [a] : [a, b], logging: 'mix' });
        expect(new Set(layout).size).toBe(layout.length);
        for (const card of DEFAULT_LAYOUT) expect(layout).toContain(card);
        for (const card of layout) expect(HOME_CARDS).toContain(card);
      }
  });
});

describe('suggestions', () => {
  it('suggests round budgets for the problem categories only, and none without an income', () => {
    expect(suggestBudgets(['food'], 850)).toEqual([{ category: 'Eating Out', amount: 70 }, { category: 'Food Delivery', amount: 45 }]);
    expect(suggestBudgets(['food', 'payday'], 850).filter((b) => b.category === 'Eating Out')).toHaveLength(1);
    expect(suggestBudgets(['food'], 0)).toEqual([]);
    expect(suggestBudgets(['tracking'], 850)).toEqual([]);
  });
  it('leads with the money sources and bills that fit', () => {
    expect(incomeKeysFor(['full_time'], 'own').suggested).toEqual(['full_time']);
    expect(costKeysFor('shared').suggested).toContain('rent');
    expect(costKeysFor('family').suggested).not.toContain('rent');
    for (const l of [null, 'family', 'dorm', 'own'] as const) expect(new Set([...costKeysFor(l).suggested, ...costKeysFor(l).rest]).size).toBe(9);
  });
  it('only offers the job categories that fit', () => {
    const p = { situation: ['student' as const], sources: [], living: null };
    expect(categoryEnabled('Scholarship', p)).toBe(true);
    expect(categoryEnabled('Full-time Job', p)).toBe(false);
    expect(categoryEnabled('Gifts', p)).toBe(true);
    expect(categoryEnabled('Full-time Job', null)).toBe(true);
  });
  it('turns weekly money into monthly money', () => {
    expect(perMonth({ amount: 120, frequency: 'weekly' })).toBeCloseTo(520);
    expect(perMonth({ amount: 120, frequency: 'biweekly' })).toBeCloseTo(260);
  });
});

describe('stored preferences', () => {
  it('survives nonsense in the column', () => {
    expect(readPreferences(null)).toBeNull();
    expect(readPreferences({ struggles: 'lots' })).toBeNull();
    expect(readPreferences({ tone: 'brutal' })?.homeLayout).toEqual(DEFAULT_LAYOUT);
  });
  it('keeps earlier answers when only some are sent again', () => {
    const first = mergePreferences(null, { struggles: ['impulse'], tone: 'brutal', completedAt: 'x' });
    const again = mergePreferences(first, { tone: 'gentle' });
    expect(again.struggles).toEqual(['impulse']);
    expect(again.homeLayout[0]).toBe('guard');
  });
});

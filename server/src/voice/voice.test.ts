import { describe, expect, it } from 'vitest';
import { parseSimple } from './simple';
import { resolveName } from './names';
import { nextWeekday, resolveToday, validDay } from './dates';
import { toDraft } from './draft';
import { sampleDrafts } from '../demo/voice';
import type { KnownPerson } from './types';

const today = '2026-12-25'; // a Friday
const parse = (t: string, knownNames: string[] = []) => parseSimple(t, { today, knownNames });

describe('parseSimple', () => {
  it('splits a bill with named people', () => {
    expect(parse('12 euro pizza with Mara and Leo, I paid')).toMatchObject([{ kind: 'split', amount: 12, title: 'Pizza', people: ['Mara', 'Leo'], payer: 'me', category: 'Eating Out' }]);
  });
  it('reads two expenses', () => {
    expect(parse('Coffee 3.50 and bus ticket 2')).toMatchObject([
      { kind: 'expense', amount: 3.5, title: 'Coffee', category: 'Eating Out' },
      { kind: 'expense', amount: 2, title: 'Bus ticket', category: 'Transport' },
    ]);
  });
  it('reads income', () => {
    expect(parse('Got 450 from my shift')).toMatchObject([{ kind: 'income', amount: 450, title: 'Shift', category: 'Part-time Job' }]);
  });
  it('reads an IOU with a deadline', () => {
    expect(parse('Leo owes me 20 for the concert, by Friday')).toMatchObject([{ kind: 'iou', amount: 20, direction: 'owes_me', people: ['Leo'], title: 'Concert', dueDate: '2027-01-01' }]);
  });
  it('handles decimal commas, thousands, currencies and yesterday', () => {
    expect(parse('lunch €7,80 yesterday')).toMatchObject([{ amount: 7.8, title: 'Lunch', date: '2026-12-24' }]);
    expect(parse('rent 1,050 in cash')).toMatchObject([{ amount: 1050, paymentMethod: 'cash' }]);
    expect(parse('2 coffees 7 euros')[0].amount).toBe(7);
  });
  it('reads lending and who else paid', () => {
    expect(parse('I borrowed 15 from Mara')).toMatchObject([{ kind: 'iou', direction: 'i_owe', lentNow: true, people: ['Mara'] }]);
    expect(parse('dinner 30 with leo, Leo paid', ['Leo Brandt'])).toMatchObject([{ kind: 'split', payer: 'Leo', people: ['leo'] }]);
  });
  it('does not invent people or money', () => {
    expect(parse('tea with milk 3')).toMatchObject([{ kind: 'expense', people: [] }]);
    expect(parse('hello there')).toEqual([]);
  });
});

const person = (party: string, name: string, handle: string | null = null): KnownPerson => ({ party, name, handle, isGuest: party.startsWith('g:') });
const people = [person('u1', 'Mara Ionescu', 'mara.io~x1y2'), person('u2', 'Leo Brandt', 'leo.b~x1y2'), person('u3', 'Ioana Pop'), person('g:1', 'Alex M'), person('u4', 'Alex Kim'), person('g:2', 'Dad')];

describe('resolveName', () => {
  it('matches first names, handles without their suffix, accents and small typos', () => {
    for (const said of ['Mara', 'mara.io', 'Mără', 'Maara', 'mar']) expect(resolveName(said, people).ref).toEqual({ party: 'u1' });
    expect(resolveName('leo.b', people).ref).toEqual({ party: 'u2' });
    expect(resolveName('dad', people).ref).toEqual({ party: 'g:2' });
  });
  it('asks when two fit and says when nobody does', () => {
    expect(resolveName('Alex', people)).toMatchObject({ status: 'ambiguous', ref: null, candidates: ['g:1', 'u4'] });
    expect(resolveName('Zed', people)).toMatchObject({ status: 'unknown', ref: null });
  });
});

describe('dates and drafts', () => {
  it('resolves weekdays and refuses odd client dates', () => {
    expect(nextWeekday(today, 6)).toBe('2026-12-26');
    expect(resolveToday('2020-01-01', new Date('2026-12-25T10:00:00Z'))).toBe(today);
    expect(resolveToday('2026-12-26', new Date('2026-12-25T23:30:00Z'))).toBe('2026-12-26');
    expect(validDay('2026-02-31')).toBeNull();
  });
  const categories = [{ id: 'c1', name: 'Eating Out', type: 'expense' }, { id: 'c2', name: 'Other', type: 'expense' }];
  it('keeps a friend as payer and prefers a remembered category', () => {
    const [item] = parse('pizza 12 with Mara, Mara paid');
    expect(toDraft(item, { today, categories, people, rules: new Map([['pizza', 'c2']]) })).toMatchObject({ payer: 0, includeMe: true, categoryId: 'c2' });
  });
  it('uses the demo flatmates in the sample, or their names as guests', () => {
    expect(sampleDrafts(today, categories, people)[0].people.map((p) => p.ref)).toEqual([{ party: 'u1' }, { party: 'u2' }]);
    expect(sampleDrafts(today, categories, [])[0].people.map((p) => p.ref)).toEqual([{ guestName: 'Mara' }, { guestName: 'Leo' }]);
  });
});

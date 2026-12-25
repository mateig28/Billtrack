import { describe, expect, it, vi } from 'vitest';
import { comparisonRanges } from '../lib/dates';
import { assembleReport, type RawReport } from './data';
import { noteFacts, templateNote } from './note';
import { renderReport } from './render';

vi.mock('../db', () => ({ prisma: {} }));

// A made-up month. Nobody here is real.
const day = (iso: string) => new Date(`${iso}T12:00:00Z`);
const flow = (type: string, categoryId: string, amount: number) => ({ type, categoryId, _sum: { amount } });

function sampleRaw(overrides: Partial<RawReport> = {}): RawReport {
  return {
    userKey: 'me',
    period: { month: 11, year: 2026 },
    today: day('2026-12-25'),
    user: { displayName: 'Ștefan Țăranu', currency: 'EUR' },
    firstDate: day('2025-05-01'),
    flows: [
      [flow('income', 'sal', 900), flow('income', 'gift', 100), flow('expense', 'rent', 320), flow('expense', 'food', 180.5), flow('expense', 'fun', 60), flow('transfer_out', 'oth', 500), flow('transfer_in', 'oth', 40)],
      [flow('income', 'sal', 850), flow('expense', 'rent', 320), flow('expense', 'food', 240)],
      [flow('income', 'sal', 700), flow('expense', 'rent', 300), flow('expense', 'travel', 90)],
    ],
    saved: [120, 80, 0],
    categories: [
      { id: 'rent', name: 'Housing' },
      { id: 'food', name: 'Eating Out' },
      { id: 'fun', name: 'Entertainment' },
      { id: 'travel', name: 'Travel' },
    ],
    budgets: [
      { categoryId: 'food', amount: 150 },
      { categoryId: 'fun', amount: 100 },
    ],
    purchases: [
      { amount: 320, date: day('2026-11-02'), merchant: null, note: 'November rent', categoryId: 'rent' },
      { amount: 60, date: day('2026-11-14'), merchant: 'Cinéma Łódź', note: null, categoryId: 'fun' },
      { amount: 42.5, date: day('2026-11-20'), merchant: null, note: null, categoryId: 'food' },
    ],
    subscriptions: [
      { name: 'Music', amount: 6, frequency: 'monthly', interval: 1 },
      { name: 'Cloud storage', amount: 24, frequency: 'yearly', interval: 1 },
      { name: 'Gym', amount: 5, frequency: 'weekly', interval: 1 },
    ],
    subscriptionsCharged: 27.67,
    skipped: [
      { name: 'Headphones', price: 129 },
      { name: 'Sneakers', price: 95 },
    ],
    skippedEver: 612,
    goals: [{ id: 'g1', name: 'Laptop', targetAmount: 900, currentAmount: 540, progressPercent: 60 }],
    completedGoals: ['Concert tickets'],
    goalDeposits: [
      { goalId: 'g1', amount: 80 },
      { goalId: 'g1', amount: 20 },
      { goalId: null, amount: 20 },
    ],
    autoRuns: [
      { amount: 0.4, type: 'roundup', goalId: 'g1' },
      { amount: 0.6, type: 'roundup', goalId: 'g1' },
      { amount: 45, type: 'payday_percent', goalId: null },
    ],
    goalNames: [{ id: 'g1', name: 'Laptop' }],
    challenges: [
      { title: 'Delivery detox', status: 'won', progress: 100 },
      { title: 'No-spend weekend', status: 'active', progress: 50 },
    ],
    badges: ['first_no_spend', 'streak-14'],
    payments: [
      { fromParty: 'leo', toParty: 'me', amount: 15, currency: 'EUR' },
      { fromParty: 'me', toParty: 'mara', amount: 22.5, currency: 'EUR' },
      { fromParty: 'leo', toParty: 'mara', amount: 999, currency: 'EUR' },
    ],
    debts: [
      { creditor: 'me', debtor: 'leo', amount: 40, paid: 15, forgiven: 0, currency: 'EUR', reason: 'Concert tickets', dueDate: day('2026-12-22'), disputeNote: null, installments: null },
      { creditor: 'ioana', debtor: 'me', amount: 18, paid: 0, forgiven: 0, currency: 'EUR', reason: 'Printing and coffee', dueDate: day('2027-01-01'), disputeNote: null, installments: null },
      { creditor: 'me', debtor: 'sam', amount: 10, paid: 10, forgiven: 0, currency: 'EUR', reason: 'Paid already', dueDate: null, disputeNote: null, installments: null },
      { creditor: 'leo', debtor: 'mara', amount: 500, paid: 0, forgiven: 0, currency: 'EUR', reason: 'Not mine', dueDate: null, disputeNote: null, installments: null },
    ],
    names: new Map([
      ['leo', 'Leo Brandt'],
      ['mara', 'Mara Ionescu'],
      ['ioana', 'Ioana Pop'],
      ['sam', 'Sam Ortiz'],
    ]),
    ...overrides,
  };
}

const empty: Partial<RawReport> = {
  firstDate: null, flows: [[], [], []], saved: [0, 0, 0], budgets: [], purchases: [], subscriptions: [], subscriptionsCharged: 0,
  skipped: [], skippedEver: 0, goals: [], completedGoals: [], goalDeposits: [], autoRuns: [], challenges: [], badges: [], payments: [], debts: [],
};

describe('comparisonRanges', () => {
  it('compares a finished month with whole months', () => {
    const r = comparisonRanges({ month: 3, year: 2026 }, new Date('2026-12-25T10:00:00Z'));
    expect(r.comparedToDay).toBeNull();
    expect(r.prev.lt.toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });
  it('compares a running month with the same days only', () => {
    const r = comparisonRanges({ month: 1, year: 2027 }, new Date('2027-01-10T10:00:00Z'));
    expect(r.comparedToDay).toBe(10);
    expect(r.prev.gte.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(r.prev.lt.toISOString()).toBe('2026-12-11T00:00:00.000Z');
    expect(r.lastYear.lt.toISOString()).toBe('2026-01-11T00:00:00.000Z');
  });
});

describe('assembleReport', () => {
  const d = assembleReport(sampleRaw());

  it('adds money up like the Reports page: transfers never count', () => {
    expect(d.totals).toEqual({ income: 1000, expenses: 560.5, savings: 120 });
    expect(d.net).toBe(439.5);
    expect(d.prev).toEqual({ income: 850, expenses: 560, savings: 80 });
    expect(d.lastYear).toEqual({ income: 700, expenses: 390, savings: 0 });
  });
  it('lists categories biggest first, including ones that stopped', () => {
    expect(d.categories.map((c) => c.name)).toEqual(['Housing', 'Eating Out', 'Entertainment', 'Travel']);
    expect(d.categories[3]).toEqual({ name: 'Travel', total: 0, prev: 0, lastYear: 90 });
  });
  it('leaves last year out when the history is too short', () => {
    const young = assembleReport(sampleRaw({ firstDate: new Date('2026-06-01T12:00:00Z') }));
    expect(young.lastYear).toBeNull();
    expect(young.categories.map((c) => c.name)).not.toContain('Travel');
  });
  it('puts the tightest budget first', () => {
    expect(d.budgets).toEqual([
      { name: 'Eating Out', amount: 150, spent: 180.5 },
      { name: 'Entertainment', amount: 100, spent: 60 },
    ]);
  });
  it('turns every subscription into a monthly figure', () => {
    expect(d.subscriptions.monthly).toBe(29.67);
  });
  it('groups auto-save runs by rule and goal, and counts goal deposits', () => {
    expect(d.autoSave.total).toBe(46);
    expect(d.autoSave.rules[1]).toEqual({ label: 'Round-ups', goal: 'Laptop', total: 1, runs: 2 });
    expect(d.goals[0].addedThisMonth).toBe(100);
    expect(d.badges).toEqual(['First no spend', 'Streak 14']);
  });
  it('shows friends from the viewer’s side only', () => {
    expect(d.friends.settled).toEqual([
      { name: 'Mara Ionescu', received: 0, paid: 22.5, currency: 'EUR' },
      { name: 'Leo Brandt', received: 15, paid: 0, currency: 'EUR' },
    ]);
    expect(d.friends.open.map((o) => [o.name, o.youOwe, o.amount, o.overdue])).toEqual([
      ['Leo Brandt', false, 25, true],
      ['Ioana Pop', true, 18, false],
    ]);
    expect([d.friends.owedToYou, d.friends.youOwe]).toEqual([25, 18]);
    expect(JSON.stringify(d)).not.toContain('Not mine');
  });
  it('keeps names of people, shops and goals away from the AI', () => {
    const facts = JSON.stringify(noteFacts(d));
    for (const name of ['Leo', 'Mara', 'Ștefan', 'Cinéma', 'Laptop', 'Headphones']) expect(facts).not.toContain(name);
  });
});

describe('renderReport', () => {
  const pages = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length;

  it.each([
    ['a full month', sampleRaw()],
    ['an empty month in another currency', sampleRaw({ ...empty, user: { displayName: null, currency: 'RON' } })],
    [
      'a very busy month',
      sampleRaw({
        budgets: Array.from({ length: 12 }, () => ({ categoryId: 'food', amount: 10 })),
        goals: Array.from({ length: 9 }, (_, i) => ({ id: 'g1', name: `Goal ${i} 🎸 with a very long name that never seems to end at all`, targetAmount: 1e9, currentAmount: 1e8, progressPercent: 10 })),
        debts: Array.from({ length: 30 }, () => sampleRaw().debts[0]),
        badges: Array.from({ length: 30 }, (_, i) => `badge_number_${i}`),
      }),
    ],
  ])('makes five pages with embedded fonts for %s', async (_label, raw) => {
    const d = assembleReport(raw);
    const pdf = await renderReport(d, templateNote(d));
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pages(pdf)).toBe(5);
    expect(pdf.toString('latin1')).toContain('Inter');
    expect(pdf.toString('latin1')).not.toContain('Helvetica');
  }, 30_000); // draws a real PDF, which is slow on a busy machine
});

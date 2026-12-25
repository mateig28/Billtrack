import { describe, expect, it } from 'vitest';
import { DEFAULT_QUIET, groupOf, isPushEndpoint, localTime, quietUntil, readPrefs, startOfLocalDay, UNCAPPED_TYPES } from './prefs';
import { billDueTomorrow, billKey, budgetKey, budgetLevel, debtReminder, isRecapTime, reportMonth, wishlistJustReady } from './select';

const at = (iso: string) => new Date(iso);

describe('quiet hours', () => {
  const zone = 'Europe/Bucharest'; // UTC+2 in December
  it('holds late evening pushes until 08:00 local', () => {
    expect(quietUntil(at('2026-12-25T21:30:00Z'), zone, DEFAULT_QUIET)?.toISOString()).toBe('2026-12-26T06:00:00.000Z');
    expect(quietUntil(at('2026-12-26T04:15:30Z'), zone, DEFAULT_QUIET)?.toISOString()).toBe('2026-12-26T06:00:00.000Z');
  });
  it('starts on the minute and ends on the minute', () => {
    expect(quietUntil(at('2026-12-25T19:59:00Z'), zone, DEFAULT_QUIET)).toBeNull();
    expect(quietUntil(at('2026-12-25T20:00:00Z'), zone, DEFAULT_QUIET)).not.toBeNull();
    expect(quietUntil(at('2026-12-26T06:00:00Z'), zone, DEFAULT_QUIET)).toBeNull();
  });
  it('handles a daytime window, being switched off and an empty window', () => {
    expect(quietUntil(at('2026-12-25T12:00:00Z'), 'UTC', { enabled: true, from: '09:00', to: '17:00' })?.toISOString()).toBe('2026-12-25T17:00:00.000Z');
    expect(quietUntil(at('2026-12-25T23:00:00Z'), 'UTC', { ...DEFAULT_QUIET, enabled: false })).toBeNull();
    expect(quietUntil(at('2026-12-25T23:00:00Z'), 'UTC', { enabled: true, from: '10:00', to: '10:00' })).toBeNull();
  });
  it('knows the local day, and falls back to UTC for an unknown zone', () => {
    expect(localTime(at('2026-12-26T22:30:00Z'), zone)).toEqual({ date: '2026-12-27', minutes: 30, weekday: 0 });
    expect(localTime(at('2026-12-26T22:30:00Z'), 'Mars/Olympus').date).toBe('2026-12-26');
    expect(startOfLocalDay(at('2026-12-26T22:30:00Z'), zone).toISOString()).toBe('2026-12-26T22:00:00.000Z');
  });
});

describe('preferences', () => {
  it('fills gaps with the defaults', () => {
    expect(readPrefs(null).quiet).toEqual(DEFAULT_QUIET);
    const p = readPrefs({ groups: { budgets: false }, quiet: { from: '23:00', to: 'late' } });
    expect(p.groups.budgets).toBe(false);
    expect(p.groups.friends).toBe(true);
    expect(p.quiet).toEqual({ enabled: true, from: '23:00', to: '08:00' });
  });
  it('groups types, and exempts friends and debts from the cap', () => {
    expect(groupOf('nudge')).toBe('debts');
    expect(groupOf('badge')).toBe('challenges');
    expect(groupOf('test')).toBeNull();
    expect(UNCAPPED_TYPES).toContain('split_added');
    expect(UNCAPPED_TYPES).not.toContain('budget');
  });
  it('only accepts real push services', () => {
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    expect(isPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=1')).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://169.254.169.254/x', 'https://push.apple.com.example.com/x', 'https://evilpush.apple.com/x', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', 'nope']) {
      expect(isPushEndpoint(bad), bad).toBe(false);
    }
  });
});

describe('what is due', () => {
  const debt = { id: 'd1', creditor: 'a', debtor: 'b', amount: 40, paid: 0, forgiven: 0, reminder: 'before', dueDate: at('2026-12-27T12:00:00Z') };
  it('respects the reminder choice of a debt', () => {
    expect(debtReminder(debt, '2026-12-26')?.stage).toBe('tomorrow');
    expect(debtReminder({ ...debt, reminder: 'on' }, '2026-12-26')).toBeNull();
    expect(debtReminder({ ...debt, reminder: 'on' }, '2026-12-27')?.stage).toBe('today');
    expect(debtReminder({ ...debt, reminder: 'overdue' }, '2026-12-27')).toBeNull();
    expect(debtReminder({ ...debt, reminder: 'overdue' }, '2026-12-30')).toMatchObject({ stage: 'overdue', daysLate: 3 });
    expect(debtReminder({ ...debt, reminder: 'none' }, '2026-12-30')).toBeNull();
    expect(debtReminder({ ...debt, disputeNote: 'not mine' }, '2026-12-30')).toBeNull();
    expect(debtReminder({ ...debt, paid: 40 }, '2026-12-30')).toBeNull();
  });
  it('repeats an overdue debt once a week, under one key per week', () => {
    const key = (day: string) => debtReminder(debt, day)?.key;
    expect(key('2026-12-28')).toBe(key('2027-01-03'));
    expect(key('2027-01-04')).not.toBe(key('2027-01-03'));
  });
  it('follows the next open part of an instalment plan', () => {
    const parts = { ...debt, dueDate: null, amount: 60, paid: 20, installments: [20, 20, 20].map((amount, i) => ({ amount, dueDate: `2027-0${i + 1}-10` })) };
    expect(debtReminder(parts, '2027-02-10')).toMatchObject({ stage: 'today', amount: 20, key: 'due:d1:2027-02-10:on' });
    expect(debtReminder(parts, '2027-01-10')).toBeNull();
  });
  it('spots a bill due tomorrow', () => {
    const rule = { nextDate: at('2026-12-27T12:00:00Z') };
    expect(billDueTomorrow(rule, '2026-12-26')).toBe(true);
    expect(billDueTomorrow(rule, '2026-12-27')).toBe(false);
    expect(billDueTomorrow({ ...rule, endDate: at('2026-12-01T12:00:00Z') }, '2026-12-26')).toBe(false);
    expect(billKey('r1', rule.nextDate)).toBe('bill:r1:2026-12-27');
  });
  it('picks the highest budget line crossed', () => {
    expect(budgetLevel(79.99, 100)).toBeNull();
    expect(budgetLevel(80, 100)).toBe(80);
    expect(budgetLevel(100, 100)).toBe(100);
    expect(budgetLevel(5, 0)).toBeNull();
    expect(budgetKey('b', 80)).not.toBe(budgetKey('b', 100));
  });
  it('tells about a cooled wishlist item only while it is news', () => {
    const item = { status: 'cooling', cooldownEndsAt: at('2026-12-20T10:00:00Z') };
    expect(wishlistJustReady(item, at('2026-12-21T10:00:00Z'))).toBe(true);
    expect(wishlistJustReady(item, at('2026-12-19T10:00:00Z'))).toBe(false);
    expect(wishlistJustReady(item, at('2026-12-28T10:00:00Z'))).toBe(false);
    expect(wishlistJustReady({ ...item, status: 'bought' }, at('2026-12-21T10:00:00Z'))).toBe(false);
  });
  it('times the recap and the report', () => {
    expect(isRecapTime(localTime(at('2026-12-27T16:00:00Z'), 'Europe/Bucharest'))).toBe(true);
    expect(isRecapTime(localTime(at('2026-12-27T15:00:00Z'), 'Europe/Bucharest'))).toBe(false);
    expect(reportMonth(localTime(at('2026-12-31T23:00:00Z'), 'Europe/Bucharest'))).toBe('2026-12');
    expect(reportMonth(localTime(at('2026-12-31T23:00:00Z'), 'UTC'))).toBeNull();
  });
});

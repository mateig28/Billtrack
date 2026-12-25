// Alex's friends, flat, trip, debts and inbox. All fictional, dated relative to today, and written in bulk:
// each demo visitor gets their own copy. Old, settled items are records only, because Alex's transaction
// history already holds what Alex paid; the open ones also move Alex's numbers, through the ledger.
import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { addDays, todayUtcNoon, utcNoon } from '../lib/dates';
import { bookExpense, transferRow } from '../social/ledger';
import { pairKey } from '../social/service';
import { guestParty } from '../social/constants';
import { academicYears } from './history';

const FRIENDS = [
  { key: 'mara', name: 'Mara Ionescu', handle: 'mara.io', persona: 'punctual' },
  { key: 'leo', name: 'Leo Brandt', handle: 'leo.b', persona: 'chaotic' },
  { key: 'ioana', name: 'Ioana Pop', handle: 'ioana.p', persona: 'punctual' },
  { key: 'sam', name: 'Sam Ortiz', handle: 'sam.o', persona: 'punctual' },
] as const;
type Key = (typeof FRIENDS)[number]['key'] | 'alex';

const HOUR = 3_600_000;

export async function createAlexFriends(userId: string, cat: (name: string) => string, expiresAt: Date, now = new Date()) {
  const today = todayUtcNoon(now);
  const { first, second } = academicYears(today);
  const id = () => crypto.randomUUID();
  const suffix = crypto.randomBytes(5).toString('hex');
  const party: Record<Key, string> = { alex: userId, mara: id(), leo: id(), ioana: id(), sam: id() };
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR);
  const iso = (d: Date) => d.toISOString().slice(0, 10);

  await prisma.user.createMany({
    data: FRIENDS.map((f) => ({
      id: party[f.key], username: `demo_bot_${f.key}_${suffix}`, passwordHash: 'demo', displayName: f.name, handle: `${f.handle}~${suffix}`, currency: 'EUR',
      isBot: true, botPersona: f.persona, demoOwnerId: userId, isDemo: true, demoExpiresAt: expiresAt, onboardingCompleted: true, ageConfirmedAt: now,
    })),
  });
  await prisma.user.update({ where: { id: userId }, data: { handle: `alex.rivera~${suffix}`, friendCode: `VR-${suffix.slice(0, 4).toUpperCase()}-${suffix.slice(4, 6).toUpperCase()}`, timezone: 'Europe/Bucharest' } });

  const flat = id();
  const trip = id();
  const movedIn = utcNoon(first, 8, 20);
  const dad = id();

  const expenses: Prisma.SharedExpenseCreateManyInput[] = [];
  const shares: Prisma.ExpenseShareCreateManyInput[] = [];
  const debts: Prisma.DebtCreateManyInput[] = [];
  const payments: Prisma.PaymentCreateManyInput[] = [];

  /** A shared bill that was paid back long ago. */
  const past = (groupId: string, payer: Key, amount: number, description: string, category: string, date: Date, who: Key[]) => {
    const expenseId = id();
    const each = Math.floor((amount / who.length) * 100) / 100;
    const own = (k: Key) => (k === payer ? Math.round((amount - each * (who.length - 1)) * 100) / 100 : each);
    expenses.push({ id: expenseId, creatorId: party[payer], payer: party[payer], groupId, amount, currency: 'EUR', description, categoryId: cat(category), date, createdAt: date, method: 'equal' });
    for (const k of who) {
      shares.push({ expenseId, party: party[k], amount: own(k), status: 'accepted', respondedAt: date });
      if (k === payer) continue;
      debts.push({ creditor: party[payer], debtor: party[k], amount: own(k), paid: own(k), currency: 'EUR', reason: description, expenseId, groupId, createdById: party[payer], reminder: 'none', createdAt: date });
    }
  };

  // Flat 4B: Mara pays the landlord and the utilities, groceries take turns.
  const flatmates: Key[] = ['alex', 'mara', 'leo'];
  for (let m = 8; ; m++) {
    const date = utcNoon(first, m, 2);
    if (date > today) break;
    const rent = date < utcNoon(second, 8, 1) ? 945 : 1050;
    if (date >= movedIn) past(flat, 'mara', rent, 'Rent', 'Rent & Bills', date, flatmates);
    const bill = utcNoon(first, m, 15);
    if (bill <= today) past(flat, 'mara', [96, 111, 105, 99, 108][m % 5], 'Electricity and internet', 'Rent & Bills', bill, flatmates);
    const shop = utcNoon(first, m, 21);
    if (shop <= today && m % 2 === 0) past(flat, m % 4 === 0 ? 'leo' : 'alex', [31.5, 27.9, 36.3, 24.6][m % 4], 'Flat groceries', 'Groceries', shop, flatmates);
  }
  // Alex's monthly transfer to Mara, as the two of them recorded it
  for (let back = 3; back >= 0; back--) {
    const date = utcNoon(today.getUTCFullYear(), today.getUTCMonth() - back, 3);
    if (date <= today) payments.push({ fromParty: userId, toParty: party.mara, amount: 385, currency: 'EUR', method: 'revolut', status: 'confirmed', groupId: flat, createdById: userId, allocations: [], createdAt: date, confirmedAt: date });
  }

  // The summer trip: finished and settled.
  const travellers: Key[] = ['alex', 'sam', 'ioana'];
  const day = (d: number) => utcNoon(second, 7, d);
  past(trip, 'sam', 186, 'Hostel, three nights', 'Travel', day(19), travellers);
  past(trip, 'alex', 72, 'Regional rail passes', 'Travel', day(20), travellers);
  past(trip, 'ioana', 54.6, 'Dinner by the river', 'Eating Out', day(22), travellers);
  past(trip, 'sam', 39, 'Bike rental', 'Travel', day(24), travellers);
  payments.push(
    { fromParty: party.ioana, toParty: party.sam, amount: 56.8, currency: 'EUR', method: 'bank', status: 'confirmed', groupId: trip, createdById: party.ioana, allocations: [], createdAt: day(30), confirmedAt: day(30) },
    { fromParty: userId, toParty: party.sam, amount: 40.2, currency: 'EUR', method: 'revolut', status: 'confirmed', groupId: trip, createdById: userId, allocations: [], createdAt: day(30), confirmedAt: day(30) },
  );

  // Open: Mara added one yesterday, waiting for Alex to accept.
  const supplies = id();
  expenses.push({ id: supplies, creatorId: party.mara, payer: party.mara, groupId: flat, amount: 24, currency: 'EUR', description: 'Cleaning supplies', categoryId: cat('Groceries'), date: addDays(today, -1), createdAt: ago(20), method: 'equal' });
  for (const k of flatmates) {
    shares.push({ expenseId: supplies, party: party[k], amount: 8, status: k === 'alex' ? 'pending' : 'accepted' });
    if (k !== 'mara') debts.push({ creditor: party.mara, debtor: party[k], amount: 8, currency: 'EUR', reason: 'Cleaning supplies', expenseId: supplies, groupId: flat, createdById: party.mara, reminder: 'none', createdAt: ago(20) });
  }

  // Alex owes Ioana for printing and coffee, due next Friday.
  const friday = addDays(today, ((5 - today.getUTCDay() + 7) % 7) || 7);
  const printing = id();
  expenses.push({ id: printing, creatorId: party.ioana, payer: party.ioana, amount: 36, currency: 'EUR', description: 'Printing and coffee', categoryId: cat('Education'), date: addDays(today, -4), createdAt: ago(96), method: 'equal' });
  for (const k of ['alex', 'ioana'] as const) shares.push({ expenseId: printing, party: party[k], amount: 18, status: 'accepted', respondedAt: ago(90) });
  debts.push({ creditor: party.ioana, debtor: userId, amount: 18, currency: 'EUR', reason: 'Printing and coffee', expenseId: printing, dueDate: friday, createdById: party.ioana, reminder: 'before', createdAt: ago(96) });

  // Leo: concert tickets, three days late, €15 in so far.
  const tickets = id();
  debts.push({ id: tickets, creditor: userId, debtor: party.leo, amount: 55, paid: 15, currency: 'EUR', reason: 'Concert tickets', dueDate: addDays(today, -3), createdById: userId, reminder: 'overdue', createdAt: addDays(today, -19) });
  payments.push({ fromParty: party.leo, toParty: userId, amount: 15, currency: 'EUR', method: 'cash', status: 'confirmed', note: 'The rest after payday, promise', createdById: party.leo, allocations: [{ debtId: tickets, amount: 15 }], createdAt: addDays(today, -6), confirmedAt: addDays(today, -6) });

  // Sam: €150 lent for a train ticket and a deposit, paid back in three parts.
  const loan = id();
  const parts = [-42, -12, 18].map((d) => ({ amount: 50, dueDate: iso(addDays(today, d)) }));
  debts.push({ id: loan, creditor: userId, debtor: party.sam, amount: 150, paid: 100, currency: 'EUR', reason: 'Loan for the flat deposit', installments: parts, dueDate: addDays(today, 18), createdById: userId, reminder: 'before', createdAt: addDays(today, -60) });
  for (const d of [-41, -13]) payments.push({ fromParty: party.sam, toParty: userId, amount: 50, currency: 'EUR', method: 'bank', status: 'confirmed', createdById: party.sam, allocations: [{ debtId: loan, amount: 50 }], createdAt: addDays(today, d), confirmedAt: addDays(today, d) });

  await Promise.all([
    prisma.friendship.createMany({
      data: FRIENDS.map((f) => ({ pairKey: pairKey(userId, party[f.key]), requesterId: f.key === 'mara' ? party.mara : userId, addresseeId: f.key === 'mara' ? userId : party[f.key], status: 'accepted', createdAt: movedIn })),
    }),
    prisma.guest.create({ data: { id: dad, ownerId: userId, name: 'Dad' } }),
    prisma.group.createMany({
      data: [
        { id: flat, name: 'Flat 4B', emoji: '🏠', type: 'flat', ownerId: party.mara, createdAt: movedIn },
        { id: trip, name: 'Summer trip', emoji: '🚆', type: 'trip', ownerId: userId, createdAt: day(1), closedAt: day(30) },
      ],
    }),
  ]);
  await Promise.all([
    prisma.groupMember.createMany({
      data: [...flatmates.map((k) => ({ groupId: flat, party: party[k], joinedAt: movedIn })), ...travellers.map((k) => ({ groupId: trip, party: party[k], joinedAt: day(1) }))],
    }),
    prisma.groupBill.createMany({
      data: [
        { groupId: flat, creatorId: party.mara, payer: party.mara, name: 'Rent', amount: 1050, categoryId: cat('Rent & Bills'), dayOfMonth: 2, nextDate: utcNoon(today.getUTCFullYear(), today.getUTCMonth() + 1, 2), parties: flatmates.map((k) => party[k]) },
        { groupId: flat, creatorId: party.mara, payer: party.mara, name: 'Electricity and internet', amount: null, categoryId: cat('Rent & Bills'), dayOfMonth: 15, nextDate: utcNoon(today.getUTCFullYear(), today.getUTCMonth() + (today.getUTCDate() < 15 ? 0 : 1), 15), parties: flatmates.map((k) => party[k]) },
      ],
    }),
    prisma.sharedExpense.createMany({ data: expenses }),
  ]);
  await Promise.all([prisma.expenseShare.createMany({ data: shares }), prisma.debt.createMany({ data: debts }), prisma.payment.createMany({ data: payments })]);

  // What moves Alex's own numbers: the two open shares, the tickets and the loan.
  const open = await prisma.sharedExpense.findMany({ where: { id: { in: [supplies, printing] } }, include: { shares: true } });
  await Promise.all(open.map((expense) => bookExpense(expense, prisma)));
  const base = (amount: number, date: Date, note: string, sharedRef: string) => ({ userId, amount, date, currency: 'EUR', note, sharedRef });
  await prisma.transaction.createMany({
    data: await Promise.all([
      transferRow('transfer_out', base(55, addDays(today, -19), 'Concert tickets for Leo', `debt:${tickets}`)),
      transferRow('transfer_in', base(15, addDays(today, -6), 'Leo paid part of the tickets', `debt:${tickets}`)),
      transferRow('transfer_out', base(150, addDays(today, -60), 'Loan to Sam', `debt:${loan}`)),
      transferRow('transfer_in', base(50, addDays(today, -41), 'Sam paid you back', `debt:${loan}`)),
      transferRow('transfer_in', base(50, addDays(today, -13), 'Sam paid you back', `debt:${loan}`)),
    ]),
  });

  return { party, flat, trip, guestDad: guestParty(dad), supplies };
}

export type AlexFriends = Awaited<ReturnType<typeof createAlexFriends>>;

/** About fifteen recent things, a few of them unread. */
export async function seedAlexInbox(userId: string, friends: AlexFriends, now = new Date()) {
  const today = todayUtcNoon(now);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const month = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(utcNoon(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  // [hours ago, read, type, title, body, link]
  const items: [number, boolean, string, string, string, string][] = [
    [1, false, 'debt_overdue', 'Leo’s €40 is 3 days overdue', 'Concert tickets. A friendly nudge?', '/friends?tab=debts'],
    [20, false, 'split_added', 'Mara split “Cleaning supplies”', 'Your share is €8.00 of €24.00.', `/friends?expense=${friends.supplies}`],
    [22, false, 'challenge', 'No-spend weekend with Mara is on', 'Saturday and Sunday. You’ve got this.', '/goals?tab=challenges'],
    [26, false, 'autosave', 'Set aside for your Laptop', 'Your café pay came in and 10% went to the goal.', '/goals?tab=autosave'],
    [30, false, 'wishlist', 'Your keyboard has cooled off', 'Still want it? Decide when you’re ready.', '/future?tab=wishlist'],
    [44, true, 'debt_due', '€18 to Ioana is due Friday', 'Printing and coffee. Pay it and forget it.', '/friends?tab=debts'],
    [52, true, 'badge', 'Badge unlocked: 7-day streak', 'You logged something every day this week.', '/goals?tab=challenges'],
    [70, true, 'bill_due', 'Tunely renews tomorrow', '€5.99 from your card.', '/activity?tab=recurring'],
    [96, true, 'weekly_recap', 'Your week in one line', 'Less delivery, more lunches with the flat.', '/reports'],
    [144, true, 'settle_confirmed', 'Leo paid you €15', 'Part one of the concert tickets.', '/friends'],
    [170, true, 'budget', 'Eating Out is at 80%', 'A little left for the month. Spend it well.', '/budgets'],
    [240, true, 'monthly_report', `Your ${month} report is ready`, 'Six months ago you’d have been impressed.', `/reports?month=${iso(utcNoon(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)).slice(0, 7)}`],
    [320, true, 'settle_confirmed', 'Sam paid back part two', '€50 of the €150. One to go.', '/friends?tab=debts'],
    [480, true, 'payday', 'Family support arrived', '€300. Rent is already spoken for.', '/activity'],
    [600, true, 'friend_accepted', 'Sam is on your list', 'Splitting the next trip just got easier.', '/friends'],
  ];
  await prisma.notification.createMany({
    data: items.map(([hours, read, type, title, body, link]) => {
      const createdAt = new Date(now.getTime() - hours * HOUR);
      return { userId, type, title, body, link, createdAt, pushedAt: createdAt, readAt: read ? createdAt : null };
    }),
  });
}

// The money rules between people that only a real database can prove: both sides always move together.
// Runs with `npm run test:db` (uses DEV_DATABASE_URL, schema=dev only).
import path from 'path';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
const run = !!process.env.RUN_DB_TESTS;
if (run) {
  if (!process.env.DEV_DATABASE_URL?.includes('schema=dev')) throw new Error('DEV_DATABASE_URL must point at schema=dev');
  process.env.DATABASE_URL = process.env.DEV_DATABASE_URL;
}

describe.skipIf(!run)('money between friends', () => {
  const tag = Date.now().toString(36);
  const made: string[] = [];
  let db: typeof import('../db').prisma;
  let service: typeof import('./service');
  let food: string;

  beforeAll(async () => {
    ({ prisma: db } = await import('../db'));
    service = await import('./service');
    food = (await db.category.findFirstOrThrow({ where: { type: 'expense', name: 'Eating Out' } })).id;
  }, 60_000);

  afterAll(async () => {
    await service.purgeSocial(made);
    await db.user.deleteMany({ where: { id: { in: made } } });
    await db.$disconnect();
  }, 120_000);

  async function people(name: string, count = 2) {
    const users = await Promise.all(
      Array.from({ length: count }, (_, i) => db.user.create({ data: { username: `money_${name}${i}_${tag}`, passwordHash: 'x', displayName: `${name}${i}`, handle: `${name}${i}.${tag}` } })),
    );
    made.push(...users.map((u) => u.id));
    const pairs = users.flatMap((a, i) => users.slice(i + 1).map((b) => [a.id, b.id]));
    await db.friendship.createMany({ data: pairs.map(([a, b]) => ({ pairKey: service.pairKey(a, b), requesterId: a, addresseeId: b, status: 'accepted' })) });
    return users.map((u) => u.id);
  }
  const rows = (ref: string) => db.transaction.findMany({ where: { sharedRef: ref }, orderBy: { type: 'asc' } });
  const group = (owner: string, members: string[]) => db.group.create({ data: { name: 'Flat', ownerId: owner, members: { create: members.map((party) => ({ party })) } } });

  it.concurrent('moves the cash on both sides when a loan is corrected, and not once a payment is waiting', async () => {
    const [a, b] = await people('loan');
    const loan = await service.createDebt(a, { other: b, direction: 'owes_me', amount: 50, reason: 'Loan', moneyMoved: true });
    await service.updateDebt(a, loan.id, { amount: 35 });
    expect((await rows(`debt:${loan.id}`)).map((r) => [r.type, r.amount])).toEqual([['transfer_in', 35], ['transfer_out', 35]]);
    await expect(service.updateDebt(b, loan.id, { amount: 1 })).rejects.toThrow('Only the person who added it');
    await service.recordPayment(b, { from: b, to: a, amount: 5 });
    await expect(service.updateDebt(a, loan.id, { amount: 20 })).rejects.toThrow('waiting to be confirmed');
  }, 120_000);

  it.concurrent('lets only the other side dispute a debt', async () => {
    const [a, b] = await people('dispute');
    const debt = await service.createDebt(a, { other: b, direction: 'owes_me', amount: 10, reason: 'Tickets' });
    await service.disputeDebt(b, debt.id, 'Never happened');
    await expect(service.disputeDebt(a, debt.id, null)).rejects.toThrow('You wrote this one');
    expect((await db.debt.findUniqueOrThrow({ where: { id: debt.id } })).disputeNote).toBe('Never happened');
  }, 120_000);

  it.concurrent('takes one of two payments sent at the same moment, and counts one of two confirmations', async () => {
    const [a, b] = await people('race');
    const debt = await service.createDebt(a, { other: b, direction: 'owes_me', amount: 20, reason: 'Pizza' });
    const sent = await Promise.allSettled([1, 2].map(() => service.recordPayment(b, { from: b, to: a, amount: 20 })));
    expect(sent.map((s) => s.status).sort()).toEqual(['fulfilled', 'rejected']);
    const payment = await db.payment.findFirstOrThrow({ where: { fromParty: b, toParty: a } });
    await Promise.all([1, 2].map(() => service.confirmPayment(a, payment.id)));
    expect((await db.debt.findUniqueOrThrow({ where: { id: debt.id } })).paid).toBe(20);
    expect((await rows(`pay:${payment.id}`)).map((r) => r.type)).toEqual(['transfer_in', 'transfer_out']);
  }, 120_000);

  it.concurrent('leaves nothing behind when a split cannot be saved', async () => {
    const [a, b] = await people('atomic');
    const expense = { payer: a, amount: 30, description: 'Rent', categoryId: food, method: 'equal' as const, parties: [a, b], dedupeKey: `test:${tag}` };
    await service.createExpense(a, expense);
    await expect(service.createExpense(a, expense)).rejects.toThrow();
    expect(await db.debt.count({ where: { creditor: a } })).toBe(1);
    expect(await db.transaction.count({ where: { userId: a } })).toBe(2);
  }, 120_000);

  it.concurrent('carries bills and item lines over when a guest joins', async () => {
    const [a, b] = await people('guest');
    const { linkGuest } = await import('./groups');
    const guest = await db.guest.create({ data: { ownerId: a, name: 'Bo' } });
    const party = `g:${guest.id}`;
    const flat = await group(a, [a, party]);
    const bill = await db.groupBill.create({ data: { groupId: flat.id, creatorId: a, payer: party, name: 'Rent', amount: 100, categoryId: food, dayOfMonth: 1, nextDate: new Date('2030-01-01'), parties: [a, party] } });
    const split = await service.createExpense(a, { payer: a, amount: 20, description: 'Dinner', categoryId: food, method: 'items', parties: [a, party], items: [{ name: 'Soup', amount: 8, parties: [a] }, { name: 'Pasta', amount: 12, parties: [party] }] });
    await linkGuest(a, party, b);
    expect(await db.groupBill.findUniqueOrThrow({ where: { id: bill.id } })).toMatchObject({ payer: b, parties: [a, b] });
    expect((await db.sharedExpense.findUniqueOrThrow({ where: { id: split.id } })).items).toMatchObject([{ parties: [a] }, { parties: [b] }]);
  }, 120_000);

  it.concurrent('lets a group owner write off only what is owed to them', async () => {
    const [a, b, c] = await people('writeoff', 3);
    const { removeMember } = await import('./groups');
    const flat = await group(a, [a, b, c]);
    const base = { amount: 20, description: 'Bills', categoryId: food, method: 'equal' as const, groupId: flat.id };
    await service.createExpense(a, { ...base, payer: a, parties: [a, b] });
    const theirs = await service.createExpense(c, { ...base, payer: c, parties: [b, c] });
    await expect(removeMember(a, flat.id, b, true)).rejects.toThrow('owed to other people');
    await service.deleteExpense(c, theirs.id);
    await removeMember(a, flat.id, b, true);
    expect(await db.debt.findFirstOrThrow({ where: { creditor: a, debtor: b } })).toMatchObject({ forgiven: 10 });
  }, 120_000);

  it.concurrent('takes nothing new in a closed group', async () => {
    const [a, b] = await people('closed');
    const flat = await group(a, [a, b]);
    await db.group.update({ where: { id: flat.id }, data: { closedAt: new Date() } });
    await expect(service.createExpense(a, { payer: a, amount: 10, description: 'Late', categoryId: food, method: 'equal', parties: [a, b], groupId: flat.id })).rejects.toThrow('closed');
  }, 120_000);

  it.concurrent('changes currency everywhere, unless a friend’s balance is still open', async () => {
    const [a, b] = await people('currency');
    const { changeCurrency } = await import('./currency');
    const guest = await db.guest.create({ data: { ownerId: a, name: 'Dad' } });
    await service.createDebt(a, { other: `g:${guest.id}`, direction: 'i_owe', amount: 40, reason: 'Loan', moneyMoved: true });
    const open = await service.createDebt(a, { other: b, direction: 'owes_me', amount: 10, reason: 'Taxi' });
    await expect(changeCurrency(a, 'USD')).rejects.toThrow('open balances');
    await service.forgiveDebt(a, open.id);
    await changeCurrency(a, 'USD');
    expect((await db.debt.findFirstOrThrow({ where: { creditor: `g:${guest.id}` } })).currency).toBe('USD');
    expect((await db.transaction.findMany({ where: { userId: a } })).map((t) => t.currency)).toEqual(['USD']);
    expect((await db.debt.findUniqueOrThrow({ where: { id: open.id } })).currency).toBe('EUR');
  }, 120_000);
});

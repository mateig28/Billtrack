// Deleting an account and clearing expired demos must leave no trace of them in anyone else's data.
// Needs a database, so it only runs on request: `npm run test:db` (uses DEV_DATABASE_URL, schema=dev only).
import path from 'path';
import dotenv from 'dotenv';
import { afterAll, describe, expect, it } from 'vitest';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
const run = !!process.env.RUN_DB_TESTS;
if (run) {
  if (!process.env.DEV_DATABASE_URL?.includes('schema=dev')) throw new Error('DEV_DATABASE_URL must point at schema=dev');
  process.env.DATABASE_URL = process.env.DEV_DATABASE_URL;
}

describe.skipIf(!run)('purging an account', () => {
  const made: string[] = [];
  const tag = Date.now().toString(36);

  afterAll(async () => {
    const { prisma } = await import('../db');
    const { purgeSocial } = await import('./purge');
    await purgeSocial(made);
    await prisma.user.deleteMany({ where: { id: { in: made } } });
    await prisma.$disconnect();
  }, 120_000);

  async function account(name: string, extra: object = {}) {
    const { prisma } = await import('../db');
    const user = await prisma.user.create({ data: { username: `purge_${name}_${tag}`, passwordHash: 'x', displayName: `${name}${tag}`, handle: `${name}.${tag}`, ...extra } });
    made.push(user.id);
    return user;
  }

  it('removes the person everywhere and leaves the friend’s money editable', async () => {
    const { prisma } = await import('../db');
    const { purgeSocial } = await import('./purge');
    const { createDebt, createExpense, recordPayment, confirmPayment } = await import('./service');
    const { pairKey } = await import('./service');

    const a = await account('ana');
    const b = await account('ben');
    await prisma.friendship.create({ data: { pairKey: pairKey(a.id, b.id), requesterId: a.id, addresseeId: b.id, status: 'accepted' } });
    const category = await prisma.category.findFirstOrThrow({ where: { type: 'expense', name: 'Eating Out' } });
    const group = await prisma.group.create({ data: { name: 'Flat', ownerId: a.id, members: { create: [{ party: a.id }, { party: b.id }] } } });
    const guest = await prisma.guest.create({ data: { ownerId: b.id, name: 'Linked', linkedUserId: a.id } });
    const bill = await prisma.groupBill.create({ data: { groupId: group.id, creatorId: a.id, payer: a.id, name: 'Rent', amount: 100, categoryId: category.id, dayOfMonth: 1, nextDate: new Date('2030-01-01'), parties: [a.id, b.id] } });
    await createExpense(a.id, { payer: a.id, amount: 30, description: 'Pizza', categoryId: category.id, method: 'equal', parties: [a.id, b.id], groupId: group.id });
    await createDebt(a.id, { other: b.id, direction: 'owes_me', amount: 10, reason: 'Tickets', moneyMoved: true });
    const payment = await recordPayment(b.id, { from: b.id, to: a.id, amount: 5 });
    await confirmPayment(a.id, payment.id);
    await prisma.notification.create({ data: { userId: b.id, type: 'friend_request', title: `${a.displayName} wants to be friends`, body: 'Say yes?' } });
    const challenge = await prisma.challenge.create({
      data: {
        key: 'log_week', creatorId: a.id, title: 'Together', config: {}, startDate: new Date('2030-01-01'), endDate: new Date('2030-01-07'),
        participants: { create: [{ userId: a.id }, { userId: b.id, reactions: [{ from: a.id, emoji: '💪', at: new Date().toISOString() }] }] },
      },
    });

    await purgeSocial([a.id]);
    await prisma.user.delete({ where: { id: a.id } });

    const left = {
      friendships: await prisma.friendship.count({ where: { OR: [{ requesterId: a.id }, { addresseeId: a.id }] } }),
      debts: await prisma.debt.count({ where: { OR: [{ creditor: a.id }, { debtor: a.id }, { createdById: a.id }] } }),
      payments: await prisma.payment.count({ where: { OR: [{ fromParty: a.id }, { toParty: a.id }, { createdById: a.id }] } }),
      expenses: await prisma.sharedExpense.count({ where: { OR: [{ payer: a.id }, { creatorId: a.id }] } }),
      shares: await prisma.expenseShare.count({ where: { party: a.id } }),
      members: await prisma.groupMember.count({ where: { party: a.id } }),
      bills: await prisma.groupBill.count({ where: { id: bill.id } }),
      notifications: await prisma.notification.count({ where: { userId: b.id, title: { contains: a.displayName! } } }),
    };
    expect(left).toEqual({ friendships: 0, debts: 0, payments: 0, expenses: 0, shares: 0, members: 0, bills: 0, notifications: 0 });

    expect((await prisma.guest.findUniqueOrThrow({ where: { id: guest.id } })).linkedUserId).toBeNull();
    expect((await prisma.group.findUniqueOrThrow({ where: { id: group.id } })).ownerId).toBe(b.id);
    const kept = await prisma.challenge.findUniqueOrThrow({ where: { id: challenge.id }, include: { participants: true } });
    expect(kept.creatorId).toBe(b.id);
    expect(kept.participants.map((p) => p.userId)).toEqual([b.id]);
    expect(kept.participants[0].reactions).toEqual([]);

    const rows = await prisma.transaction.findMany({ where: { userId: b.id } });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((r) => r.sharedRef)).toEqual([]);
    expect(rows.filter((r) => r.note?.includes(a.displayName!))).toEqual([]);
  }, 120_000);

  it('clears an expired demo along with its test friends', async () => {
    const { prisma } = await import('../db');
    const { createAlexDemo, deleteExpiredDemoUsers } = await import('../demo/alex');

    const { user } = await createAlexDemo();
    made.push(user.id);
    const friends = (await prisma.user.findMany({ where: { demoOwnerId: user.id }, select: { id: true } })).map((f) => f.id);
    expect(friends.length).toBeGreaterThan(0);
    const parties = [user.id, ...friends];
    const past = new Date(Date.now() - 1000);
    await prisma.user.updateMany({ where: { id: { in: parties } }, data: { demoExpiresAt: past } });

    await deleteExpiredDemoUsers();

    expect({
      users: await prisma.user.count({ where: { id: { in: parties } } }),
      friendships: await prisma.friendship.count({ where: { OR: [{ requesterId: { in: parties } }, { addresseeId: { in: parties } }] } }),
      groups: await prisma.group.count({ where: { ownerId: { in: parties } } }),
      guests: await prisma.guest.count({ where: { ownerId: { in: parties } } }),
      expenses: await prisma.sharedExpense.count({ where: { OR: [{ payer: { in: parties } }, { creatorId: { in: parties } }] } }),
      debts: await prisma.debt.count({ where: { OR: [{ creditor: { in: parties } }, { debtor: { in: parties } }] } }),
      payments: await prisma.payment.count({ where: { OR: [{ fromParty: { in: parties } }, { toParty: { in: parties } }] } }),
      challenges: await prisma.challenge.count({ where: { creatorId: { in: parties } } }),
    }).toEqual({ users: 0, friendships: 0, groups: 0, guests: 0, expenses: 0, debts: 0, payments: 0, challenges: 0 });
  }, 300_000);
});

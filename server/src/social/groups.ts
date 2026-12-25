// Groups, their members and repeating bills, plus guests (people who aren't on Vireo).
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { round2 } from '../engine/math';
import { remaining, standings } from '../engine/shared';
import { nextMonthlyDate } from '../lib/dates';
import { notify } from '../notifications/notify';
import { guestIdOf, guestParty, isGuest } from './constants';
import { friendIds, hasPendingPayment, partyInfo, SocialError } from './service';
import { myGroup } from './views';

/** Only accepted friends and your own guests can be added to things. */
async function assertContacts(userId: string, parties: string[]) {
  const [ids, guests] = await Promise.all([friendIds(userId), prisma.guest.findMany({ where: { ownerId: userId }, select: { id: true } })]);
  const ok = new Set([...ids, ...guests.map((g) => guestParty(g.id))]);
  if (parties.some((p) => !ok.has(p))) throw new SocialError('You can only add your friends and guests');
}

async function announce(userId: string, groupId: string, name: string, parties: string[]) {
  const me = (await partyInfo([userId])).get(userId)?.name ?? 'A friend';
  await Promise.all(parties.filter((p) => !isGuest(p) && p !== userId).map((p) => notify(p, 'group', { title: `${me} added you to ${name}`, body: 'Shared costs, one tidy list.', link: `/friends?group=${groupId}`, dedupeKey: `group:${groupId}` })));
}

export async function createGroup(userId: string, input: { name: string; emoji: string; type: string; members: string[] }) {
  const members = [...new Set(input.members)].filter((p) => p !== userId);
  await assertContacts(userId, members);
  const group = await prisma.group.create({
    data: { name: input.name, emoji: input.emoji, type: input.type, ownerId: userId, members: { create: [userId, ...members].map((party) => ({ party })) } },
  });
  await announce(userId, group.id, group.name, members);
  return group;
}

async function ownGroup(userId: string, id: string) {
  const group = await myGroup(userId, id);
  if (group.ownerId !== userId) throw new SocialError('Only the person who made the group can do that', 403);
  return group;
}

export async function updateGroup(userId: string, id: string, data: { name?: string; emoji?: string; type?: string }) {
  await ownGroup(userId, id);
  await prisma.group.update({ where: { id }, data });
}

export async function addMembers(userId: string, id: string, parties: string[]) {
  const group = await ownGroup(userId, id);
  if (group.closedAt) throw new SocialError('This group is closed, so nobody new can join', 409);
  await assertContacts(userId, parties);
  await prisma.$transaction(parties.map((party) => prisma.groupMember.upsert({ where: { groupId_party: { groupId: id, party } }, create: { groupId: id, party }, update: { leftAt: null } })));
  await announce(userId, id, group.name, parties);
}

/**
 * Leaving, or being removed. Your balance in the group has to be zero; the person who made the group may
 * instead write off what is owed to them or to their guests (`writeOff`), which forgives it for good.
 * Money owed to anyone else isn't theirs to give away.
 */
export async function removeMember(actorId: string, id: string, party: string, writeOff = false) {
  const group = await myGroup(actorId, id);
  const self = actorId === party;
  if (!self && group.ownerId !== actorId) throw new SocialError('Only the person who made the group can remove people', 403);
  if (!group.members.some((m) => m.party === party && !m.leftAt)) throw new SocialError('They aren’t in this group', 404);
  const debts = await prisma.debt.findMany({ where: { groupId: id, OR: [{ creditor: party }, { debtor: party }] } });
  const open = debts.filter((d) => remaining(d) > 0);
  const balance = standings(open)[party] ?? 0;
  if (balance !== 0 || (open.length && self)) {
    if (self) throw new SocialError('Settle up first, then you can leave', 409);
    if (!writeOff) throw new SocialError('They still have an open balance here', 409);
  }
  if (writeOff && !self && open.length) {
    if (open.some((d) => d.creditor !== actorId && !isGuest(d.creditor))) throw new SocialError('Some of this is owed to other people, so only they can write it off', 409);
    if (await hasPendingPayment(open.flatMap((d) => [d.debtor, d.creditor]), new Set(open.map((d) => d.id)))) throw new SocialError('A payment for this is waiting to be confirmed. Sort that out first.', 409);
    await prisma.$transaction(open.map((d) => prisma.debt.update({ where: { id: d.id }, data: { forgiven: round2(d.amount - d.paid), disputeNote: null } })));
  }
  await prisma.groupMember.update({ where: { groupId_party: { groupId: id, party } }, data: { leftAt: new Date() } });
  if (party !== group.ownerId) return;
  // Hand the group to another real person, or close it.
  const left = group.members.filter((m) => !m.leftAt && m.party !== party && !isGuest(m.party)).map((m) => m.party);
  const heir = await prisma.user.findFirst({ where: { id: { in: left }, isBot: false }, select: { id: true } });
  await prisma.group.update({ where: { id }, data: heir ? { ownerId: heir.id } : { closedAt: new Date() } });
}

export async function closeGroup(userId: string, id: string) {
  await ownGroup(userId, id);
  const debts = await prisma.debt.findMany({ where: { groupId: id } });
  if (debts.some((d) => remaining(d) > 0)) throw new SocialError('Settle everything before closing the group', 409);
  await prisma.$transaction([prisma.group.update({ where: { id }, data: { closedAt: new Date() } }), prisma.groupBill.updateMany({ where: { groupId: id }, data: { active: false } })]);
}

export interface BillInput {
  name: string;
  /** null: remind the payer to type this month's figure. */
  amount: number | null;
  categoryId: string;
  dayOfMonth: number;
  payer: string;
  parties: string[];
}

export async function createBill(userId: string, groupId: string, input: BillInput) {
  const group = await myGroup(userId, groupId);
  if (group.closedAt) throw new SocialError('This group is closed, so nothing new can go in', 409);
  const members = new Set(group.members.filter((m) => !m.leftAt).map((m) => m.party));
  if (!members.has(input.payer) || input.parties.some((p) => !members.has(p))) throw new SocialError('Everyone on the bill needs to be in the group');
  if (input.payer !== userId && !input.parties.includes(userId)) throw new SocialError('You need to be part of this one');
  if ((await prisma.category.findUnique({ where: { id: input.categoryId } }))?.type !== 'expense') throw new SocialError('Pick a spending category');
  if (group.bills.length >= 20) throw new SocialError('That’s a lot of bills. Delete one first.');
  return prisma.groupBill.create({ data: { ...input, parties: input.parties as Prisma.InputJsonValue, groupId, creatorId: userId, nextDate: nextMonthlyDate(input.dayOfMonth) } });
}

async function editableBill(userId: string, id: string) {
  const bill = await prisma.groupBill.findUnique({ where: { id }, include: { group: true } });
  if (!bill) throw new SocialError('We couldn’t find that bill', 404);
  await myGroup(userId, bill.groupId);
  if (bill.creatorId !== userId && bill.group.ownerId !== userId) throw new SocialError('Only whoever added it can change it', 403);
  return bill;
}

export async function setBillActive(userId: string, id: string, active: boolean) {
  const bill = await editableBill(userId, id);
  // Resuming starts from the next date: paused months aren't charged later.
  await prisma.groupBill.update({ where: { id }, data: { active, ...(active && !bill.active && { nextDate: nextMonthlyDate(bill.dayOfMonth) }) } });
}

export async function deleteBill(userId: string, id: string) {
  await editableBill(userId, id);
  await prisma.groupBill.delete({ where: { id } });
}

export async function createGuest(userId: string, name: string) {
  if ((await prisma.guest.count({ where: { ownerId: userId } })) >= 60) throw new SocialError('That’s plenty of guests. Remove one first.');
  return prisma.guest.create({ data: { ownerId: userId, name } });
}

async function ownGuest(userId: string, party: string) {
  const guest = isGuest(party) ? await prisma.guest.findFirst({ where: { id: guestIdOf(party), ownerId: userId } }) : null;
  if (!guest) throw new SocialError('We couldn’t find that guest', 404);
  return guest;
}

export async function deleteGuest(userId: string, party: string) {
  const guest = await ownGuest(userId, party);
  const debts = await prisma.debt.findMany({ where: { OR: [{ creditor: party }, { debtor: party }] } });
  if (debts.some((d) => remaining(d) > 0)) throw new SocialError('Settle what’s open with them first', 409);
  // Their past splits keep their name, so the guest is only hidden once it has history.
  const used = debts.length + (await prisma.expenseShare.count({ where: { party } })) + (await prisma.groupMember.count({ where: { party, leftAt: null } }));
  if (used) await prisma.guest.update({ where: { id: guest.id }, data: { linkedUserId: 'removed' } });
  else await prisma.guest.delete({ where: { id: guest.id } });
}

/** A guest who has joined: everything you kept under their name moves to their account. */
export async function linkGuest(userId: string, party: string, friendId: string) {
  const guest = await ownGuest(userId, party);
  if (guest.linkedUserId) throw new SocialError('Already linked');
  if (!(await friendIds(userId)).includes(friendId)) throw new SocialError('Add them as a friend first');
  const [me, friend] = await Promise.all([userId, friendId].map((id) => prisma.user.findUniqueOrThrow({ where: { id }, select: { currency: true, isBot: true, displayName: true } })));
  if (!friend.isBot && friend.currency !== me.currency) throw new SocialError('They use a different currency, so the history can’t move over');
  // Where both are already on the same split or group, merging would double them up.
  const [theirShares, theirGroups] = await Promise.all([
    prisma.expenseShare.findMany({ where: { party: friendId }, select: { expenseId: true } }),
    prisma.groupMember.findMany({ where: { party: friendId }, select: { groupId: true } }),
  ]);
  const clash =
    (await prisma.expenseShare.count({ where: { party, expenseId: { in: theirShares.map((s) => s.expenseId) } } })) +
    (await prisma.groupMember.count({ where: { party, groupId: { in: theirGroups.map((g) => g.groupId) } } }));
  if (clash) throw new SocialError('You two already share some of the same splits, so this can’t be merged');
  // Repeating bills and split-by-item lines name people inside JSON, which no foreign key follows.
  const swap = (list: unknown) => (list as string[]).map((p) => (p === party ? friendId : p));
  const [bills, itemised] = await Promise.all([
    prisma.groupBill.findMany({ where: { group: { members: { some: { party } } } }, select: { id: true, payer: true, parties: true } }),
    prisma.sharedExpense.findMany({ where: { method: 'items', OR: [{ payer: party }, { shares: { some: { party } } }] }, select: { id: true, items: true } }),
  ]);
  await prisma.$transaction([
    ...bills.map((b) => prisma.groupBill.update({ where: { id: b.id }, data: { payer: b.payer === party ? friendId : b.payer, parties: swap(b.parties) } })),
    ...itemised
      .filter((e) => Array.isArray(e.items))
      .map((e) => prisma.sharedExpense.update({ where: { id: e.id }, data: { items: (e.items as { parties: string[] }[]).map((i) => ({ ...i, parties: swap(i.parties) })) as Prisma.InputJsonValue } })),
    prisma.debt.updateMany({ where: { creditor: party }, data: { creditor: friendId } }),
    prisma.debt.updateMany({ where: { debtor: party }, data: { debtor: friendId } }),
    prisma.payment.updateMany({ where: { fromParty: party }, data: { fromParty: friendId } }),
    prisma.payment.updateMany({ where: { toParty: party }, data: { toParty: friendId } }),
    prisma.sharedExpense.updateMany({ where: { payer: party }, data: { payer: friendId } }),
    prisma.expenseShare.updateMany({ where: { party }, data: { party: friendId } }),
    prisma.groupMember.updateMany({ where: { party }, data: { party: friendId } }),
    prisma.guest.update({ where: { id: guest.id }, data: { linkedUserId: friendId } }),
  ]);
  await notify(friendId, 'debt_created', { title: `${me.displayName || 'Your friend'} shared your history`, body: 'What they noted under your name is now on your Friends tab.', link: '/friends?tab=debts', dedupeKey: `link:${guest.id}` });
}

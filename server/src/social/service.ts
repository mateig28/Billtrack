// Every change to friends' money goes through here: routes, voice logging, recurring group bills, the demo and bots.
import type { Debt, Payment, Prisma } from '@prisma/client';
import { inTransaction, prisma, type Db } from '../db';
import { allocatePayment, netByParty, planInstallments, remaining, simplifyDebts, splitAmount, standings, SplitError, type Allocation, type SplitInput, type SplitMethod } from '../engine/shared';
import { round2 } from '../engine/math';
import { atNoon, todayUtcNoon } from '../lib/dates';
import { notify } from '../notifications/notify';
import { guestIdOf, guestParty, isGuest } from './constants';
import { publicHandle } from './rules';
import { bookExpense, ledgerUsers, transferRow, unbookExpense, warmLedger } from './ledger';

/** A mistake the person can fix; `status` is the HTTP code a route should answer with. */
export class SocialError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const pairKey = (a: string, b: string) => [a, b].sort().join(':');

export async function friendIds(userId: string): Promise<string[]> {
  const rows = await prisma.friendship.findMany({ where: { status: 'accepted', OR: [{ requesterId: userId }, { addresseeId: userId }] }, select: { requesterId: true, addresseeId: true } });
  return rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
}

export interface PartyInfo {
  party: string;
  name: string;
  handle: string | null;
  isGuest: boolean;
  /** A scripted test friend, marked in the UI. */
  isBot: boolean;
}

/** Public details for people and guests. Never exposes usernames or anything about their money. */
export async function partyInfo(parties: string[]): Promise<Map<string, PartyInfo>> {
  const unique = [...new Set(parties)];
  const [users, guests] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: unique.filter((p) => !isGuest(p)) } }, select: { id: true, displayName: true, handle: true, isBot: true } }),
    prisma.guest.findMany({ where: { id: { in: unique.filter(isGuest).map(guestIdOf) } }, select: { id: true, name: true } }),
  ]);
  return new Map<string, PartyInfo>([
    ...users.map((u): [string, PartyInfo] => [u.id, { party: u.id, name: u.displayName || (u.handle ? `@${publicHandle(u.handle)}` : 'A friend'), handle: publicHandle(u.handle), isGuest: false, isBot: u.isBot }]),
    ...guests.map((g): [string, PartyInfo] => [guestParty(g.id), { party: guestParty(g.id), name: g.name, handle: null, isGuest: true, isBot: false }]),
  ]);
}

const nameOf = async (party: string) => (await partyInfo([party])).get(party)?.name ?? 'Someone';
const money = (amount: number, currency: string) => new Intl.NumberFormat('en', { style: 'currency', currency }).format(amount);
const tell = (party: string, ...args: [Parameters<typeof notify>[1], Parameters<typeof notify>[2]]) => (isGuest(party) ? Promise.resolve() : notify(party, ...args));
const split = (input: SplitInput) => {
  try {
    return splitAmount(input);
  } catch (err) {
    if (err instanceof SplitError) throw new SocialError(err.message);
    throw err;
  }
};

/** Holds back anyone else touching the money between these people until the transaction ends. */
const lockBetween = (db: Db, parties: string[]) => db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${[...parties].sort().join(':')}))`;

/** A closed group keeps its history and takes nothing new. */
async function assertGroupOpen(groupId: string) {
  const group = await prisma.group.findUnique({ where: { id: groupId }, select: { closedAt: true } });
  if (group?.closedAt) throw new SocialError('This group is closed, so nothing new can go in', 409);
}

/**
 * Everyone named must be the actor, an accepted friend, the actor's own guest, or a fellow member of the group.
 * Real people must use the actor's currency (splits across currencies aren't supported).
 */
async function checkParties(actorId: string, parties: string[], groupId?: string | null): Promise<{ currency: string }> {
  const actor = await prisma.user.findUniqueOrThrow({ where: { id: actorId }, select: { currency: true } });
  const allowed = new Set([actorId, ...(await friendIds(actorId)), ...(await prisma.guest.findMany({ where: { ownerId: actorId }, select: { id: true } })).map((g) => guestParty(g.id))]);
  if (groupId) {
    const members = await prisma.groupMember.findMany({ where: { groupId, leftAt: null }, select: { party: true } });
    if (!members.some((m) => m.party === actorId)) throw new SocialError('That group isn’t yours', 404);
    for (const m of members) allowed.add(m.party);
    await assertGroupOpen(groupId);
  }
  // Sharing a group with someone doesn't undo a block.
  const blocks = await prisma.friendship.findMany({ where: { status: 'blocked', OR: [{ requesterId: actorId }, { addresseeId: actorId }] }, select: { requesterId: true, addresseeId: true } });
  for (const b of blocks) allowed.delete(b.requesterId === actorId ? b.addresseeId : b.requesterId);
  if (parties.some((p) => !allowed.has(p))) throw new SocialError('You can only share money with your friends and guests');
  const others = await prisma.user.findMany({ where: { id: { in: parties.filter((p) => !isGuest(p)) }, isBot: false }, select: { id: true, currency: true, displayName: true } });
  const odd = others.find((u) => u.currency !== actor.currency);
  if (odd) throw new SocialError(`${odd.displayName || 'Your friend'} uses ${odd.currency} and you use ${actor.currency}. Splits across currencies aren’t supported yet.`);
  return actor;
}

export interface ExpenseInput {
  payer: string;
  amount: number;
  description: string;
  categoryId: string;
  date?: Date;
  groupId?: string | null;
  method: SplitMethod;
  /** Who takes a share. */
  parties: string[];
  values?: Record<string, number>;
  items?: SplitInput['items'];
  note?: string | null;
  sourceTxId?: string | null;
  dedupeKey?: string | null;
}

async function writeExpense(actorId: string, input: ExpenseInput) {
  if (input.payer !== actorId && !input.parties.includes(actorId)) throw new SocialError('You need to be part of this one');
  const { currency } = await checkParties(actorId, [...new Set([input.payer, ...input.parties])], input.groupId);
  // Outside a group, you can't put two people who don't know each other in debt to one another.
  if (input.payer !== actorId && !input.groupId && !isGuest(input.payer)) {
    const others = await ledgerUsers(input.parties.filter((p) => p !== actorId && p !== input.payer));
    const theirs = new Set(await friendIds(input.payer));
    if ([...others].some((p) => !theirs.has(p))) throw new SocialError('Everyone has to be friends with whoever paid. Make a group instead.');
  }
  const category = await prisma.category.findUnique({ where: { id: input.categoryId }, select: { type: true } });
  if (category?.type !== 'expense') throw new SocialError('Pick a spending category');
  if (input.sourceTxId) {
    const source = await prisma.transaction.findFirst({ where: { id: input.sourceTxId, userId: actorId, type: 'expense', isPending: false, sharedRef: null } });
    if (!source || input.payer !== actorId) throw new SocialError('That transaction can’t be split');
  }
  const amount = round2(input.amount);
  const shares = split({ method: input.method, total: amount, parties: input.parties, payer: input.payer, values: input.values, items: input.items });
  return {
    shares,
    currency,
    data: {
      payer: input.payer,
      groupId: input.groupId ?? null,
      amount,
      currency,
      description: input.description.trim(),
      categoryId: input.categoryId,
      date: input.date ?? todayUtcNoon(),
      method: input.method,
      items: (input.items ?? undefined) as Prisma.InputJsonValue | undefined,
      note: input.note ?? null,
    },
  };
}

async function writeShares(db: Db, expenseId: string, actorId: string, payer: string, shares: Record<string, number>, currency: string, description: string, groupId: string | null) {
  const users = await ledgerUsers(Object.keys(shares), db);
  await db.expenseShare.createMany({
    data: Object.entries(shares).map(([party, amount]) => ({ expenseId, party, amount, status: party === actorId || party === payer || !users.has(party) ? 'accepted' : 'pending' })),
  });
  const debts = Object.entries(shares)
    .filter(([party, amount]) => party !== payer && amount > 0)
    .map(([party, amount]) => ({ creditor: payer, debtor: party, amount, currency, reason: description, expenseId, groupId, createdById: actorId, reminder: 'none' }));
  if (debts.length) await db.debt.createMany({ data: debts });
}

export async function createExpense(actorId: string, input: ExpenseInput) {
  const { data, shares, currency } = await writeExpense(actorId, input);
  await warmLedger();
  const full = await inTransaction(async (db) => {
    const { id } = await db.sharedExpense.create({ data: { ...data, creatorId: actorId, sourceTxId: input.sourceTxId ?? null, dedupeKey: input.dedupeKey ?? null } });
    await writeShares(db, id, actorId, data.payer, shares, currency, data.description, data.groupId);
    const expense = await db.sharedExpense.findUniqueOrThrow({ where: { id }, include: { shares: true } });
    await bookExpense(expense, db);
    return expense;
  });
  const who = await nameOf(actorId);
  await Promise.all(
    full.shares
      .filter((s) => s.party !== actorId)
      .map((s) => tell(s.party, 'split_added', { title: `${who} split “${full.description}”`, body: `Your share is ${money(s.amount, currency)} of ${money(full.amount, currency)}.`, link: `/friends?expense=${full.id}`, dedupeKey: `split:${full.id}` })),
  );
  return full;
}

/** A payment recorded against these debts would be left pointing at nothing. */
export async function assertNothingPaid(where: Prisma.DebtWhereInput, db: Db = prisma) {
  const debts = await db.debt.findMany({ where, select: { id: true, paid: true, debtor: true, creditor: true } });
  if (debts.some((d) => d.paid > 0)) throw new SocialError('Money has already been paid towards this, so it can’t be changed. Add a new one for the difference.');
  const ids = new Set(debts.map((d) => d.id));
  if (await hasPendingPayment(debts.flatMap((d) => [d.debtor, d.creditor]), ids, db)) throw new SocialError('A payment for this is waiting to be confirmed. Sort that out first.');
}

export async function hasPendingPayment(parties: string[], debtIds: Set<string>, db: Db = prisma): Promise<boolean> {
  const pending = await db.payment.findMany({ where: { status: 'pending', fromParty: { in: parties } }, select: { allocations: true } });
  return pending.some((p) => (p.allocations as unknown as Allocation[]).some((a) => debtIds.has(a.debtId)));
}

async function ownExpense(actorId: string, id: string) {
  const expense = await prisma.sharedExpense.findUnique({ where: { id }, include: { shares: true } });
  if (!expense) throw new SocialError('We couldn’t find that split', 404);
  if (expense.creatorId !== actorId) throw new SocialError('Only the person who added it can change it', expense.shares.some((s) => s.party === actorId) || expense.payer === actorId ? 403 : 404);
  return expense;
}

export async function updateExpense(actorId: string, id: string, input: ExpenseInput) {
  const before = await ownExpense(actorId, id);
  await assertNothingPaid({ expenseId: id });
  // The transaction it was split from is the creator's own payment, so the payer has to stay.
  if (before.sourceTxId && input.payer !== before.payer) throw new SocialError('This was split from your own payment, so you stay the payer. Delete it to start over.');
  const { data, shares, currency } = await writeExpense(actorId, { ...input, sourceTxId: null });
  await warmLedger();
  const full = await inTransaction(async (db) => {
    await unbookExpense(before, db);
    await db.debt.deleteMany({ where: { expenseId: id } });
    await db.expenseShare.deleteMany({ where: { expenseId: id } });
    await db.sharedExpense.update({ where: { id }, data });
    await writeShares(db, id, actorId, data.payer, shares, currency, data.description, data.groupId);
    const expense = await db.sharedExpense.findUniqueOrThrow({ where: { id }, include: { shares: true } });
    await bookExpense(expense, db);
    return expense;
  });
  const who = await nameOf(actorId);
  const involved = new Set([...before.shares, ...full.shares].map((s) => s.party));
  involved.delete(actorId);
  await Promise.all([...involved].map((p) => tell(p, 'split_updated', { title: `${who} changed “${full.description}”`, body: 'The balances are up to date.', link: `/friends?expense=${id}` })));
  return full;
}

export async function deleteExpense(actorId: string, id: string) {
  const expense = await ownExpense(actorId, id);
  await assertNothingPaid({ expenseId: id });
  await inTransaction(async (db) => {
    await unbookExpense(expense, db);
    await db.debt.deleteMany({ where: { expenseId: id } });
    await db.sharedExpense.delete({ where: { id } });
  });
  const who = await nameOf(actorId);
  await Promise.all(expense.shares.filter((s) => s.party !== actorId).map((s) => tell(s.party, 'split_updated', { title: `${who} removed “${expense.description}”`, body: 'You no longer owe anything for it.', link: '/friends' })));
}

/** Accept or dispute your share of a split. */
export async function respondToShare(userId: string, expenseId: string, accept: boolean, note?: string) {
  const share = await prisma.expenseShare.findUnique({ where: { expenseId_party: { expenseId, party: userId } }, include: { expense: true } });
  if (!share) throw new SocialError('We couldn’t find that split', 404);
  if (!accept && (await prisma.debt.count({ where: { expenseId, debtor: userId, paid: { gt: 0 } } }))) throw new SocialError('You’ve already paid towards this one, so it can’t be disputed');
  const disputeNote = accept ? null : note?.trim() || 'Something looks off';
  await prisma.$transaction([
    prisma.expenseShare.update({ where: { id: share.id }, data: { status: accept ? 'accepted' : 'disputed', disputeNote, respondedAt: new Date() } }),
    prisma.debt.updateMany({ where: { expenseId, debtor: userId }, data: { disputeNote } }),
  ]);
  if (!accept && share.expense.creatorId !== userId) {
    await tell(share.expense.creatorId, 'split_disputed', { title: `${await nameOf(userId)} disputed “${share.expense.description}”`, body: disputeNote!, link: `/friends?expense=${expenseId}` });
  }
}

export interface DebtInput {
  /** "i_owe": you owe `other` · "owes_me": `other` owes you */
  direction: 'i_owe' | 'owes_me';
  other: string;
  amount: number;
  reason: string;
  dueDate?: Date | null;
  reminder?: 'none' | 'before' | 'on' | 'overdue';
  installments?: number;
  /** The money changed hands now (a loan), so the balance moves. */
  moneyMoved?: boolean;
}

export async function createDebt(actorId: string, input: DebtInput) {
  if (input.other === actorId) throw new SocialError('Pick someone else');
  const { currency } = await checkParties(actorId, [input.other]);
  const [creditor, debtor] = input.direction === 'owes_me' ? [actorId, input.other] : [input.other, actorId];
  const amount = round2(input.amount);
  const parts = input.installments && input.installments > 1 ? planInstallments(amount, input.installments, input.dueDate ?? atNoon(new Date(Date.now() + 30 * 86_400_000))) : null;
  const dueDate = parts ? atNoon(new Date(parts[parts.length - 1].dueDate)) : (input.dueDate ?? null);
  await warmLedger();
  const debt = await inTransaction(async (db) => {
    const created = await db.debt.create({
      data: { creditor, debtor, amount, currency, reason: input.reason.trim(), dueDate, reminder: input.reminder ?? 'on', installments: (parts ?? undefined) as unknown as Prisma.InputJsonValue | undefined, createdById: actorId },
    });
    if (input.moneyMoved) {
      const users = await ledgerUsers([creditor, debtor], db);
      const base = (userId: string) => ({ userId, amount, date: todayUtcNoon(), currency, note: created.reason, sharedRef: `debt:${created.id}` });
      const rows = [];
      if (users.has(creditor)) rows.push(await transferRow('transfer_out', base(creditor)));
      if (users.has(debtor)) rows.push(await transferRow('transfer_in', base(debtor)));
      if (rows.length) await db.transaction.createMany({ data: rows });
    }
    return created;
  });
  const who = await nameOf(actorId);
  await tell(input.other, 'debt_created', {
    title: input.direction === 'owes_me' ? `${who} noted that you owe them` : `${who} noted that they owe you`,
    body: `${money(amount, currency)} for ${debt.reason}.`,
    link: '/friends?tab=debts',
    dedupeKey: `debt:${debt.id}`,
  });
  return debt;
}

async function visibleDebt(userId: string, id: string): Promise<Debt> {
  const debt = await prisma.debt.findFirst({ where: { id, OR: [{ creditor: userId }, { debtor: userId }] } });
  if (!debt) throw new SocialError('We couldn’t find that debt', 404);
  return debt;
}

export interface DebtChanges {
  amount?: number;
  dueDate?: Date | null;
  reminder?: DebtInput['reminder'];
}

/** Whoever wrote a debt down can correct it. A loan's cash rows follow the new amount on both sides. */
export async function updateDebt(userId: string, id: string, changes: DebtChanges) {
  const debt = await visibleDebt(userId, id);
  if (debt.createdById !== userId) throw new SocialError('Only the person who added it can change it', 403);
  if (changes.dueDate !== undefined && debt.installments) throw new SocialError('Instalments keep their own dates');
  if (changes.amount === undefined) return void (await prisma.debt.update({ where: { id }, data: changes }));
  if (debt.expenseId || debt.installments) throw new SocialError('The amount can’t change on this one. Add a new IOU instead.');
  await assertNothingPaid({ id });
  const amount = round2(changes.amount);
  await prisma.$transaction([
    // A corrected amount answers a dispute.
    prisma.debt.update({ where: { id }, data: { ...changes, amount, disputeNote: null } }),
    prisma.transaction.updateMany({ where: { sharedRef: `debt:${id}` }, data: { amount } }),
  ]);
  const other = debt.creditor === userId ? debt.debtor : debt.creditor;
  if (amount !== debt.amount) await tell(other, 'split_updated', { title: `${await nameOf(userId)} changed “${debt.reason}”`, body: `It’s ${money(amount, debt.currency)} now.`, link: `/friends?tab=debts&debt=${id}` });
}

export async function forgiveDebt(userId: string, id: string) {
  const debt = await visibleDebt(userId, id);
  if (debt.creditor !== userId) throw new SocialError('Only the person who is owed can forgive it', 403);
  const left = remaining(debt);
  if (left <= 0) throw new SocialError('There’s nothing left to forgive');
  if (await hasPendingPayment([debt.debtor, debt.creditor], new Set([id]))) throw new SocialError('A payment for this is waiting to be confirmed. Sort that out first.');
  await prisma.debt.update({ where: { id }, data: { forgiven: round2(debt.forgiven + left), disputeNote: null } });
  await tell(debt.debtor, 'settle_confirmed', { title: `${await nameOf(userId)} let you off`, body: `${money(left, debt.currency)} for ${debt.reason} is forgiven.`, link: '/friends?tab=debts' });
}

export async function disputeDebt(userId: string, id: string, note: string | null) {
  const debt = await visibleDebt(userId, id);
  if (debt.expenseId) throw new SocialError('Dispute the split itself instead');
  // Otherwise whoever wrote it could wave the other person's objection away.
  if (debt.createdById === userId) throw new SocialError('You wrote this one. Change it or delete it instead.', 403);
  await prisma.debt.update({ where: { id }, data: { disputeNote: note } });
  const other = debt.creditor === userId ? debt.debtor : debt.creditor;
  if (note) await tell(other, 'split_disputed', { title: `${await nameOf(userId)} disputed a debt`, body: `${debt.reason}: ${note}`, link: '/friends?tab=debts' });
}

/** Only hand-written debts can be removed, by whoever wrote them, while nothing has been paid. */
export async function deleteDebt(userId: string, id: string) {
  const debt = await visibleDebt(userId, id);
  if (debt.expenseId) throw new SocialError('This one comes from a split. Delete the split instead.');
  if (debt.createdById !== userId) throw new SocialError('Only the person who added it can delete it', 403);
  await assertNothingPaid({ id });
  await prisma.$transaction([prisma.debt.delete({ where: { id } }), prisma.transaction.deleteMany({ where: { sharedRef: `debt:${id}` } })]);
}

/**
 * Swaps a group's open debts for the fewest payments that leave everyone's balance the same.
 * Only done when the requested payment is one of those, and nothing is disputed or in flight.
 */
async function applySimplification(db: Db, actorId: string, groupId: string, from: string, to: string, amount: number): Promise<boolean> {
  const open = (await db.debt.findMany({ where: { groupId } })).filter((d) => remaining(d) > 0);
  const transfers = simplifyDebts(standings(open));
  if (!transfers.some((t) => t.from === from && t.to === to && amount <= t.amount + 0.001)) return false;
  if (open.some((d) => d.disputeNote)) throw new SocialError('Sort out the disputed item in this group first');
  if (await hasPendingPayment(open.flatMap((d) => [d.debtor, d.creditor]), new Set(open.map((d) => d.id)), db)) throw new SocialError('A payment in this group is still waiting to be confirmed');
  const group = await db.group.findUniqueOrThrow({ where: { id: groupId }, select: { name: true } });
  for (const d of open) await db.debt.update({ where: { id: d.id }, data: { paid: round2(d.amount - d.forgiven) } });
  await db.debt.createMany({ data: transfers.map((t) => ({ creditor: t.to, debtor: t.from, amount: t.amount, currency: open[0].currency, reason: `${group.name}, simplified`, groupId, createdById: actorId, reminder: 'none' })) });
  return true;
}

export interface PaymentInput {
  from: string;
  to: string;
  amount: number;
  method?: 'cash' | 'bank' | 'revolut' | 'paypal' | 'other';
  note?: string | null;
  groupId?: string | null;
  /** Pay towards this debt only. */
  debtId?: string;
}

/**
 * Records that money changed hands. The person being paid confirms it; if they record it themselves
 * (or the payer is a guest or a test friend) it counts at once.
 */
export async function recordPayment(actorId: string, input: PaymentInput): Promise<Payment> {
  const { from, to } = input;
  if (from === to || (actorId !== from && actorId !== to)) throw new SocialError('You need to be one side of the payment', 403);
  await warmLedger();
  const [fromName, toName] = [await nameOf(from), await nameOf(to)];
  const payment = await inTransaction((db) => writePayment(db, actorId, input, toName));
  // The person paid has nothing to confirm when they wrote it down themselves, or when they can't answer.
  if (actorId === to || isGuest(to)) return confirmPayment(to, payment.id, { system: true });
  if ((await ledgerUsers([to])).has(to)) {
    await tell(to, 'settle_confirm', { title: `${fromName} says they paid you ${money(payment.amount, payment.currency)}`, body: 'Confirm when it arrives.', link: '/friends?tab=feed&filter=action', dedupeKey: `pay:${payment.id}` });
  }
  return payment;
}

/** Works out what the payment covers and writes it down. Two at the same moment can't both go through. */
async function writePayment(db: Db, actorId: string, input: PaymentInput, toName: string): Promise<Payment> {
  const { from, to } = input;
  if (input.groupId) await lockBetween(db, [input.groupId]);
  await lockBetween(db, [from, to]);
  const between = () =>
    db.debt.findMany({ where: { OR: [{ creditor: from, debtor: to }, { creditor: to, debtor: from }], ...(input.groupId && { groupId: input.groupId }) } });
  let debts = await between();
  if (await db.payment.count({ where: { status: 'pending', OR: [{ fromParty: from, toParty: to }, { fromParty: to, toParty: from }] } })) throw new SocialError('A payment between you two is still waiting to be confirmed');
  const amount = round2(input.amount);
  // A "simplified" group payment can be between two people with no debt of their own: rewrite the group's debts first.
  const direct = netByParty(debts.filter((d) => !d.disputeNote), from)[to] ?? 0;
  if (input.groupId && !input.debtId && amount > 0 && -direct < amount - 0.001 && (await applySimplification(db, actorId, input.groupId, from, to, amount))) debts = await between();
  let allocations: Allocation[];
  if (input.debtId) {
    const debt = debts.find((d) => d.id === input.debtId && d.debtor === from && d.creditor === to);
    if (!debt) throw new SocialError('We couldn’t find that debt', 404);
    if (amount <= 0 || amount > remaining(debt)) throw new SocialError('That is more than is owed');
    allocations = [{ debtId: debt.id, amount }];
  } else {
    try {
      allocations = allocatePayment(debts, from, to, amount);
    } catch (err) {
      if (err instanceof SplitError) throw new SocialError(err.message);
      throw err;
    }
  }
  const currency = debts[0].currency;
  const payment = await db.payment.create({
    data: { fromParty: from, toParty: to, amount, currency, method: input.method ?? 'cash', note: input.note ?? null, allocations: allocations as unknown as Prisma.InputJsonValue, groupId: input.groupId ?? null, createdById: actorId },
  });
  if ((await ledgerUsers([from], db)).has(from)) {
    await db.transaction.createMany({
      data: [await transferRow('transfer_out', { userId: from, amount, date: todayUtcNoon(), currency, note: `Paid ${toName} back`, sharedRef: `pay:${payment.id}` })],
    });
  }
  return payment;
}

export async function confirmPayment(userId: string, paymentId: string, { system = false } = {}): Promise<Payment> {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment || (!system && payment.toParty !== userId)) throw new SocialError('We couldn’t find that payment', 404);
  await warmLedger();
  const fromName = await nameOf(payment.fromParty);
  const confirmed = await inTransaction(async (db) => {
    // The status check in the update makes a double confirmation a no-op.
    const { count } = await db.payment.updateMany({ where: { id: paymentId, status: 'pending' }, data: { status: 'confirmed', confirmedAt: new Date() } });
    if (!count) return false;
    for (const a of payment.allocations as unknown as Allocation[]) await db.debt.updateMany({ where: { id: a.debtId }, data: { paid: { increment: a.amount } } });
    if ((await ledgerUsers([payment.toParty], db)).has(payment.toParty)) {
      await db.transaction.createMany({
        data: [await transferRow('transfer_in', { userId: payment.toParty, amount: payment.amount, date: todayUtcNoon(), currency: payment.currency, note: `${fromName} paid you back`, sharedRef: `pay:${payment.id}` })],
      });
    }
    return true;
  });
  if (!confirmed) return payment;
  if (payment.createdById === payment.toParty && !isGuest(payment.fromParty)) {
    await tell(payment.fromParty, 'settle_confirmed', { title: `${await nameOf(payment.toParty)} marked ${money(payment.amount, payment.currency)} as received`, body: 'Your balance is up to date.', link: '/friends?tab=feed', dedupeKey: `paid:${payment.id}` });
  }
  if (payment.createdById === payment.fromParty && payment.fromParty !== payment.toParty) {
    await tell(payment.fromParty, 'settle_confirmed', { title: `${await nameOf(payment.toParty)} got your ${money(payment.amount, payment.currency)}`, body: 'Settled. Nice one.', link: '/friends', dedupeKey: `paid:${payment.id}` });
  }
  return { ...payment, status: 'confirmed' };
}

export async function rejectPayment(userId: string, paymentId: string) {
  const payment = await prisma.payment.findFirst({ where: { id: paymentId, toParty: userId, status: 'pending' } });
  if (!payment) throw new SocialError('We couldn’t find that payment', 404);
  const rejected = await inTransaction(async (db) => {
    const { count } = await db.payment.updateMany({ where: { id: paymentId, status: 'pending' }, data: { status: 'rejected' } });
    if (count) await db.transaction.deleteMany({ where: { sharedRef: `pay:${paymentId}` } });
    return count > 0;
  });
  if (!rejected) throw new SocialError('That payment is already sorted', 409);
  await tell(payment.fromParty, 'split_disputed', { title: `${await nameOf(userId)} hasn’t seen that payment`, body: `${money(payment.amount, payment.currency)} is still open.`, link: '/friends?tab=debts' });
}

/** After a week of silence, splits count as accepted and payments as received. */
export async function autoResolve(now = new Date()) {
  const cutoff = new Date(now.getTime() - 7 * 86_400_000);
  await prisma.expenseShare.updateMany({ where: { status: 'pending', expense: { updatedAt: { lt: cutoff } } }, data: { status: 'accepted', respondedAt: now } });
  const stale = await prisma.payment.findMany({ where: { status: 'pending', createdAt: { lt: cutoff } }, take: 200 });
  for (const p of stale) await confirmPayment(p.toParty, p.id, { system: true }).catch((err) => console.error(`Auto-confirming payment ${p.id} failed:`, err));
}

/** Everything the two of you (or you and everyone) still owe. */
export async function openDebts(userId: string) {
  const debts = await prisma.debt.findMany({ where: { OR: [{ creditor: userId }, { debtor: userId }] }, orderBy: { createdAt: 'desc' } });
  return debts.filter((d) => remaining(d) > 0);
}

export async function friendBalances(userId: string) {
  const net = netByParty(await openDebts(userId), userId);
  const info = await partyInfo(Object.keys(net));
  const people = Object.entries(net)
    .filter(([, v]) => v !== 0)
    .map(([party, v]) => ({ ...info.get(party)!, net: v }))
    .filter((p) => p.name)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  return {
    people,
    owedToYou: round2(people.reduce((s, p) => s + Math.max(0, p.net), 0)),
    youOwe: round2(people.reduce((s, p) => s + Math.max(0, -p.net), 0)),
  };
}

export { purgeSocial } from './purge';

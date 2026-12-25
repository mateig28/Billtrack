// Removes what an account leaves in other people's data. Most shared tables point at "parties" (a user id or
// "g:<guestId>") rather than a foreign key, so the database can't cascade them: this does it, before the user
// row itself is deleted. Friends can delete their accounts at the same moment, so rows are changed with updateMany
// and deleteMany, which don't mind when one is already gone.
import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { guestParty } from './constants';

const json = (v: unknown) => v as Prisma.InputJsonValue;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Cleans up after `userIds`, demo test friends included. The caller deletes `userIds` themselves afterwards. */
export async function purgeSocial(userIds: string[]) {
  if (!userIds.length) return;
  const bots = (await prisma.user.findMany({ where: { isBot: true, demoOwnerId: { in: userIds }, id: { notIn: userIds } }, select: { id: true } })).map((b) => b.id);
  const ids = [...userIds, ...bots];
  const gone = new Set(ids);
  const guests = (await prisma.guest.findMany({ where: { ownerId: { in: ids } }, select: { id: true } })).map((g) => guestParty(g.id));
  const parties = [...ids, ...guests];
  const goneParty = new Set(parties);

  const expenses = (await prisma.sharedExpense.findMany({ where: { OR: [{ payer: { in: parties } }, { creatorId: { in: ids } }] }, select: { id: true } })).map((e) => e.id);
  const debtWhere: Prisma.DebtWhereInput = { OR: [{ creditor: { in: parties } }, { debtor: { in: parties } }, { createdById: { in: ids } }, { expenseId: { in: expenses } }] };
  const paymentWhere: Prisma.PaymentWhereInput = { OR: [{ fromParty: { in: parties } }, { toParty: { in: parties } }, { createdById: { in: ids } }] };
  const debts = (await prisma.debt.findMany({ where: debtWhere, select: { id: true } })).map((d) => d.id);
  const payments = (await prisma.payment.findMany({ where: paymentWhere, select: { id: true } })).map((p) => p.id);

  await forgetInNotifications(ids, parties, [...expenses, ...debts, ...payments]);
  await unlockOthersRows(ids, expenses, debts, payments);
  await forgetInItems(goneParty, parties, expenses);

  await prisma.$transaction([
    prisma.debt.deleteMany({ where: debtWhere }),
    prisma.payment.deleteMany({ where: paymentWhere }),
    prisma.expenseShare.deleteMany({ where: { party: { in: parties } } }),
    prisma.sharedExpense.deleteMany({ where: { id: { in: expenses } } }),
    prisma.friendship.deleteMany({ where: { OR: [{ requesterId: { in: ids } }, { addresseeId: { in: ids } }, { blockedById: { in: ids } }] } }),
    prisma.guest.updateMany({ where: { linkedUserId: { in: ids } }, data: { linkedUserId: null } }),
  ]);

  await leaveGroups(gone, goneParty, ids, parties);
  await leaveChallenges(gone, ids);
  if (bots.length) await prisma.user.deleteMany({ where: { id: { in: bots } } });
}

/** Other people's ledger rows stay (their money really moved) but become ordinary, editable rows. */
async function unlockOthersRows(ids: string[], expenses: string[], debts: string[], payments: string[]) {
  const others = { userId: { notIn: ids } };
  const paid = payments.map((id) => `pay:${id}`);
  if (paid.length) {
    // These notes name the other side.
    await prisma.transaction.updateMany({ where: { ...others, sharedRef: { in: paid }, type: 'transfer_in' }, data: { note: 'A friend paid you back' } });
    await prisma.transaction.updateMany({ where: { ...others, sharedRef: { in: paid }, type: 'transfer_out' }, data: { note: 'Paid a friend back' } });
  }
  const refs = [...expenses.map((id) => `exp:${id}`), ...debts.map((id) => `debt:${id}`), ...paid];
  if (refs.length) await prisma.transaction.updateMany({ where: { ...others, sharedRef: { in: refs } }, data: { sharedRef: null } });
}

/** Deletes other people's notifications that name the account or point at something about to disappear. */
async function forgetInNotifications(ids: string[], parties: string[], removed: string[]) {
  const [accounts, friendships, memberships, challenges] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ids } }, select: { displayName: true, handle: true } }),
    prisma.friendship.findMany({ where: { OR: [{ requesterId: { in: ids } }, { addresseeId: { in: ids } }] }, select: { requesterId: true, addresseeId: true } }),
    prisma.groupMember.findMany({ where: { group: { members: { some: { party: { in: parties } } } } }, select: { party: true } }),
    prisma.challengeParticipant.findMany({ where: { challenge: { participants: { some: { userId: { in: ids } } } } }, select: { userId: true } }),
  ]);
  const connected = [...new Set([...friendships.flatMap((f) => [f.requesterId, f.addresseeId]), ...memberships.map((m) => m.party), ...challenges.map((c) => c.userId)])].filter((id) => !parties.includes(id));
  if (!connected.length) return;

  // Whole words only, so "Al" doesn't take "All square" with it.
  const names = accounts.flatMap((a) => [a.displayName, a.displayName?.split(' ')[0], a.handle?.split('~')[0]]).filter((n): n is string => !!n && n.length > 1);
  const named = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${names.map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'u') : null;
  const rows = await prisma.notification.findMany({ where: { userId: { in: connected } }, select: { id: true, title: true, body: true, link: true } });
  const drop = rows.filter((n) => named?.test(`${n.title} ${n.body}`) || removed.some((id) => n.link?.includes(id))).map((n) => n.id);
  if (drop.length) await prisma.notification.deleteMany({ where: { id: { in: drop } } });
}

/** Split-by-item lines on surviving expenses list who had each line. */
async function forgetInItems(goneParty: Set<string>, parties: string[], removed: string[]) {
  const rows = await prisma.sharedExpense.findMany({ where: { id: { notIn: removed }, shares: { some: { party: { in: parties } } } }, select: { id: true, items: true } });
  for (const row of rows) {
    if (!Array.isArray(row.items)) continue;
    const items = (row.items as { parties?: string[] }[]).map((i) => ({ ...i, parties: (i.parties ?? []).filter((p) => !goneParty.has(p)) }));
    await prisma.sharedExpense.updateMany({ where: { id: row.id }, data: { items: json(items) } });
  }
}

/** A group passes to another real member; without one it goes. Repeating bills drop the person. */
async function leaveGroups(gone: Set<string>, goneParty: Set<string>, ids: string[], parties: string[]) {
  const bots = new Set((await prisma.user.findMany({ where: { isBot: true }, select: { id: true } })).map((b) => b.id));
  const real = (party: string) => !goneParty.has(party) && !party.startsWith('g:') && !bots.has(party);

  const owned = await prisma.group.findMany({ where: { ownerId: { in: ids } }, include: { members: true } });
  const closing: string[] = [];
  for (const group of owned) {
    const heir = group.members.find((m) => !m.leftAt && real(m.party));
    if (heir) await prisma.group.updateMany({ where: { id: group.id }, data: { ownerId: heir.party } });
    else closing.push(group.id);
  }
  if (closing.length) {
    await prisma.$transaction([
      prisma.sharedExpense.updateMany({ where: { groupId: { in: closing } }, data: { groupId: null } }),
      prisma.debt.updateMany({ where: { groupId: { in: closing } }, data: { groupId: null } }),
      prisma.payment.updateMany({ where: { groupId: { in: closing } }, data: { groupId: null } }),
      prisma.group.deleteMany({ where: { id: { in: closing } } }),
    ]);
  }

  const bills = await prisma.groupBill.findMany({ where: { group: { members: { some: { party: { in: parties } } } } } });
  for (const bill of bills) {
    const split = (bill.parties as string[]).filter((p) => !goneParty.has(p));
    const touched = split.length !== (bill.parties as string[]).length || goneParty.has(bill.payer) || gone.has(bill.creatorId);
    if (!touched) continue;
    const creator = gone.has(bill.creatorId) ? bill.payer : bill.creatorId;
    if (goneParty.has(bill.payer) || split.length < 2 || (gone.has(bill.creatorId) && !real(creator))) await prisma.groupBill.deleteMany({ where: { id: bill.id } });
    else await prisma.groupBill.updateMany({ where: { id: bill.id }, data: { parties: json(split), creatorId: creator } });
  }
  await prisma.groupMember.deleteMany({ where: { party: { in: parties } } });
}

/** A challenge passes to another participant; cheers and saved snapshots from the account go. */
async function leaveChallenges(gone: Set<string>, ids: string[]) {
  const challenges = await prisma.challenge.findMany({
    where: { OR: [{ creatorId: { in: ids } }, { participants: { some: { userId: { in: ids } } } }] },
    include: { participants: { include: { user: { select: { isBot: true } } } } },
  });
  for (const challenge of challenges) {
    const others = challenge.participants.filter((p) => !gone.has(p.userId));
    const creator = gone.has(challenge.creatorId) ? others.find((p) => !p.user.isBot)?.userId : challenge.creatorId;
    if (!creator) {
      await prisma.challenge.deleteMany({ where: { id: challenge.id } });
      continue;
    }
    const config = challenge.config as { snapshots?: Record<string, string[]> };
    const snapshots = config.snapshots && Object.fromEntries(Object.entries(config.snapshots).filter(([id]) => !gone.has(id)));
    await prisma.challenge.updateMany({ where: { id: challenge.id }, data: { creatorId: creator, config: json(snapshots ? { ...config, snapshots } : config) } });
    for (const p of others) {
      if (!Array.isArray(p.reactions)) continue;
      const kept = (p.reactions as { from: string }[]).filter((r) => !gone.has(r.from));
      if (kept.length !== p.reactions.length) await prisma.challengeParticipant.updateMany({ where: { id: p.id }, data: { reactions: json(kept) } });
    }
  }
}

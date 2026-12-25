// What a person can see of the money they share. Everything here is scoped to `userId`:
// friends' balances, spending and goals never appear, only what the two of you are both part of.
import type { Debt, User } from '@prisma/client';
import { prisma } from '../db';
import { debtStatus, netByParty, nextDue, readInstallments, remaining, simplifyDebts, standings, type Allocation } from '../engine/shared';
import { round2 } from '../engine/math';
import { guestIdOf, guestParty, isGuest } from './constants';
import { readPaymentLinks } from './rules';
import { friendIds, openDebts, pairKey, partyInfo, SocialError, type PartyInfo } from './service';

const DAY = 86_400_000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

type People = Map<string, PartyInfo>;
const unknown = (party: string): PartyInfo => ({ party, name: 'Someone', handle: null, isGuest: isGuest(party), isBot: false });
const person = (people: People, party: string) => people.get(party) ?? unknown(party);

const debtParties = (debts: Debt[]) => debts.flatMap((d) => [d.creditor, d.debtor]);

export function debtView(d: Debt, me: string, people: People) {
  const owedToMe = d.creditor === me;
  return {
    id: d.id,
    direction: owedToMe ? ('owes_me' as const) : ('i_owe' as const),
    other: person(people, owedToMe ? d.debtor : d.creditor),
    amount: d.amount,
    paid: d.paid,
    forgiven: d.forgiven,
    left: remaining(d),
    currency: d.currency,
    reason: d.reason,
    dueDate: d.dueDate ? isoDay(d.dueDate) : null,
    next: nextDue(d),
    status: debtStatus(d),
    reminder: d.reminder,
    installments: readInstallments(d.installments),
    expenseId: d.expenseId,
    groupId: d.groupId,
    disputeNote: d.disputeNote,
    nudgedAt: d.nudgedAt,
    mine: d.createdById === me,
    createdAt: d.createdAt,
  };
}

export async function friendsOverview(userId: string) {
  const [rows, guests, debts] = await Promise.all([
    prisma.friendship.findMany({ where: { OR: [{ requesterId: userId }, { addresseeId: userId }] }, orderBy: { createdAt: 'desc' } }),
    prisma.guest.findMany({ where: { ownerId: userId, linkedUserId: null }, orderBy: { name: 'asc' } }),
    openDebts(userId),
  ]);
  const net = netByParty(debts, userId);
  const otherOf = (r: { requesterId: string; addresseeId: string }) => (r.requesterId === userId ? r.addresseeId : r.requesterId);
  const friendSet = new Set(rows.filter((r) => r.status === 'accepted').map(otherOf));
  // People you still share money with but aren't friends with (removed, or met through a group).
  const loose = Object.keys(net).filter((p) => net[p] !== 0 && !friendSet.has(p) && !isGuest(p));
  const people = await partyInfo([...rows.map(otherOf), ...loose, ...guests.map((g) => guestParty(g.id))]);
  const withNet = (party: string) => ({ ...person(people, party), net: net[party] ?? 0 });
  const byBalance = (a: { net: number; name: string }, b: { net: number; name: string }) => Math.abs(b.net) - Math.abs(a.net) || a.name.localeCompare(b.name);
  const requests = (mine: boolean) => rows.filter((r) => r.status === 'pending' && (r.requesterId === userId) === mine).map((r) => ({ id: r.id, ...person(people, otherOf(r)) }));
  const all = [...friendSet, ...guests.map((g) => guestParty(g.id))];
  const amounts = Object.values(net);
  return {
    friends: [...friendSet].map(withNet).sort(byBalance),
    guests: guests.map((g) => withNet(guestParty(g.id))).sort(byBalance),
    others: loose.map(withNet),
    incoming: requests(false),
    outgoing: requests(true),
    blocked: rows.filter((r) => r.status === 'blocked' && r.blockedById === userId).map((r) => person(people, otherOf(r))),
    owedToYou: round2(amounts.reduce((s, v) => s + Math.max(0, v), 0)),
    youOwe: round2(amounts.reduce((s, v) => s + Math.max(0, -v), 0)),
    empty: all.length === 0,
  };
}

export async function debtsList(userId: string) {
  const debts = await prisma.debt.findMany({ where: { OR: [{ creditor: userId }, { debtor: userId }] }, orderBy: { createdAt: 'desc' }, take: 400 });
  const people = await partyInfo(debtParties(debts));
  const views = debts.map((d) => debtView(d, userId, people));
  return {
    // Soonest deadline first, then the newest.
    open: views.filter((d) => d.left > 0).sort((a, b) => (a.next?.date ?? '9999').localeCompare(b.next?.date ?? '9999')),
    closed: views.filter((d) => d.left <= 0).slice(0, 40),
  };
}

export async function debtDetail(userId: string, id: string) {
  const debt = await prisma.debt.findFirst({ where: { id, OR: [{ creditor: userId }, { debtor: userId }] } });
  if (!debt) throw new SocialError('We couldn’t find that debt', 404);
  const [people, payments] = await Promise.all([
    partyInfo([debt.creditor, debt.debtor]),
    prisma.payment.findMany({ where: { OR: [{ fromParty: debt.debtor, toParty: debt.creditor }, { fromParty: debt.creditor, toParty: debt.debtor }] }, orderBy: { createdAt: 'asc' } }),
  ]);
  const timeline: { at: Date; text: string; amount?: number; state?: string }[] = [{ at: debt.createdAt, text: debt.expenseId ? 'Added from a split' : 'Written down', amount: debt.amount }];
  for (const p of payments) {
    const part = (p.allocations as unknown as Allocation[]).find((a) => a.debtId === debt.id);
    if (!part) continue;
    const payer = p.fromParty === userId ? 'You' : person(people, p.fromParty).name;
    const state = p.status === 'pending' ? 'waiting for confirmation' : p.status === 'rejected' ? 'not received' : undefined;
    timeline.push({ at: p.confirmedAt ?? p.createdAt, text: p.fromParty === debt.debtor ? `${payer} paid back` : 'Cancelled out against what ran the other way', amount: part.amount, state });
  }
  if (debt.nudgedAt) timeline.push({ at: debt.nudgedAt, text: debt.creditor === userId ? 'You sent a nudge' : 'You got a nudge' });
  if (debt.forgiven > 0) timeline.push({ at: debt.updatedAt, text: 'Forgiven', amount: debt.forgiven });
  if (debt.disputeNote) timeline.push({ at: debt.updatedAt, text: `Disputed: “${debt.disputeNote}”` });
  return { ...debtView(debt, userId, people), timeline: timeline.sort((a, b) => a.at.getTime() - b.at.getTime()) };
}

export async function expenseDetail(userId: string, id: string) {
  const e = await prisma.sharedExpense.findUnique({ where: { id }, include: { shares: true } });
  const member = e?.groupId ? await prisma.groupMember.count({ where: { groupId: e.groupId, party: userId, leftAt: null } }) : 0;
  if (!e || !(e.payer === userId || e.creatorId === userId || member || e.shares.some((s) => s.party === userId))) throw new SocialError('We couldn’t find that split', 404);
  const [people, category, group, paid] = await Promise.all([
    partyInfo([e.payer, e.creatorId, ...e.shares.map((s) => s.party)]),
    prisma.category.findUnique({ where: { id: e.categoryId }, select: { id: true, name: true, icon: true, color: true } }),
    e.groupId ? prisma.group.findUnique({ where: { id: e.groupId }, select: { id: true, name: true, emoji: true } }) : null,
    prisma.debt.count({ where: { expenseId: id, paid: { gt: 0 } } }),
  ]);
  const myShare = e.shares.find((s) => s.party === userId);
  return {
    id: e.id,
    description: e.description,
    amount: e.amount,
    currency: e.currency,
    date: isoDay(e.date),
    method: e.method,
    note: e.note,
    items: e.items,
    category,
    group,
    payer: person(people, e.payer),
    creator: person(people, e.creatorId),
    shares: e.shares.map((s) => ({ ...person(people, s.party), amount: s.amount, status: s.status, disputeNote: s.disputeNote })),
    myStatus: myShare?.status ?? null,
    canRespond: !!myShare && e.creatorId !== userId,
    canEdit: e.creatorId === userId && !paid,
    canDelete: e.creatorId === userId && !paid,
    locked: e.creatorId === userId && paid > 0,
    fromTransaction: !!e.sourceTxId,
  };
}

export interface ActionItem {
  kind: 'request' | 'share' | 'payment' | 'dispute' | 'due' | 'overdue';
  id: string;
  person: PartyInfo;
  title: string;
  amount?: number;
  currency?: string;
  date?: string;
  link: string;
}

/** Everything waiting for this person to do something. */
export async function actionItems(userId: string, now = new Date()): Promise<ActionItem[]> {
  const soon = isoDay(new Date(now.getTime() + 3 * DAY));
  const [requests, shares, payments, disputes, debts] = await Promise.all([
    prisma.friendship.findMany({ where: { addresseeId: userId, status: 'pending' } }),
    prisma.expenseShare.findMany({ where: { party: userId, status: 'pending' }, include: { expense: true }, take: 50 }),
    prisma.payment.findMany({ where: { toParty: userId, status: 'pending' } }),
    prisma.expenseShare.findMany({ where: { status: 'disputed', expense: { creatorId: userId } }, include: { expense: true }, take: 50 }),
    openDebts(userId),
  ]);
  const people = await partyInfo([...requests.map((r) => r.requesterId), ...shares.map((s) => s.expense.creatorId), ...payments.map((p) => p.fromParty), ...disputes.map((s) => s.party), ...debtParties(debts)]);
  const out: ActionItem[] = [];
  for (const r of requests) out.push({ kind: 'request', id: r.id, person: person(people, r.requesterId), title: 'wants to be friends', link: '/friends' });
  for (const p of payments) out.push({ kind: 'payment', id: p.id, person: person(people, p.fromParty), title: 'says they paid you', amount: p.amount, currency: p.currency, link: '/friends?tab=feed&filter=action' });
  for (const s of shares) out.push({ kind: 'share', id: s.expenseId, person: person(people, s.expense.creatorId), title: s.expense.description, amount: s.amount, currency: s.expense.currency, link: `/friends?expense=${s.expenseId}` });
  for (const s of disputes) out.push({ kind: 'dispute', id: s.expenseId, person: person(people, s.party), title: `disputes “${s.expense.description}”: ${s.disputeNote ?? ''}`, amount: s.amount, currency: s.expense.currency, link: `/friends?expense=${s.expenseId}` });
  for (const d of debts) {
    const next = nextDue(d);
    if (!next || d.disputeNote) continue;
    const overdue = next.date < isoDay(now);
    const view = debtView(d, userId, people);
    const base = { id: d.id, person: view.other, title: d.reason, amount: next.amount, currency: d.currency, date: next.date, link: `/friends?tab=debts&debt=${d.id}` };
    if (view.direction === 'i_owe' && next.date <= soon) out.push({ kind: 'due', ...base });
    else if (view.direction === 'owes_me' && overdue) out.push({ kind: 'overdue', ...base });
  }
  return out;
}

export interface FeedItem {
  id: string;
  kind: 'expense' | 'payment' | 'debt' | 'nudge' | 'challenge';
  at: Date;
  title: string;
  detail: string;
  amount?: number;
  currency?: string;
  groupId: string | null;
  /** Other people involved. */
  parties: string[];
  link: string;
}

export async function feedItems(userId: string, limit = 60): Promise<FeedItem[]> {
  const [expenses, payments, debts, nudged, challenges] = await Promise.all([
    prisma.sharedExpense.findMany({ where: { OR: [{ payer: userId }, { creatorId: userId }, { shares: { some: { party: userId } } }] }, include: { shares: true }, orderBy: { createdAt: 'desc' }, take: limit }),
    prisma.payment.findMany({ where: { OR: [{ fromParty: userId }, { toParty: userId }] }, orderBy: { createdAt: 'desc' }, take: limit }),
    prisma.debt.findMany({ where: { expenseId: null, OR: [{ creditor: userId }, { debtor: userId }] }, orderBy: { createdAt: 'desc' }, take: limit }),
    prisma.debt.findMany({ where: { nudgedAt: { not: null }, OR: [{ creditor: userId }, { debtor: userId }] }, orderBy: { nudgedAt: 'desc' }, take: 15 }),
    prisma.challenge.findMany({ where: { participants: { some: { userId, status: { not: 'declined' } } } }, include: { participants: true }, orderBy: { createdAt: 'desc' }, take: 10 }),
  ]);
  const shared = challenges.filter((c) => c.participants.length > 1);
  const people = await partyInfo([
    ...expenses.flatMap((e) => [e.payer, ...e.shares.map((s) => s.party)]),
    ...payments.flatMap((p) => [p.fromParty, p.toParty]),
    ...debtParties([...debts, ...nudged]),
    ...shared.flatMap((c) => c.participants.map((p) => p.userId)),
  ]);
  const name = (p: string) => (p === userId ? 'You' : person(people, p).name);
  const lower = (p: string) => (p === userId ? 'you' : person(people, p).name);
  const others = (list: string[]) => [...new Set(list)].filter((p) => p !== userId);
  const items: FeedItem[] = [
    ...expenses.map((e): FeedItem => ({
      id: `e:${e.id}`, kind: 'expense', at: e.createdAt, title: e.description, detail: `${name(e.payer)} paid · split ${e.shares.length} ${e.shares.length === 1 ? 'way' : 'ways'}`,
      amount: e.amount, currency: e.currency, groupId: e.groupId, parties: others([e.payer, ...e.shares.map((s) => s.party)]), link: `/friends?expense=${e.id}`,
    })),
    ...payments.map((p): FeedItem => ({
      id: `p:${p.id}`, kind: 'payment', at: p.createdAt, title: `${name(p.fromParty)} paid ${lower(p.toParty)}`,
      detail: p.status === 'pending' ? 'Waiting for confirmation' : p.status === 'rejected' ? 'Marked as not received' : 'Settled',
      amount: p.amount, currency: p.currency, groupId: p.groupId, parties: others([p.fromParty, p.toParty]), link: '/friends?tab=feed',
    })),
    ...debts.map((d): FeedItem => ({
      id: `d:${d.id}`, kind: 'debt', at: d.createdAt, title: `${name(d.debtor)} ${d.debtor === userId ? 'owe' : 'owes'} ${lower(d.creditor)}`,
      detail: `${d.reason}${remaining(d) <= 0 ? ' · settled' : debtStatus(d) === 'overdue' ? ' · overdue' : ''}`,
      amount: d.amount, currency: d.currency, groupId: d.groupId, parties: others([d.creditor, d.debtor]), link: `/friends?tab=debts&debt=${d.id}`,
    })),
    ...nudged.map((d): FeedItem => ({
      id: `n:${d.id}`, kind: 'nudge', at: d.nudgedAt!, title: d.creditor === userId ? `You nudged ${lower(d.debtor)}` : `${name(d.creditor)} nudged you`, detail: d.reason,
      groupId: d.groupId, parties: others([d.creditor, d.debtor]), link: `/friends?tab=debts&debt=${d.id}`,
    })),
    ...shared.map((c): FeedItem => ({
      id: `c:${c.id}`, kind: 'challenge', at: c.createdAt, title: c.title, detail: `Challenge with ${others(c.participants.map((p) => p.userId)).map(lower).join(', ')}`,
      groupId: null, parties: others(c.participants.map((p) => p.userId)), link: '/goals?tab=challenges',
    })),
  ];
  return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}

export async function personProfile(userId: string, party: string) {
  const [friendship, guest, debts, mine] = await Promise.all([
    isGuest(party) ? null : prisma.friendship.findUnique({ where: { pairKey: pairKey(userId, party) } }),
    isGuest(party) ? prisma.guest.findFirst({ where: { id: guestIdOf(party), ownerId: userId } }) : null,
    prisma.debt.findMany({ where: { OR: [{ creditor: userId, debtor: party }, { creditor: party, debtor: userId }] }, orderBy: { createdAt: 'desc' } }),
    prisma.groupMember.findMany({ where: { party: userId, leftAt: null }, select: { groupId: true } }),
  ]);
  const groups = await prisma.group.findMany({ where: { id: { in: mine.map((m) => m.groupId) }, members: { some: { party, leftAt: null } } }, select: { id: true, name: true, emoji: true } });
  const isFriend = friendship?.status === 'accepted';
  if (party === userId || !(isFriend || guest || debts.length || groups.length)) throw new SocialError('We couldn’t find them', 404);
  const [people, user, feed, challenges] = await Promise.all([
    partyInfo([party, userId]),
    isFriend ? prisma.user.findUnique({ where: { id: party }, select: { paymentLinks: true } }) : null,
    feedItems(userId, 80),
    isGuest(party)
      ? []
      : prisma.challenge.findMany({ where: { AND: [{ participants: { some: { userId } } }, { participants: { some: { userId: party } } }] }, select: { id: true, title: true }, orderBy: { createdAt: 'desc' }, take: 5 }),
  ]);
  return {
    person: person(people, party),
    isFriend,
    net: netByParty(debts, userId)[party] ?? 0,
    links: readPaymentLinks(user?.paymentLinks),
    groups,
    debts: debts.filter((d) => remaining(d) > 0).map((d) => debtView(d, userId, people)),
    activity: feed.filter((f) => f.parties.includes(party)).slice(0, 15),
    challenges,
  };
}

/** A group you are in, or a 404. */
export async function myGroup(userId: string, id: string) {
  const group = await prisma.group.findFirst({ where: { id, members: { some: { party: userId, leftAt: null } } }, include: { members: true, bills: { orderBy: { createdAt: 'asc' } } } });
  if (!group) throw new SocialError('That group isn’t yours', 404);
  return group;
}

export async function groupsList(userId: string) {
  const groups = await prisma.group.findMany({
    where: { members: { some: { party: userId, leftAt: null } } },
    include: { members: { where: { leftAt: null } } },
    orderBy: { createdAt: 'desc' },
  });
  const debts = await prisma.debt.findMany({ where: { groupId: { in: groups.map((g) => g.id) } } });
  return groups
    .map((g) => {
      const net = standings(debts.filter((d) => d.groupId === g.id));
      return { id: g.id, name: g.name, emoji: g.emoji, type: g.type, closed: !!g.closedAt, members: g.members.length, net: net[userId] ?? 0, settled: Object.values(net).every((v) => v === 0) };
    })
    .sort((a, b) => Number(a.closed) - Number(b.closed));
}

export async function groupView(userId: string, id: string) {
  const group = await myGroup(userId, id);
  const [debts, expenses, categories] = await Promise.all([
    prisma.debt.findMany({ where: { groupId: id } }),
    prisma.sharedExpense.findMany({ where: { groupId: id }, include: { shares: true }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] }),
    prisma.category.findMany({ where: { type: 'expense' }, select: { id: true, name: true, color: true, icon: true } }),
  ]);
  const current = group.members.filter((m) => !m.leftAt).map((m) => m.party);
  const net = standings(debts);
  const people = await partyInfo([...group.members.map((m) => m.party), ...expenses.flatMap((e) => [e.payer, ...e.shares.map((s) => s.party)]), ...debtParties(debts)]);
  const sums = (key: (e: (typeof expenses)[number]) => string) => {
    const out = new Map<string, number>();
    for (const e of expenses) out.set(key(e), round2((out.get(key(e)) ?? 0) + e.amount));
    return [...out];
  };
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  return {
    id: group.id,
    name: group.name,
    emoji: group.emoji,
    type: group.type,
    closed: !!group.closedAt,
    isAdmin: group.ownerId === userId,
    members: current
      .map((party) => ({ ...person(people, party), net: net[party] ?? 0, isMe: party === userId, isOwner: party === group.ownerId }))
      .sort((a, b) => Number(b.isMe) - Number(a.isMe) || b.net - a.net),
    transfers: simplifyDebts(net).map((t) => ({ ...t, from: person(people, t.from), to: person(people, t.to) })),
    expenses: expenses.slice(0, 60).map((e) => ({
      id: e.id,
      description: e.description,
      amount: e.amount,
      currency: e.currency,
      date: isoDay(e.date),
      payer: person(people, e.payer),
      myShare: e.shares.find((s) => s.party === userId)?.amount ?? 0,
      category: categoryById.get(e.categoryId) ?? null,
    })),
    stats: {
      total: round2(expenses.reduce((s, e) => s + e.amount, 0)),
      mine: round2(expenses.reduce((s, e) => s + (e.shares.find((x) => x.party === userId)?.amount ?? 0), 0)),
      count: expenses.length,
      byCategory: sums((e) => categoryById.get(e.categoryId)?.name ?? 'Other').map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
      byMonth: sums((e) => isoDay(e.date).slice(0, 7)).map(([month, total]) => ({ month, total })).sort((a, b) => a.month.localeCompare(b.month)).slice(-6),
    },
    bills: group.bills.map((b) => ({
      id: b.id,
      name: b.name,
      amount: b.amount,
      categoryId: b.categoryId,
      dayOfMonth: b.dayOfMonth,
      nextDate: isoDay(b.nextDate),
      payer: person(people, b.payer),
      parties: b.parties as string[],
      active: b.active,
      canEdit: b.creatorId === userId || group.ownerId === userId,
    })),
  };
}

/** Home cards: the two totals and what falls due within a week (or already has). */
export async function homeSummary(userId: string, now = new Date()) {
  const debts = await openDebts(userId);
  const net = Object.values(netByParty(debts, userId));
  const horizon = isoDay(new Date(now.getTime() + 7 * DAY));
  const people = await partyInfo(debtParties(debts));
  const due = debts
    .filter((d) => !d.disputeNote && (nextDue(d)?.date ?? '9999') <= horizon)
    .map((d) => debtView(d, userId, people))
    .sort((a, b) => a.next!.date.localeCompare(b.next!.date))
    .map((d) => ({ id: d.id, name: d.other.name, reason: d.reason, direction: d.direction, amount: d.next!.amount, currency: d.currency, date: d.next!.date, overdue: d.next!.date < isoDay(now) }));
  return {
    owedToYou: round2(net.reduce((s, v) => s + Math.max(0, v), 0)),
    youOwe: round2(net.reduce((s, v) => s + Math.max(0, -v), 0)),
    due,
  };
}

/** Who you can put on a new split or IOU: friends and your guests. */
export async function contacts(userId: string) {
  const [ids, guests] = await Promise.all([friendIds(userId), prisma.guest.findMany({ where: { ownerId: userId, linkedUserId: null }, orderBy: { name: 'asc' } })]);
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, currency: true, isBot: true } });
  const currencyOf = new Map(users.map((u: Pick<User, 'id' | 'currency' | 'isBot'>) => [u.id, u.isBot ? null : u.currency]));
  const people = await partyInfo([...ids, ...guests.map((g) => guestParty(g.id))]);
  return [...people.values()].map((p) => ({ ...p, currency: currencyOf.get(p.party) ?? null })).sort((a, b) => a.name.localeCompare(b.name));
}


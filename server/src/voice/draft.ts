// From parsed words to a review card: real categories, real people, sensible dates.
import { prisma } from '../db';
import { merchantKey } from '../import/normalize';
import { friendIds, partyInfo } from '../social/service';
import { FRIENDS_CATEGORY, guestParty } from '../social/constants';
import { validDay } from './dates';
import { cleanHandle, plain, resolveName } from './names';
import type { DraftItem, KnownPerson, ParsedItem } from './types';

export interface VoiceCategory {
  id: string;
  name: string;
  type: string;
}

/** Accepted friends and the person's own guests: names only, nothing about their money. */
export async function knownPeople(userId: string): Promise<KnownPerson[]> {
  const [ids, guests] = await Promise.all([friendIds(userId), prisma.guest.findMany({ where: { ownerId: userId }, orderBy: { createdAt: 'asc' } })]);
  const info = await partyInfo(ids);
  const friends = [...info.values()].map((p) => ({ party: p.party, name: p.name.split('~')[0], handle: cleanHandle(p.handle), isGuest: false }));
  // A guest who has since joined and become a friend is that friend.
  const own = guests.filter((g) => !g.linkedUserId || !ids.includes(g.linkedUserId)).map((g) => ({ party: guestParty(g.id), name: g.name, handle: null, isGuest: true }));
  return [...friends, ...own];
}

export const categoryList = (): Promise<VoiceCategory[]> =>
  prisma.category.findMany({ where: { name: { not: FRIENDS_CATEGORY } }, select: { id: true, name: true, type: true }, orderBy: { sortOrder: 'asc' } });

export function toDraft(item: ParsedItem, ctx: { today: string; categories: VoiceCategory[]; people: KnownPerson[]; rules: Map<string, string> }): DraftItem {
  const type = item.kind === 'income' ? 'income' : 'expense';
  const ofType = ctx.categories.filter((c) => c.type === type);
  const fallback = ofType.find((c) => c.name === (type === 'income' ? 'Other Income' : 'Other'));
  const label = (item.merchant || item.title || '').trim().slice(0, 80);
  // What the person chose for this shop before beats a guess.
  const remembered = ofType.find((c) => c.id === ctx.rules.get(merchantKey(label)));
  const category = item.kind === 'iou' ? undefined : (remembered ?? ofType.find((c) => c.name.toLowerCase() === item.category?.toLowerCase()) ?? fallback);

  const names = [...new Map(item.people.map((n) => [plain(n), n.trim().slice(0, 40)])).values()].filter((n) => n && !['me', 'i', 'myself'].includes(plain(n)));
  const people = names.slice(0, item.kind === 'iou' ? 1 : 15).map((n) => resolveName(n, ctx.people));
  const kind = item.kind === 'split' && !people.length ? 'expense' : item.kind;
  const payerAt = item.payer && plain(item.payer) !== 'me' ? names.findIndex((n) => plain(n) === plain(item.payer!)) : -1;

  const amount = item.amount !== null && Number.isFinite(item.amount) && item.amount !== 0 ? Math.round(Math.abs(item.amount) * 100) / 100 : null;
  let date = validDay(item.date) ?? ctx.today;
  // Only plain records can be planned ahead.
  if (date > ctx.today && kind !== 'expense' && kind !== 'income') date = ctx.today;
  const payer = kind === 'split' && payerAt >= 0 && payerAt < people.length ? payerAt : 'me';

  return {
    kind,
    amount,
    description: label || (kind === 'iou' ? 'IOU' : (category?.name ?? 'Expense')),
    categoryId: category?.id ?? null,
    date,
    paymentMethod: item.paymentMethod ?? 'card',
    people,
    payer,
    includeMe: payer !== 'me' || item.includeMe !== false,
    direction: item.direction ?? 'owes_me',
    dueDate: kind === 'iou' ? validDay(item.dueDate) : null,
    moneyMoved: kind === 'iou' && item.lentNow,
  };
}

export async function buildDrafts(userId: string, items: ParsedItem[], today: string, categories: VoiceCategory[], people: KnownPerson[]): Promise<DraftItem[]> {
  const keys = items.map((i) => merchantKey((i.merchant || i.title || '').trim()));
  const rules = await prisma.merchantRule.findMany({ where: { userId, pattern: { in: keys } }, select: { pattern: true, categoryId: true } });
  const ctx = { today, categories, people, rules: new Map(rules.map((r) => [r.pattern, r.categoryId])) };
  return items.map((i) => toDraft(i, ctx));
}

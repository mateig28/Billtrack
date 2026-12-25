// "Save all": plain records are checked like POST /api/finance/transactions; shared money goes through social/service.
import { prisma } from '../db';
import { amountField, categoryOfType, dateField, paymentMethodField, WRONG_CATEGORY } from '../lib/fields';
import { z } from '../lib/http';
import { createDebt, createExpense, SocialError } from '../social/service';
import { guestParty } from '../social/constants';
import { plain } from './names';
import type { PartyRef } from './types';

const MAX_GUESTS = 200;

const partyRef = z.union([
  z.object({ party: z.string().min(1).max(60) }),
  z.object({ guestName: z.string().trim().min(1, 'Give them a name').max(40, 'Keep names under 40 characters') }),
], { error: 'Pick who that is' });

const base = {
  amount: amountField('Add an amount'),
  description: z.string().trim().min(1, 'Say what it was for').max(80, 'Keep it under 80 characters'),
  date: dateField(),
};
const category = z.string({ error: 'Pick a category' }).min(1, 'Pick a category');

export const itemSchema = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.enum(['expense', 'income']), categoryId: category, paymentMethod: paymentMethodField }),
  z.object({
    ...base,
    kind: z.literal('split'),
    categoryId: category,
    people: z.array(partyRef).min(1, 'Pick who you’re splitting with').max(15, 'That’s a big table. Keep it to 15.'),
    payer: z.union([z.literal('me'), partyRef]),
    includeMe: z.boolean(),
  }),
  z.object({
    ...base,
    kind: z.literal('iou'),
    person: partyRef,
    direction: z.enum(['i_owe', 'owes_me']),
    dueDate: dateField().nullish(),
    moneyMoved: z.boolean().optional(),
  }),
]);

/** Turns picks into party ids; a new name becomes one guest, however many items mention it. */
function partyResolver(userId: string) {
  return async (ref: PartyRef): Promise<string> => {
    if ('party' in ref) return ref.party;
    const guests = await prisma.guest.findMany({ where: { ownerId: userId }, select: { id: true, name: true } });
    const found = guests.find((g) => plain(g.name) === plain(ref.guestName));
    if (found) return guestParty(found.id);
    if (guests.length >= MAX_GUESTS) throw new SocialError('You have a lot of guests already. Pick one of them.');
    return guestParty((await prisma.guest.create({ data: { ownerId: userId, name: ref.guestName.trim() } })).id);
  };
}

async function saveOne(userId: string, currency: string, resolve: (ref: PartyRef) => Promise<string>, raw: unknown, today: string): Promise<void> {
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success) throw new SocialError(parsed.error.issues[0]?.message ?? 'Check this one');
  const item = parsed.data;

  if (item.kind !== 'split' && item.kind !== 'iou') {
    if (!(await categoryOfType(item.categoryId, item.kind))) throw new SocialError(WRONG_CATEGORY.error);
    await prisma.transaction.create({
      data: {
        userId,
        type: item.kind,
        amount: item.amount,
        currency,
        merchant: item.description,
        categoryId: item.categoryId,
        date: item.date,
        paymentMethod: item.paymentMethod,
        isPending: item.date.toISOString().slice(0, 10) > today,
        source: 'manual',
      },
    });
    return;
  }

  if (item.kind === 'split') {
    // Checked before any guest is created.
    if (!(await categoryOfType(item.categoryId, 'expense'))) throw new SocialError('Pick a spending category');
    if (item.payer !== 'me' && !item.includeMe) throw new SocialError('If someone else paid, you need a share in it');
    const others: string[] = [];
    for (const ref of item.people) others.push(await resolve(ref));
    const payer = item.payer === 'me' ? userId : await resolve(item.payer);
    const parties = [...new Set([...(item.includeMe ? [userId] : []), ...others, ...(payer !== userId ? [payer] : [])])].filter((p) => item.includeMe || p !== userId);
    await createExpense(userId, { payer, amount: item.amount, description: item.description, categoryId: item.categoryId, date: item.date, method: 'equal', parties });
    return;
  }

  await createDebt(userId, {
    direction: item.direction,
    other: await resolve(item.person),
    amount: item.amount,
    reason: item.description,
    dueDate: item.dueDate ?? null,
    moneyMoved: item.moneyMoved,
  });
}

/** Each item stands on its own, so one that needs fixing doesn't hold back the rest. */
export async function saveItems(userId: string, items: unknown[], today: string): Promise<{ saved: number[]; errors: { index: number; message: string }[] }> {
  const { currency } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true } });
  const resolve = partyResolver(userId);
  const saved: number[] = [];
  const errors: { index: number; message: string }[] = [];
  for (const [index, item] of items.entries()) {
    try {
      await saveOne(userId, currency, resolve, item, today);
      saved.push(index);
    } catch (err) {
      if (!(err instanceof SocialError)) console.error('Saving a voice item failed:', err);
      errors.push({ index, message: err instanceof SocialError ? err.message : 'That one didn’t save. Try again.' });
    }
  }
  return { saved, errors };
}

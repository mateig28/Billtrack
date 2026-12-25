// Turns shared expenses, loans and payments into rows in each person's own transactions.
// See engine/shared.ts for the rules. Guests and bots have no rows of their own.
import type { Prisma, SharedExpense, ExpenseShare } from '@prisma/client';
import { prisma, type Db } from '../db';
import { round2 } from '../engine/math';
import { FRIENDS_CATEGORY, isGuest } from './constants';

// The two rows never change once made, so each server instance asks once.
const categoryIds = new Map<string, Promise<string>>();
function friendsCategoryId(type: 'income' | 'expense'): Promise<string> {
  let id = categoryIds.get(type);
  if (!id) {
    id = findOrCreate(type);
    categoryIds.set(type, id);
    id.catch(() => categoryIds.delete(type));
  }
  return id;
}
async function findOrCreate(type: 'income' | 'expense'): Promise<string> {
  const found = await prisma.category.findFirst({ where: { name: FRIENDS_CATEGORY, type }, select: { id: true } });
  if (found) return found.id;
  return (await prisma.category.create({ data: { name: FRIENDS_CATEGORY, type, icon: 'Users', color: 'chart-6', sortOrder: 99 }, select: { id: true } })).id;
}

/** Looks the two categories up ahead of a database transaction, which shouldn't wait on a second connection. */
export const warmLedger = () => Promise.all([friendsCategoryId('income'), friendsCategoryId('expense')]);

/** The parties among these that keep a ledger: real accounts that aren't bots. */
export async function ledgerUsers(parties: string[], db: Db = prisma): Promise<Set<string>> {
  const ids = [...new Set(parties.filter((p) => !isGuest(p)))];
  const rows = await db.user.findMany({ where: { id: { in: ids }, isBot: false }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

type Row = Prisma.TransactionCreateManyInput;
interface Base {
  userId: string;
  amount: number;
  date: Date;
  currency: string;
  note: string;
  sharedRef: string;
}

export async function transferRow(direction: 'transfer_in' | 'transfer_out', base: Base): Promise<Row> {
  const categoryId = await friendsCategoryId(direction === 'transfer_in' ? 'income' : 'expense');
  return { ...base, amount: round2(base.amount), type: direction, categoryId, paymentMethod: 'card', source: 'manual' };
}

export type ExpenseWithShares = SharedExpense & { shares: ExpenseShare[] };

/** Writes the rows for a shared expense. The payer's split-from transaction (if any) is shrunk to their share. */
export async function bookExpense(expense: ExpenseWithShares, db: Db): Promise<void> {
  const users = await ledgerUsers([expense.payer, ...expense.shares.map((s) => s.party)], db);
  const sharedRef = `exp:${expense.id}`;
  const shareOf = (p: string) => expense.shares.find((s) => s.party === p)?.amount ?? 0;
  const rows: Row[] = [];
  for (const userId of users) {
    const own = shareOf(userId);
    const base = { userId, date: expense.date, currency: expense.currency, sharedRef, note: expense.description };
    const spend: Row = { ...base, type: 'expense', amount: own, categoryId: expense.categoryId, paymentMethod: 'card', source: 'manual', merchant: null };
    if (userId === expense.payer) {
      const others = round2(expense.amount - own);
      if (expense.sourceTxId) {
        const source = await db.transaction.findFirst({ where: { id: expense.sourceTxId, userId }, select: { id: true, paymentMethod: true } });
        if (source) {
          if (own > 0) {
            await db.transaction.update({ where: { id: source.id }, data: { amount: own, sharedRef } });
            if (others > 0) rows.push({ ...(await transferRow('transfer_out', { ...base, amount: others })), paymentMethod: source.paymentMethod });
          } else {
            await db.transaction.update({ where: { id: source.id }, data: { type: 'transfer_out', categoryId: await friendsCategoryId('expense'), sharedRef } });
          }
          continue;
        }
      }
      if (own > 0) rows.push(spend);
      if (others > 0) rows.push(await transferRow('transfer_out', { ...base, amount: others }));
    } else if (own > 0) {
      // Someone else paid: it counts as spending now, and no cash has left yet.
      rows.push(spend, await transferRow('transfer_in', { ...base, amount: own }));
    }
  }
  if (rows.length) await db.transaction.createMany({ data: rows });
}

/** Removes the rows of a shared expense and puts a split-from transaction back as it was. */
export async function unbookExpense(expense: SharedExpense, db: Db): Promise<void> {
  const sharedRef = `exp:${expense.id}`;
  if (expense.sourceTxId) {
    await db.transaction.updateMany({
      where: { id: expense.sourceTxId, sharedRef },
      data: { type: 'expense', amount: expense.amount, categoryId: expense.categoryId, sharedRef: null },
    });
  }
  await db.transaction.deleteMany({ where: { sharedRef } });
}

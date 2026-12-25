// Vireo keeps one currency per person, and debts between two people only add up in the same one.
import { prisma } from '../db';
import { remaining } from '../engine/shared';
import { isGuest } from './constants';
import { SocialError } from './service';

/**
 * Switches everything a person has to a new currency; the figures stay, only the label changes.
 * Refused while money is open with a real friend, whose side would still be in the old one.
 */
export async function changeCurrency(userId: string, currency: string): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true } });
  if (user.currency === currency) return;
  const debts = await prisma.debt.findMany({ where: { OR: [{ creditor: userId }, { debtor: userId }] } });
  const other = (d: (typeof debts)[number]) => (d.creditor === userId ? d.debtor : d.creditor);
  const people = [...new Set(debts.map(other).filter((p) => !isGuest(p)))];
  const real = new Set((await prisma.user.findMany({ where: { id: { in: people }, isBot: false }, select: { id: true } })).map((u) => u.id));
  if (debts.some((d) => real.has(other(d)) && remaining(d) > 0)) throw new SocialError(`You still have open balances with friends in ${user.currency}. Settle those first, then switch.`, 409);
  const own = debts.filter((d) => !real.has(other(d)));
  await prisma.$transaction([
    prisma.debt.updateMany({ where: { id: { in: own.map((d) => d.id) } }, data: { currency } }),
    prisma.sharedExpense.updateMany({ where: { id: { in: own.flatMap((d) => d.expenseId ?? []) } }, data: { currency } }),
    prisma.transaction.updateMany({ where: { userId }, data: { currency } }),
    prisma.user.update({ where: { id: userId }, data: { currency } }),
  ]);
}

import { prisma } from '../db';
import { goalPurchases, splitSavings } from './goals';

type Method = 'cash' | 'card' | undefined;
type ByMethod = { paymentMethod: string | null; _sum: { amount: number | null } }[];

/**
 * Where the money is right now, all months together.
 * Available = money in − money out − money moved to savings; a goal bought from savings isn't taken off twice.
 */
export async function loadBalance(userId: string) {
  const [flows, deposits, purchases] = await Promise.all([
    prisma.transaction.groupBy({ by: ['type', 'paymentMethod', 'isPending'], where: { userId }, _sum: { amount: true } }),
    prisma.savingsDeposit.groupBy({ by: ['paymentMethod'], where: { userId }, _sum: { amount: true } }),
    prisma.transaction.groupBy({ by: ['paymentMethod'], where: { userId, ...goalPurchases }, _sum: { amount: true } }),
  ]);

  const flow = (type: string, isPending: boolean, method?: Method) =>
    flows.filter((f) => f.type === type && f.isPending === isPending && (!method || f.paymentMethod === method)).reduce((s, f) => s + (f._sum.amount ?? 0), 0);
  const by = (rows: ByMethod, method?: Method) => rows.filter((r) => !method || r.paymentMethod === method).reduce((s, r) => s + (r._sum.amount ?? 0), 0);

  const bought = by(purchases);
  const { savings, covered } = splitSavings(by(deposits), bought);
  const balance = (method?: Method) =>
    flow('income', false, method) +
    flow('transfer_in', false, method) -
    flow('transfer_out', false, method) -
    by(deposits, method) -
    flow('expense', false, method) +
    (bought > 0 ? (covered * by(purchases, method)) / bought : 0);

  return {
    totalIncome: flow('income', false),
    totalExpenses: flow('expense', false),
    totalDeposits: by(deposits),
    totalSavings: savings,
    completedGoalsAmount: covered,
    available: balance(),
    cashBalance: balance('cash'),
    cardBalance: balance('card'),
    pendingExpenses: flow('expense', true),
    pendingIncomes: flow('income', true),
  };
}

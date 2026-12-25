// Writes the "Alex" demo account: a fictional 20-year-old second-year student in a shared flat, with about
// 18 months of history (see history.ts). Every visitor gets their own copy, so it has to be quick: ids are made
// here and everything goes in with bulk inserts, three round trips in all.
import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { categoryIds, requireCategory } from '../lib/category-lookup';
import { atNoon, todayUtcNoon } from '../lib/dates';
import { purgeSocial } from '../social/service';
import { createAlexFriends, seedAlexInbox } from './friends';
import { createAlexHabits } from './habits';
import { academicYears, alexGoals, alexImports, alexRules, alexWishlist, buildAlexTransactions, nextRuleDate } from './history';

const DEMO_TTL_HOURS = 24;
const HOUR = 3_600_000;

/** Remove users whose demo session has expired (cascades to all their data). */
export async function deleteExpiredDemoUsers(): Promise<number> {
  // Demo bots carry their owner's expiry, so this sweeps them too.
  const expired = { isDemo: true, demoExpiresAt: { lt: new Date() } };
  const ids = (await prisma.user.findMany({ where: expired, select: { id: true } })).map((u) => u.id);
  if (!ids.length) return 0;
  await purgeSocial(ids);
  const { count } = await prisma.user.deleteMany({ where: { id: { in: ids } } });
  return count;
}

/** Budgets Alex sets every month of second year. */
const BUDGETS: [string, number][] = [['Eating Out', 60], ['Food Delivery', 40], ['Shopping', 80]];

export async function createAlexDemo(now = new Date()) {
  const cats = await categoryIds();
  const cat = (type: 'income' | 'expense', name: string) => requireCategory(cats, type, name);
  const today = todayUtcNoon(now);

  const user = await prisma.user.create({
    data: {
      username: `demo_${crypto.randomBytes(5).toString('hex')}`,
      // Not a hash of anything: demo accounts can't log in with a password.
      passwordHash: 'demo',
      role: 'user',
      displayName: 'Alex',
      currency: 'EUR',
      birthYear: now.getUTCFullYear() - 20,
      // Alex is fictional and 20; demo visitors aren't asked.
      ageConfirmedAt: now,
      monthlyIncome: 850,
      payday: 1,
      hourlyRate: 9,
      cooldownHours: 48,
      onboardingCompleted: true,
      isDemo: true,
      demoExpiresAt: new Date(now.getTime() + DEMO_TTL_HOURS * HOUR),
    },
  });

  try {
    const userId = user.id;
    const id = () => crypto.randomUUID();

    const rules = alexRules(today).filter((r) => r.from <= today);
    const ruleIds = new Map(rules.map((r) => [r.name, id()]));
    const imports = alexImports(now).map((b) => ({ ...b, id: id() }));
    const goals = alexGoals(now).filter((g) => g.createdAt <= today).map((g) => ({ ...g, id: id() }));
    const history = buildAlexTransactions(now);
    const wishes = alexWishlist(now);
    const headphones = id();

    const transactions = history.map(({ cat: name, ruleName, batch, ...t }): Prisma.TransactionCreateManyInput => ({
      ...t,
      ...(t.note === 'Headphones' && { id: headphones }),
      userId,
      categoryId: cat(t.type, name),
      recurringRuleId: ruleName ? ruleIds.get(ruleName) : null,
      importBatchId: batch ? imports.find((b) => b.label === batch)?.id : null,
    }));

    const budgets: Prisma.MonthlyBudgetCreateManyInput[] = [];
    for (let d = new Date(Date.UTC(academicYears(today).second, 8, 1)); d <= today; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
      for (const [name, amount] of BUDGETS) budgets.push({ userId, month: d.getUTCMonth() + 1, year: d.getUTCFullYear(), amount, categoryId: cat('expense', name) });
    }

    // Transactions point at rules and imports, so those go in first.
    await Promise.all([
      prisma.recurringRule.createMany({
        data: rules.map((r) => ({
          id: ruleIds.get(r.name),
          userId,
          type: r.type,
          name: r.name,
          merchant: r.merchant,
          amount: r.amount,
          categoryId: cat(r.type, r.category),
          frequency: 'monthly',
          interval: r.interval,
          nextDate: nextRuleDate(r, today),
          anchorDay: r.day,
          isSubscription: r.isSubscription,
          active: !r.until || r.until > today,
          origin: 'demo',
          createdAt: r.from,
        })),
      }),
      prisma.importBatch.createMany({
        data: imports.map((b) => {
          const importedCount = history.filter((t) => t.batch === b.label).length;
          return { id: b.id, userId, source: b.source, label: b.label, createdAt: b.date, importedCount, duplicateCount: b.duplicates, rowCount: importedCount + b.duplicates };
        }),
      }),
      prisma.savingGoal.createMany({
        data: goals.map((g, i) => ({ id: g.id, userId, name: g.name, targetAmount: g.targetAmount, priority: i + 1, deadline: g.deadline, createdAt: g.createdAt, isCompleted: g.completedAt !== null, completedAt: g.completedAt })),
      }),
      prisma.monthlyBudget.createMany({ data: budgets }),
      prisma.wishlistItem.createMany({ data: wishes.map((w) => ({ ...w, userId, transactionId: w.status === 'bought' ? headphones : null })) }),
      prisma.savingsDeposit.createMany({
        data: goals.flatMap((g) => g.deposits.map((d) => ({ userId, goalId: g.id, amount: d.amount, date: atNoon(d.date), paymentMethod: 'card', note: g.name }))),
      }),
    ]);

    // Side by side in chunks: quicker than one very wide insert.
    const CHUNK = 400;
    const chunks = Array.from({ length: Math.ceil(transactions.length / CHUNK) }, (_, i) => transactions.slice(i * CHUNK, (i + 1) * CHUNK));
    await Promise.all(chunks.map((data) => prisma.transaction.createMany({ data })));

    const friends = await createAlexFriends(userId, (name) => cat('expense', name), user.demoExpiresAt!, now);
    await Promise.all([
      seedAlexInbox(userId, friends, now),
      createAlexHabits(userId, (name) => cat('expense', name), goals, history, wishes, friends.party.mara, now),
    ]);
    return { user, transactionCount: transactions.length };
  } catch (err) {
    await purgeSocial([user.id]).catch(() => undefined);
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    throw err;
  }
}

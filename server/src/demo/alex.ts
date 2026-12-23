// The "Alex" demo scenario: a fictional 20-year-old second-year student in a shared flat, with six months
// of believable history: a barista job, family support, a small scholarship, rent and bills.
// Every date is relative to today, so the demo always looks fresh. All merchants are fictional.
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { categoryIds, requireCategory } from '../lib/category-lookup';
import { addDays, nextMonthlyDate, todayUtcNoon, utcNoon } from '../lib/dates';

const DEMO_TTL_HOURS = 24;

/** Small deterministic PRNG so every demo looks the same (stable screenshots, predictable budgets). */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export type Tx = Omit<Prisma.TransactionCreateManyInput, 'userId' | 'categoryId' | 'recurringRuleId'> & {
  cat: string;
  type: 'income' | 'expense';
  /** Name of the ALEX_RULES rule this occurrence belongs to */
  ruleName?: string;
};

/** Remove users whose demo session has expired (cascades to all their data). */
export async function deleteExpiredDemoUsers(): Promise<number> {
  const { count } = await prisma.user.deleteMany({ where: { isDemo: true, demoExpiresAt: { lt: new Date() } } });
  return count;
}

/** Tracked recurring rules (the Subscriptions detector should find CloudNest and FlixBox on its own). */
export const ALEX_RULES = [
  { key: 'family', type: 'income', name: 'Family support', merchant: 'Family support', amount: 300, category: 'Family Support', day: 1, isSubscription: false },
  { key: 'scholarship', type: 'income', name: 'Scholarship', merchant: 'Northfield University', amount: 100, category: 'Scholarship', day: 10, isSubscription: false },
  { key: 'rent', type: 'expense', name: 'Rent share', merchant: 'Maple Street Flat', amount: 350, category: 'Rent & Bills', day: 2, isSubscription: false },
  { key: 'utilities', type: 'expense', name: 'Utilities share', merchant: 'BrightGrid', amount: 35, category: 'Rent & Bills', day: 15, isSubscription: false },
  { key: 'phone', type: 'expense', name: 'Phone plan', merchant: 'Mobi', amount: 10, category: 'Rent & Bills', day: 12, isSubscription: false },
  { key: 'tunely', type: 'expense', name: 'Tunely', merchant: 'Tunely', amount: 5.99, category: 'Subscriptions', day: 5, isSubscription: true },
  { key: 'gym', type: 'expense', name: 'PulseGym membership', merchant: 'PulseGym', amount: 19.99, category: 'Health & Fitness', day: 3, isSubscription: true },
] as const;

/** Alex's transaction history, generated deterministically relative to `now` (no database access). */
export function buildAlexTransactions(now = new Date()): Tx[] {
  const rnd = mulberry32(20091);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
  const between = (min: number, max: number) => round2(min + rnd() * (max - min));
  const today = todayUtcNoon(now);
  const Y = today.getUTCFullYear();
  const M = today.getUTCMonth();
  const start = utcNoon(Y, M - 5, 1);
  const ruleDefs = ALEX_RULES;

  const txs: Tx[] = [];
  const add = (t: Omit<Tx, 'paymentMethod'> & { paymentMethod?: string }) =>
    txs.push({ paymentMethod: 'card', source: 'manual', ...t, amount: round2(t.amount as number) });

  // Course books land in September if it's in the window, otherwise three months ago
  const hasSeptember = [0, 1, 2, 3, 4, 5].some((k) => (((M - k) % 12) + 12) % 12 === 8);
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const day = d.getUTCDate();
    const dow = d.getUTCDay();
    const monthsAgo = (Y - y) * 12 + (M - m);
    const isCurrent = monthsAgo === 0;

    // Recurring, tracked
    for (const r of ruleDefs) {
      if (r.day === day) {
        add({ type: r.type, cat: r.category, amount: r.amount, merchant: r.merchant, note: r.name, date: d, source: 'recurring', ruleName: r.name, occurrenceDate: d });
      }
    }
    // Recurring, not tracked yet
    if (day === 18) add({ type: 'expense', cat: 'Subscriptions', amount: 2.99, merchant: 'CloudNest', note: 'CloudNest 200 GB', date: d });
    if (day === 22) add({ type: 'expense', cat: 'Subscriptions', amount: 8.99, merchant: 'FlixBox', note: 'FlixBox monthly', date: d });

    // Barista pay lands every Saturday (about 12 hours a week at €8), plus the tip jar in cash
    if (dow === 6) {
      add({ type: 'income', cat: 'Part-time Job', amount: 8 * pick([11, 11, 12, 12, 13]), merchant: 'Bean There Café', note: 'Barista shifts', date: d });
      add({ type: 'income', cat: 'Part-time Job', amount: between(7, 13), merchant: 'Bean There Café', note: 'Tips', date: d, paymentMethod: 'cash' });
    }

    // Small everyday stuff
    if (rnd() < 0.3) add({ type: 'expense', cat: 'Groceries', amount: between(1.2, 3.8), merchant: pick(['Corner Shop', 'FreshMart']), note: pick(['Energy drink', 'Snacks', 'Water & gum', 'Chocolate bar']), date: d, paymentMethod: rnd() < 0.5 ? 'cash' : 'card' });
    if (dow === 0 && rnd() < 0.5 && !isCurrent) add({ type: 'expense', cat: 'Eating Out', amount: between(2.5, 4.5), merchant: 'Café Mocha', note: 'Sunday coffee', date: d });

    // The weekly shop for a flat where people actually cook
    if (dow === 3) add({ type: 'expense', cat: 'Groceries', amount: between(13, 22), merchant: pick(['FreshMart', 'Daily Market']), note: 'Weekly shop', date: d });

    // Transport card top-ups
    if (day === 2 || day === 16) add({ type: 'expense', cat: 'Transport', amount: 10, merchant: 'Metro', note: 'Transport card top-up', date: d });

    // Food delivery & eating out are generated separately for the current month (budget story)
    if (!isCurrent) {
      if (rnd() < 0.19) add({ type: 'expense', cat: 'Food Delivery', amount: between(7.9, 14.9), merchant: pick(['QuickBite', 'Glovio', 'Dashly']), note: pick(['Burger combo', 'Pizza night', 'Sushi box', 'Late-night fries', 'Poke bowl']), date: d });
      if (rnd() < 0.2) add({ type: 'expense', cat: 'Eating Out', amount: between(3.2, 11.5), merchant: pick(['Corner Bakery', 'Noodle Bar', 'Burger Lab', 'Café Mocha']), note: pick(['Lunch with flatmates', 'Coffee', 'Pastry', 'Between lectures']), date: d, paymentMethod: rnd() < 0.35 ? 'cash' : 'card' });
      if (day === 9) add({ type: 'expense', cat: 'Shopping', amount: between(8, 28), merchant: pick(['Urban Store', 'Marketplace', 'Home & More']), note: pick(['Phone case', 'Desk lamp', 'Hoodie', 'Room decor', 'Headphone stand']), date: d });
    }

    if (day === 14) add({ type: 'expense', cat: 'Tech & Gaming', amount: between(4.99, 24.99), merchant: 'GameVault', note: pick(['Game on sale', 'Season pass', 'In-game skins', 'Indie game']), date: d });
    if (day === 20) add({ type: 'expense', cat: 'Personal Care', amount: between(5.5, 12), merchant: 'Glow Pharmacy', note: 'Skincare', date: d });
    // Cinema nights land on a different day each month, so they read as a habit, not a subscription.
    if (day === 11 && rnd() < 0.7) {
      const night = utcNoon(y, m, [6, 19, 9, 24, 8, 21, 11, 25, 7, 18, 10, 23][m]);
      if (night <= today) add({ type: 'expense', cat: 'Entertainment', amount: 8.5, merchant: 'Starlight Cinema', note: 'Movie night', date: night });
    }

    // One-offs
    if (monthsAgo === 5 && day === 1) add({ type: 'income', cat: 'Part-time Job', amount: 360, merchant: 'Harbour Festival', note: 'Summer festival job', date: d });
    if (monthsAgo === 2 && day === 6) add({ type: 'expense', cat: 'Clothes & Sneakers', amount: 119, merchant: 'Sole Society', note: 'New sneakers (worth it?)', date: d });
    if (monthsAgo === 3 && day === 15) {
      add({ type: 'income', cat: 'Gifts', amount: 50, merchant: 'Grandma', note: 'Birthday money', date: d });
      add({ type: 'income', cat: 'Gifts', amount: 30, merchant: 'Aunt Mia', note: 'Birthday money', date: d });
    }
    if (monthsAgo === 1 && day === 19) add({ type: 'expense', cat: 'Entertainment', amount: 45, merchant: 'TicketHub', note: 'Concert ticket', date: d });
    if ((hasSeptember ? m === 8 : monthsAgo === 3) && day === 4) add({ type: 'expense', cat: 'Education', amount: 24.6, merchant: 'Paper & Co', note: 'Course books', date: d });
    if (monthsAgo === 4 && day === 27) add({ type: 'income', cat: 'Side Hustle', amount: 35, merchant: 'Neighbour', note: 'Fixed a laptop', date: d });
  }

  // Current month: Eating Out ≈ 85% of €60, Food Delivery over €40, Shopping ≈ 40% of €80
  const dayOf = (i: number, n: number) => utcNoon(Y, M, Math.max(1, Math.round(((i + 1) / (n + 1)) * today.getUTCDate())));
  const spread = (total: number, parts: number[]) => {
    const sum = parts.reduce((a, b) => a + b, 0);
    const out = parts.map((p) => round2((p / sum) * total));
    out[out.length - 1] = round2(total - out.slice(0, -1).reduce((a, b) => a + b, 0));
    return out;
  };
  const eat = spread(51.3, [6.5, 9.8, 4.2, 11.4, 7.9, 5.6, 5.9]);
  eat.forEach((amount, i) => add({ type: 'expense', cat: 'Eating Out', amount, merchant: ['Café Mocha', 'Noodle Bar', 'Corner Bakery', 'Burger Lab', 'Noodle Bar', 'Café Mocha', 'Corner Bakery'][i], note: ['Coffee', 'Lunch with flatmates', 'Pastry', 'Burger after the library', 'Ramen', 'Coffee & cake', 'Croissant'][i], date: dayOf(i, eat.length), paymentMethod: i % 3 === 2 ? 'cash' : 'card' }));
  const del = spread(52.7, [12.9, 9.5, 14.2, 7.9, 8.2]);
  del.forEach((amount, i) => add({ type: 'expense', cat: 'Food Delivery', amount, merchant: ['QuickBite', 'Glovio', 'QuickBite', 'Dashly', 'Glovio'][i], note: ['Pizza night', 'Late-night fries', 'Burger combo', 'Bubble tea', 'Sushi box'][i], date: dayOf(i, del.length) }));
  const shop = spread(31.5, [18.9, 12.6]);
  shop.forEach((amount, i) => add({ type: 'expense', cat: 'Shopping', amount, merchant: ['Urban Store', 'Marketplace'][i], note: ['Hoodie', 'Phone case'][i], date: dayOf(i * 2, 3) }));

  return txs;
}

export async function createAlexDemo(now = new Date()) {
  const [cats, passwordHash] = await Promise.all([
    categoryIds(),
    // Demo users can't log in with a password; the hash only satisfies the column.
    bcrypt.hash(crypto.randomBytes(24).toString('hex'), 4),
  ]);
  const cat = (type: 'income' | 'expense', name: string) => requireCategory(cats, type, name);

  const user = await prisma.user.create({
    data: {
      username: `demo_${crypto.randomBytes(5).toString('hex')}`,
      passwordHash,
      role: 'user',
      displayName: 'Alex',
      currency: 'EUR',
      birthYear: now.getUTCFullYear() - 20,
      // Alex is fictional and 20; demo visitors aren't asked.
      ageConfirmedAt: now,
      monthlyIncome: 850,
      payday: 1,
      hourlyRate: 8,
      cooldownHours: 48,
      onboardingCompleted: true,
      isDemo: true,
      demoExpiresAt: new Date(now.getTime() + DEMO_TTL_HOURS * 3_600_000),
    },
  });

  try {
    const userId = user.id;
    const today = todayUtcNoon(now);
    const Y = today.getUTCFullYear();
    const M = today.getUTCMonth();
    const start = utcNoon(Y, M - 5, 1);

    const goalsPromise = prisma.savingGoal.createManyAndReturn({
      data: [
        { userId, name: 'Laptop', targetAmount: 900, priority: 1, deadline: utcNoon(Y, M + 7, 1), createdAt: addDays(start, 2) },
        { userId, name: 'Erasmus trip', targetAmount: 600, priority: 2, deadline: utcNoon(Y + (M >= 6 ? 1 : 0), 6, 15), createdAt: addDays(start, 40) },
      ],
    });
    goalsPromise.catch(() => undefined); // handled below; avoids an unhandled rejection if an earlier write fails
    const rules = await prisma.recurringRule.createManyAndReturn({
      data: ALEX_RULES.map((r) => ({
        userId,
        type: r.type,
        name: r.name,
        merchant: r.merchant,
        amount: r.amount,
        categoryId: cat(r.type, r.category),
        frequency: 'monthly',
        nextDate: nextMonthlyDate(r.day, addDays(today, 1)),
        anchorDay: r.day,
        isSubscription: r.isSubscription,
        origin: 'demo',
      })),
    });
    const ruleId = (name: string) => rules.find((r) => r.name === name)!.id;

    const txs = buildAlexTransactions(now);

    const txWrite = prisma.transaction.createMany({
      data: txs.map(({ cat: name, type, ruleName, ...t }) => ({ ...t, type, userId, categoryId: cat(type, name), recurringRuleId: ruleName ? ruleId(ruleName) : null })),
    });

    // Goals + earmarked deposits (Laptop €380, Erasmus trip €150)
    txWrite.catch(() => undefined); // awaited below
    const goals = await goalsPromise;
    const laptop = goals.find((g) => g.name === 'Laptop')!.id;
    const trip = goals.find((g) => g.name === 'Erasmus trip')!.id;
    const depositWrite = prisma.savingsDeposit.createMany({
      data: [
        { userId, goalId: laptop, amount: 100, date: utcNoon(Y, M - 5, 3), paymentMethod: 'card', note: 'Laptop fund' },
        { userId, goalId: laptop, amount: 100, date: utcNoon(Y, M - 4, 3), paymentMethod: 'card', note: 'Laptop fund' },
        { userId, goalId: laptop, amount: 80, date: utcNoon(Y, M - 3, 3), paymentMethod: 'card', note: 'Laptop fund' },
        { userId, goalId: trip, amount: 70, date: utcNoon(Y, M - 2, 3), paymentMethod: 'card', note: 'Erasmus trip' },
        { userId, goalId: laptop, amount: 100, date: utcNoon(Y, M - 1, 3), paymentMethod: 'card', note: 'Laptop fund' },
        { userId, goalId: trip, amount: 80, date: utcNoon(Y, M, 2), paymentMethod: 'card', note: 'Erasmus trip' },
      ],
    });

    // Budgets for the current month
    const budgetWrite = prisma.monthlyBudget.createMany({
      data: [
        { userId, month: M + 1, year: Y, amount: 60, categoryId: cat('expense', 'Eating Out') },
        { userId, month: M + 1, year: Y, amount: 40, categoryId: cat('expense', 'Food Delivery') },
        { userId, month: M + 1, year: Y, amount: 80, categoryId: cat('expense', 'Shopping') },
      ],
    });

    // Wishlist (Impulse Guard, Run 5)
    const h = 3_600_000;
    const wishlistWrite = prisma.wishlistItem.createMany({
      data: [
        { userId, name: 'Air Max sneakers', price: 129, emoji: '👟', reason: 'Saw them on a friend', status: 'cooling', createdAt: new Date(now.getTime() - 17 * h), cooldownEndsAt: new Date(now.getTime() + 31 * h) },
        { userId, name: 'Mechanical keyboard', price: 79, emoji: '⌨️', reason: 'For gaming and coursework', status: 'ready', createdAt: new Date(now.getTime() - 53 * h), cooldownEndsAt: new Date(now.getTime() - 5 * h) },
        { userId, name: 'Bluetooth speaker', price: 45, emoji: '🔊', status: 'skipped', createdAt: new Date(now.getTime() - 12 * 24 * h), cooldownEndsAt: new Date(now.getTime() - 10 * 24 * h), decidedAt: new Date(now.getTime() - 10 * 24 * h) },
        { userId, name: 'LED strip lights', price: 70, emoji: '💡', status: 'skipped', createdAt: new Date(now.getTime() - 30 * 24 * h), cooldownEndsAt: new Date(now.getTime() - 28 * 24 * h), decidedAt: new Date(now.getTime() - 27 * 24 * h) },
        { userId, name: 'Limited hoodie', price: 59, emoji: '🧥', status: 'skipped', createdAt: new Date(now.getTime() - 47 * 24 * h), cooldownEndsAt: new Date(now.getTime() - 45 * 24 * h), decidedAt: new Date(now.getTime() - 45 * 24 * h) },
      ],
    });

    await Promise.all([txWrite, depositWrite, budgetWrite, wishlistWrite]);
    return { user, transactionCount: txs.length };
  } catch (err) {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    throw err;
  }
}

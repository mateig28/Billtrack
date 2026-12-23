// Alex's money story, day by day: the summer before university, a messy first year, an internship summer and a
// calmer second year. Pure functions with no database access. The story hangs on the academic calendar, and every
// past month is generated from its own seed, so what happened stays the same whichever day someone opens the demo.
// All merchants are fictional.
import type { Prisma } from '@prisma/client';
import { GOAL_PURCHASE } from '../engine/goal-note';
import { addDays, todayUtcNoon, utcNoon } from '../lib/dates';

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

export type Tx = Omit<Prisma.TransactionCreateManyInput, 'userId' | 'categoryId' | 'recurringRuleId' | 'importBatchId' | 'date' | 'amount' | 'paymentMethod'> & {
  paymentMethod?: string;
  cat: string;
  type: 'income' | 'expense';
  amount: number;
  date: Date;
  /** Name of the ALEX_RULES rule this occurrence belongs to */
  ruleName?: string;
  /** Label of the import it arrived with */
  batch?: string;
};

/** The two Septembers of the story. Alex is always a second-year student. */
export function academicYears(now: Date) {
  const second = now.getUTCMonth() >= 9 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return { first: second - 1, second };
}

interface RuleDef {
  name: string;
  type: 'income' | 'expense';
  merchant: string;
  /** What it costs today */
  amount: number;
  category: string;
  day: number;
  isSubscription: boolean;
  /** Months between two payments */
  interval: number;
  from: Date;
  /** Cancelled: no payments after this date */
  until?: Date;
  /** What it cost before `amount` applied */
  before?: { amount: number; until: Date };
}

/** Everything Alex tracks as repeating (the Subscriptions detector should find CloudNest and FlixBox on its own). */
export function alexRules(now = new Date()): RuleDef[] {
  const { first, second } = academicYears(now);
  const summer = utcNoon(first, 6, 1);
  const movedIn = utcNoon(first, 9, 1);
  const bill = { type: 'expense' as const, category: 'Rent & Bills', isSubscription: false, interval: 1 };
  const sub = { type: 'expense' as const, category: 'Subscriptions', isSubscription: true, interval: 1 };
  return [
    { name: 'Family support', type: 'income', merchant: 'Family support', amount: 300, category: 'Family Support', day: 1, isSubscription: false, interval: 1, from: movedIn },
    // Once a semester, in October and March
    { name: 'Scholarship', type: 'income', merchant: 'Northfield University', amount: 450, category: 'Scholarship', day: 10, isSubscription: false, interval: 5, from: utcNoon(second, 9, 1) },
    { ...bill, name: 'Rent share', merchant: 'Maple Street Flat', amount: 350, day: 2, from: movedIn, before: { amount: 315, until: utcNoon(second, 8, 1) } },
    { ...bill, name: 'Utilities share', merchant: 'BrightGrid', amount: 35, day: 15, from: movedIn },
    { ...bill, name: 'Phone plan', merchant: 'Mobi', amount: 10, day: 12, from: summer },
    { ...sub, name: 'Tunely', merchant: 'Tunely', amount: 5.99, day: 5, from: summer },
    { ...sub, name: 'LinguaLeap', merchant: 'LinguaLeap', amount: 7.99, day: 7, from: utcNoon(second, 8, 1) },
    { ...sub, name: 'PulseGym membership', merchant: 'PulseGym', amount: 19.99, category: 'Health & Fitness', day: 3, from: movedIn, until: utcNoon(second, 5, 30) },
  ];
}

/** Does a rule pay out on this day? */
function occursOn(r: RuleDef, d: Date): boolean {
  if (d < r.from || (r.until && d > r.until)) return false;
  if (r.name === 'Scholarship') return d.getUTCDate() === r.day && (d.getUTCMonth() === 9 || d.getUTCMonth() === 2);
  return d.getUTCDate() === r.day;
}

/** The first payment after `after`. */
export function nextRuleDate(r: RuleDef, after: Date): Date {
  for (let d = addDays(after, 1), i = 0; i < 400; d = addDays(d, 1), i++) if (occursOn({ ...r, until: undefined }, d)) return d;
  return addDays(after, 30);
}

/** How a month went: how many times each habit happened, and daily chances for the smallest things. */
interface Mood {
  delivery: number;
  lunch: number;
  coffee: number;
  snack: number;
  print: number;
  /** A cinema night that month? */
  nightOut: boolean;
}

const MOODS = {
  summerHome: { delivery: 2, lunch: 6, coffee: 6, snack: 0.36, print: 0, nightOut: true },
  freshers: { delivery: 11, lunch: 5, coffee: 7, snack: 0.4, print: 0.06, nightOut: true },
  firstYear: { delivery: 7, lunch: 3, coffee: 7, snack: 0.4, print: 0.08, nightOut: true },
  exams: { delivery: 7, lunch: 1, coffee: 17, snack: 0.45, print: 0.36, nightOut: false },
  internship: { delivery: 4, lunch: 9, coffee: 10, snack: 0.34, print: 0, nightOut: true },
  secondYear: { delivery: 4, lunch: 3, coffee: 7, snack: 0.4, print: 0.1, nightOut: true },
  secondExams: { delivery: 4, lunch: 1, coffee: 13, snack: 0.42, print: 0.3, nightOut: false },
} satisfies Record<string, Mood>;

function moodFor(year: number, month: number, years: { first: number; second: number }): Mood {
  const isSecond = year > years.second || (year === years.second && month >= 8);
  if (month === 6 || month === 7) return year === years.first ? MOODS.summerHome : MOODS.internship;
  if (year === years.first && month === 8) return MOODS.summerHome;
  if (month === 0) return isSecond ? MOODS.secondExams : MOODS.exams;
  if (isSecond) return MOODS.secondYear;
  return year === years.first && (month === 9 || month === 10) ? MOODS.freshers : MOODS.firstYear;
}

/** Alex's whole transaction history up to `now`. */
export function buildAlexTransactions(now = new Date()): Tx[] {
  const today = todayUtcNoon(now);
  const Y = today.getUTCFullYear();
  const M = today.getUTCMonth();
  const years = academicYears(today);
  const { first, second } = years;
  const rules = alexRules(today);
  const txs: Tx[] = [];
  const add = (t: Omit<Tx, 'paymentMethod'> & { paymentMethod?: string }) => {
    if (t.date <= today) txs.push({ paymentMethod: 'card', source: 'manual', ...t, amount: round2(t.amount) });
  };
  const spend = (cat: string, amount: number, merchant: string, note: string, date: Date, extra: Partial<Tx> = {}) =>
    add({ type: 'expense', cat, amount, merchant, note, date, ...extra });
  const earn = (cat: string, amount: number, merchant: string, note: string, date: Date, extra: Partial<Tx> = {}) =>
    add({ type: 'income', cat, amount, merchant, note, date, ...extra });

  let rnd = mulberry32(1);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
  const between = (min: number, max: number) => round2(min + rnd() * (max - min));
  /** `count` different days of a month, spread at random. */
  const daysFor = (count: number) => {
    const days = Array.from({ length: 28 }, (_, i) => i + 1);
    for (let i = days.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [days[i], days[j]] = [days[j], days[i]];
    }
    return new Set(days.slice(0, count));
  };
  const cashOrCard = (share: number) => (rnd() < share ? 'cash' : 'card');

  const cafeStart = utcNoon(first, 10, 28);
  const bikeBought = utcNoon(first + 1, 3, 18);
  let plan = { delivery: new Set<number>(), lunch: new Set<number>(), coffee: new Set<number>() };

  for (let d = utcNoon(first, 6, 1); d <= today; d = addDays(d, 1)) {
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const day = d.getUTCDate();
    const dow = d.getUTCDay();
    const isCurrent = y === Y && m === M;
    const mood = moodFor(y, m, years);
    if (day === 1) {
      rnd = mulberry32(20_091 + y * 12 + m);
      plan = { delivery: daysFor(mood.delivery), lunch: daysFor(mood.lunch), coffee: daysFor(mood.coffee) };
    }
    const inFlat = d >= utcNoon(first, 8, 20);
    const summer = m === 6 || m === 7;
    const isSecond = d >= utcNoon(second, 8, 1);
    const travelling = summer && y > first && m === 7 && day >= 18 && day <= 29;

    for (const r of rules) {
      if (!occursOn(r, d)) continue;
      const amount = r.before && d < r.before.until ? r.before.amount : r.amount;
      add({ type: r.type, cat: r.category, amount, merchant: r.merchant, note: r.name, date: d, source: 'recurring', ruleName: r.name, occurrenceDate: d });
    }

    // Repeating, but Alex never noticed. FlixBox got pricier in second year.
    if (day === 18) spend('Subscriptions', 2.99, 'CloudNest', 'CloudNest 200 GB', d);
    if (day === 22 && inFlat) spend('Subscriptions', d < utcNoon(second, 9, 1) ? 7.99 : 8.99, 'FlixBox', 'FlixBox monthly', d);

    // Work: a full-time summer job, a weekend café job found after a scary November, an internship
    if (y === first && ((summer && (day === 14 || day === 28)) || (m === 8 && day === 14))) earn('Full-time Job', 500, 'Lakeside Hotel', 'Summer job pay', d);
    if (summer && y > first && (day === 15 || day === 30)) earn('Full-time Job', 450, 'Brightside Studio', 'Internship pay', d);
    if (dow === 6 && d >= cafeStart && !(summer && y > first)) {
      const hours = m === 0 ? [8, 9, 9, 10] : isSecond ? [11, 12, 12, 13] : [12, 13, 13, 14];
      earn('Part-time Job', (isSecond ? 9 : 8.5) * pick(hours), 'Bean There Café', 'Barista shifts', d);
      earn('Part-time Job', between(7, 13), 'Bean There Café', 'Tips', d, { paymentMethod: 'cash' });
    }

    // Small everyday stuff
    if (!travelling && rnd() < mood.snack) spend('Groceries', between(1.1, 3.4), pick(['Corner Shop', 'FreshMart']), pick(['Energy drink', 'Snacks', 'Water & gum', 'Chocolate bar', 'Oat milk']), d, { paymentMethod: cashOrCard(0.45) });
    if (inFlat && !travelling && dow === 3) spend('Groceries', isSecond ? between(14, 22) : between(11, 19), pick(['FreshMart', 'Daily Market']), 'Weekly shop', d);
    if (rnd() < mood.print) spend('Education', between(0.8, 2.6), 'Campus Print', pick(['Lecture notes', 'Past papers', 'Lab report', 'Reading pack']), d);
    if (inFlat && dow === 1 && rnd() < 0.55) spend('Personal Care', 3, 'Spin & Fold', 'Laundry', d, { paymentMethod: 'cash' });

    // The bike took over from most of the bus
    if (d < bikeBought ? day === 2 || day === 16 : day === 16) spend('Transport', 10, 'Metro', 'Transport card top-up', d);
    if (!travelling && rnd() < (d < bikeBought ? 0.13 : 0.06)) spend('Transport', 1.8, 'Metro', 'Single ticket', d, { paymentMethod: cashOrCard(0.4) });

    // Food delivery, eating out and shopping are written by hand for the current month (the budget story)
    if (!isCurrent && !travelling) {
      if (plan.delivery.has(day)) spend('Food Delivery', between(8.4, 14.9), pick(['QuickBite', 'Glovio', 'Dashly']), pick(['Burger combo', 'Pizza night', 'Sushi box', 'Late-night fries', 'Poke bowl', 'Too tired to cook']), d);
      if (plan.lunch.has(day)) spend('Eating Out', between(4.2, 9.8), pick(['Corner Bakery', 'Noodle Bar', 'Burger Lab', 'Campus Canteen']), pick(summer ? ['Lunch break', 'Dinner with friends', 'Ice cream run'] : ['Lunch with flatmates', 'Between lectures', 'Late lunch', 'Study group dinner']), d, { paymentMethod: cashOrCard(0.25) });
      if (plan.coffee.has(day)) spend('Eating Out', between(1.9, 3.2), pick(['Café Mocha', 'Library Kiosk']), pick(m === 0 ? ['Library coffee', 'Exam fuel', 'Double espresso'] : ['Coffee', 'Flat white', 'Iced latte']), d, { paymentMethod: cashOrCard(0.3) });
      if (day === 9) spend('Shopping', between(8, isSecond ? 19 : 27), pick(['Urban Store', 'Marketplace', 'HomeNest']), pick(['Phone case', 'Desk lamp', 'Room decor', 'Headphone stand', 'Storage boxes']), d);
    }

    if (day === 14 && m !== 0) spend('Tech & Gaming', between(4.99, isSecond ? 16.99 : 24.99), 'GameVault', pick(['Game on sale', 'Season pass', 'In-game skins', 'Indie game']), d);
    if (day === 20) spend('Personal Care', between(5.5, 11), 'Glow Pharmacy', 'Skincare', d);
    // Cinema nights land on a different day each month, so they read as a habit, not a subscription.
    if (mood.nightOut && day === [6, 19, 9, 24, 8, 21, 11, 25, 7, 18, 10, 23][m]) spend('Entertainment', 8.5, 'Starlight Cinema', 'Movie night', d);
  }

  const y1 = (month: number, day: number) => utcNoon(month >= 6 ? first : first + 1, month, day);
  const y2 = (month: number, day: number) => utcNoon(month >= 6 ? second : second + 1, month, day);

  // The summer before
  earn('Other Income', 160, 'Old piggy bank', 'Savings so far', y1(6, 1));
  earn('Gifts', 150, 'Grandma', 'Graduation money', y1(6, 1), { paymentMethod: 'cash' });
  spend('Entertainment', 38, 'Riverside Fest', 'Festival day ticket', y1(6, 19));
  spend('Clothes & Sneakers', 34, 'Urban Store', 'Work shoes', y1(6, 5));
  spend('Entertainment', 22, 'Splash Park', 'Last summer day out', y1(7, 23));

  // Moving in. The fund paid for the big things, so they are marked as a goal purchase.
  const moveIn = (part: string) => `${GOAL_PURCHASE}Move-in fund · ${part}`;
  spend('Rent & Bills', 315, 'Maple Street Flat', moveIn('flat deposit'), y1(8, 20));
  spend('Shopping', 404, 'HomeNest', moveIn('bed, desk and chair'), y1(8, 21));
  spend('Shopping', 81, 'HomeNest', moveIn('kitchen basics'), y1(8, 22));
  spend('Rent & Bills', 110, 'Maple Street Flat', 'Rent for the rest of September', y1(8, 22));
  spend('Shopping', 46.5, 'HomeNest', 'Bedding and a lamp', y1(8, 24));
  spend('Education', 64, 'Paper & Co', 'Course books', y1(8, 29));
  spend('Entertainment', 25, 'Student Union', 'Welcome week pass', y1(8, 26));

  // First-year chaos
  spend('Entertainment', 32, 'TicketHub', 'Halloween party', y1(9, 31));
  spend('Shopping', 24, 'Costume Corner', 'Halloween costume', y1(9, 28));
  spend('Clothes & Sneakers', 98, 'Urban Store', 'Winter jacket', y1(10, 13));
  earn('Family Support', 60, 'Mum', 'Emergency top-up (thank you, Mum)', y1(10, 27));
  earn('Gifts', 50, 'Grandma', 'Birthday money', y1(10, 8));
  earn('Gifts', 30, 'Aunt Mia', 'Birthday money', y1(10, 8), { paymentMethod: 'cash' });
  spend('Eating Out', 36, 'Noodle Bar', 'Birthday dinner', y1(10, 8));
  spend('Tech & Gaming', 79, 'SoundHaus', 'Headphones', y1(1, 20));
  spend('Transport', 340, 'Second Spin Bikes', `${GOAL_PURCHASE}Bike`, bikeBought);
  spend('Transport', 24, 'Second Spin Bikes', 'Bike lock', addDays(bikeBought, 1));
  earn('Side Hustle', 35, 'Neighbour', 'Fixed a laptop', y1(4, 23), { paymentMethod: 'cash' });
  spend('Tech & Gaming', 69, 'FixPoint', 'Cracked phone screen', y1(4, 27));
  spend('Entertainment', 29, 'TicketHub', 'End-of-year party', y1(5, 20));
  spend('Gifts', 18, 'Paper & Co', 'Goodbye gift for a flatmate', y1(5, 27));

  // One big trip after the internship
  const trip = (part: string) => `${GOAL_PURCHASE}Rail trip · ${part}`;
  spend('Travel', 279, 'RailLoop', trip('two-week rail pass'), y2(7, 14));
  spend('Travel', 262, 'Nomad Hostels', trip('hostels'), y2(7, 16));
  spend('Travel', 109, 'Nomad Hostels', trip('last three nights'), y2(7, 25));
  for (const [day, amount, merchant, note] of [
    [18, 12.4, 'Platform 9 Deli', 'Train picnic'], [19, 16.5, 'Trattoria Luna', 'Best pasta ever'], [20, 14, 'City Museum', 'Student ticket'],
    [21, 11.8, 'Market Hall', 'Street food'], [22, 21, 'Harbour Boats', 'Island ferry'], [23, 13.6, 'Trattoria Luna', 'Pizza by the sea'],
    [24, 9.5, 'Market Hall', 'Fruit and bread'], [25, 18, 'Old Town Tours', 'Walking tour'], [26, 15.2, 'Café Central', 'Rainy day cake'],
    [27, 12, 'Postcard Shop', 'Postcards and magnets'], [28, 17.4, 'Bistro Nord', 'Last dinner'],
  ] as const) spend('Travel', amount, merchant, note, y2(7, day));

  // Second year: calmer, with one famous exception
  spend('Education', 38.6, 'Paper & Co', 'Course books', y2(9, 5));
  spend('Clothes & Sneakers', 119, 'Sole Society', 'New sneakers (worth it?)', y2(9, 24));
  earn('Gifts', 50, 'Grandma', 'Birthday money', y2(10, 8));
  earn('Gifts', 30, 'Aunt Mia', 'Birthday money', y2(10, 8), { paymentMethod: 'cash' });
  spend('Entertainment', 45, 'TicketHub', 'Concert ticket', y2(10, 19));

  // Holidays, both years
  for (const [on, gifts, holidayMoney] of [[y1, [28, 24, 19], 100], [y2, [24, 22, 18], 60]] as const) {
    spend('Gifts', gifts[0], 'Bookish', 'Present for Mum', on(11, 12));
    spend('Gifts', gifts[1], 'Vinyl Corner', 'Present for my brother', on(11, 15));
    spend('Gifts', gifts[2], 'Marketplace', 'Secret Santa', on(11, 17));
    spend('Travel', 27, 'RailLoop', 'Train home', on(11, 21));
    earn('Gifts', holidayMoney, 'Grandma', 'Holiday money', on(11, 24), { paymentMethod: 'cash' });
  }

  addCurrentMonth(today, spend);
  tagImports(txs, today, first, second);
  return keepCashReal(txs.sort((a, b) => a.date.getTime() - b.date.getTime()));
}

type Spend = (cat: string, amount: number, merchant: string, note: string, date: Date, extra?: Partial<Tx>) => void;

/**
 * This month, by hand: Eating Out ends near 85% of €60, Food Delivery over €40, Shopping around 40% of €80.
 * The first days of a month only have the first few of these.
 */
function addCurrentMonth(today: Date, spend: Spend) {
  const day = today.getUTCDate();
  const soFar = <T,>(items: T[]): { item: T; date: Date }[] => {
    const shown = items.slice(0, Math.max(1, Math.ceil(items.length * Math.min(1, day / 14 + 0.1))));
    return shown.map((item, i) => ({ item, date: utcNoon(today.getUTCFullYear(), today.getUTCMonth(), Math.max(1, Math.round(((i + 1) / (shown.length + 1)) * day))) }));
  };
  const eating: [number, string, string][] = [
    [2.9, 'Café Mocha', 'Coffee'], [9.8, 'Noodle Bar', 'Lunch with flatmates'], [3.2, 'Corner Bakery', 'Pastry'], [10.4, 'Burger Lab', 'Burger after the library'],
    [2.6, 'Library Kiosk', 'Library coffee'], [7.9, 'Noodle Bar', 'Ramen'], [5.6, 'Café Mocha', 'Coffee & cake'], [3.1, 'Corner Bakery', 'Croissant'], [5.8, 'Campus Canteen', 'Between lectures'],
  ];
  soFar(eating).forEach(({ item: [amount, merchant, note], date }, i) => spend('Eating Out', amount, merchant, note, date, { paymentMethod: i % 3 === 2 ? 'cash' : 'card' }));
  const delivery: [number, string, string][] = [[12.9, 'QuickBite', 'Pizza night'], [9.5, 'Glovio', 'Late-night fries'], [14.2, 'QuickBite', 'Burger combo'], [7.9, 'Dashly', 'Bubble tea'], [8.2, 'Glovio', 'Sushi box']];
  soFar(delivery).forEach(({ item: [amount, merchant, note], date }) => spend('Food Delivery', amount, merchant, note, date));
  const shopping: [number, string, string][] = [[18.9, 'Urban Store', 'Hoodie'], [12.6, 'Marketplace', 'Phone case']];
  soFar(shopping).forEach(({ item: [amount, merchant, note], date }) => spend('Shopping', amount, merchant, note, date));
}

export interface PastImport {
  label: string;
  source: 'csv' | 'snap';
  date: Date;
  duplicates: number;
}

/** Statements and receipts Alex brought in along the way. */
export function alexImports(now = new Date()): PastImport[] {
  const { first, second } = academicYears(now);
  const at = (y: number, m: number, d: number) => utcNoon(y, m, d);
  const all: PastImport[] = [
    { label: 'july-statement.csv', source: 'csv', date: at(first, 7, 2), duplicates: 0 },
    { label: 'Receipt – HomeNest', source: 'snap', date: at(first, 8, 24), duplicates: 0 },
    { label: 'november-statement.csv', source: 'csv', date: at(first, 11, 1), duplicates: 6 },
    { label: 'Receipt – SoundHaus', source: 'snap', date: at(first + 1, 1, 20), duplicates: 0 },
    { label: 'april-statement.csv', source: 'csv', date: at(first + 1, 4, 3), duplicates: 4 },
    { label: 'august-statement.csv', source: 'csv', date: at(second, 8, 2), duplicates: 3 },
    { label: 'Receipt – Paper & Co', source: 'snap', date: at(second, 9, 5), duplicates: 0 },
    { label: 'Receipt – Sole Society', source: 'snap', date: at(second, 9, 24), duplicates: 0 },
  ];
  return all.filter((b) => b.date < addDays(todayUtcNoon(now), -2));
}

/** Links past transactions to the import that brought them in. */
function tagImports(txs: Tx[], today: Date, first: number, second: number) {
  const imports = alexImports(today);
  const has = (label: string) => imports.some((b) => b.label === label);
  const months: [string, number, number][] = [
    ['july-statement.csv', first, 6], ['november-statement.csv', first, 10], ['april-statement.csv', first + 1, 3], ['august-statement.csv', second, 7],
  ];
  for (const [label, year, month] of months) {
    if (!has(label)) continue;
    const rows = txs.filter((t) => t.type === 'expense' && t.source === 'manual' && t.paymentMethod === 'card' && t.date.getUTCFullYear() === year && t.date.getUTCMonth() === month && !t.note?.startsWith(GOAL_PURCHASE));
    // A few had been typed in already: those are the skipped duplicates.
    const typed = imports.find((b) => b.label === label)!.duplicates;
    rows.slice(typed).forEach((t) => Object.assign(t, { source: 'csv', batch: label, aiCategorized: true }));
  }
  const receipts: [string, string][] = [['Receipt – HomeNest', 'Bedding and a lamp'], ['Receipt – SoundHaus', 'Headphones'], ['Receipt – Paper & Co', 'Course books'], ['Receipt – Sole Society', 'New sneakers (worth it?)']];
  for (const [label, note] of receipts) {
    const date = imports.find((b) => b.label === label)?.date.getTime();
    const tx = txs.find((t) => t.note === note && t.date.getTime() === date);
    if (tx) Object.assign(tx, { source: 'snap', batch: label });
  }
}

/** Nobody pays with coins they don't have: when the cash runs out, it was a card payment. */
function keepCashReal(sorted: Tx[]): Tx[] {
  let cash = 0;
  for (const t of sorted) {
    if (t.paymentMethod !== 'cash') continue;
    if (t.type === 'income') cash += t.amount;
    else if (cash - t.amount >= 5) cash -= t.amount;
    else t.paymentMethod = 'card';
  }
  return sorted;
}

export interface GoalStory {
  name: string;
  targetAmount: number;
  createdAt: Date;
  deadline: Date;
  completedAt: Date | null;
  deposits: { amount: number; date: Date }[];
}

/** Goals with the money put aside for each: three reached, two on the go. */
export function alexGoals(now = new Date()): GoalStory[] {
  const today = todayUtcNoon(now);
  const { first, second } = academicYears(today);
  const y1 = (month: number, day: number) => utcNoon(month >= 6 ? first : first + 1, month, day);
  const y2 = (month: number, day: number) => utcNoon(month >= 6 ? second : second + 1, month, day);
  /** Next summer, unless that's already behind us */
  const ahead = (d: Date) => (d > addDays(today, 30) ? d : utcNoon(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()));
  const list: (Omit<GoalStory, 'completedAt'> & { completedAt?: Date })[] = [
    { name: 'Move-in fund', targetAmount: 800, createdAt: y1(6, 2), deadline: y1(8, 20), completedAt: y1(8, 22), deposits: [{ amount: 200, date: y1(6, 15) }, { amount: 200, date: y1(6, 29) }, { amount: 200, date: y1(7, 15) }, { amount: 200, date: y1(7, 29) }] },
    { name: 'Bike', targetAmount: 340, createdAt: y1(11, 6), deadline: y1(4, 1), completedAt: y1(3, 18), deposits: [{ amount: 70, date: y1(0, 24) }, { amount: 70, date: y1(1, 28) }, { amount: 90, date: y1(2, 28) }, { amount: 110, date: y1(3, 11) }] },
    { name: 'Rail trip', targetAmount: 650, createdAt: y1(4, 2), deadline: y2(7, 18), completedAt: y2(7, 25), deposits: [{ amount: 50, date: y1(4, 9) }, { amount: 50, date: y1(5, 6) }, { amount: 250, date: y2(6, 16) }, { amount: 300, date: y2(7, 1) }] },
    { name: 'Laptop', targetAmount: 900, createdAt: y2(8, 3), deadline: ahead(y2(6, 1)), deposits: [{ amount: 100, date: y2(8, 5) }, { amount: 200, date: y2(9, 12) }, { amount: 120, date: y2(10, 3) }, { amount: 120, date: y2(11, 3) }] },
    { name: 'Erasmus trip', targetAmount: 600, createdAt: y2(9, 12), deadline: ahead(y2(6, 15)), deposits: [{ amount: 130, date: y2(9, 20) }, { amount: 80, date: y2(10, 20) }] },
  ];
  return list.map((g) => ({
    ...g,
    completedAt: g.completedAt && g.completedAt <= today ? g.completedAt : null,
    deposits: g.deposits.filter((d) => d.date <= today),
  }));
}

/** What Home showed as available at the end of each day (goal purchases are paid from savings). */
export function alexBalances(now = new Date()): { date: Date; balance: number }[] {
  const flows = [
    ...buildAlexTransactions(now).map((t) => ({ at: t.date.getTime(), amount: t.type === 'income' ? t.amount : t.note?.startsWith(GOAL_PURCHASE) ? 0 : -t.amount })),
    ...alexGoals(now).flatMap((g) => g.deposits.map((d) => ({ at: d.date.getTime(), amount: -d.amount }))),
  ].sort((a, b) => a.at - b.at);
  const byDay = new Map<number, number>();
  let balance = 0;
  for (const f of flows) byDay.set(f.at, (balance = round2(balance + f.amount)));
  return [...byDay].map(([at, left]) => ({ date: new Date(at), balance: left }));
}

export interface WishStory {
  name: string;
  price: number;
  emoji: string;
  reason?: string;
  status: 'cooling' | 'skipped' | 'bought';
  createdAt: Date;
  cooldownEndsAt: Date;
  decidedAt?: Date;
}

const HOUR = 3_600_000;

/** Impulse Guard: what's cooling now, and everything Alex slept on since moving out. */
export function alexWishlist(now = new Date()): WishStory[] {
  const { first, second } = academicYears(now);
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR);
  const past = (name: string, price: number, emoji: string, parked: Date, status: 'skipped' | 'bought' = 'skipped', reason?: string): WishStory => ({
    name, price, emoji, reason, status, createdAt: parked, cooldownEndsAt: new Date(parked.getTime() + 48 * HOUR), decidedAt: new Date(parked.getTime() + 55 * HOUR),
  });
  const all: WishStory[] = [
    { name: 'Air Max sneakers', price: 129, emoji: '👟', reason: 'Saw them on a friend', status: 'cooling', createdAt: ago(17), cooldownEndsAt: ago(-31) },
    { name: 'Mechanical keyboard', price: 79, emoji: '⌨️', reason: 'For gaming and coursework', status: 'cooling', createdAt: ago(53), cooldownEndsAt: ago(5) },
    past('Bluetooth speaker', 45, '🔊', ago(12 * 24)),
    past('LED strip lights', 35, '💡', ago(30 * 24), 'skipped', 'The room needs a mood'),
    past('Limited hoodie', 59, '🧥', utcNoon(second, 9, 30), 'skipped', 'Only 200 made'),
    past('Retro console', 110, '🎮', utcNoon(second, 8, 9)),
    past('Pro hiking backpack', 95, '🎒', utcNoon(second, 7, 6), 'skipped', 'For the rail trip'),
    past('Festival VIP upgrade', 60, '🎟️', utcNoon(second, 4, 15)),
    past('Headphones', 79, '🎧', utcNoon(second, 1, 17), 'bought', 'The flat is loud'),
    past('Smartwatch', 149, '⌚', utcNoon(second, 0, 11), 'skipped', 'Exam procrastination'),
    past('Espresso machine', 89, '☕', utcNoon(first, 11, 3), 'skipped', 'It would pay for itself. Surely.'),
  ];
  return all.filter((w) => w.createdAt < now && (!w.decidedAt || w.decidedAt < now));
}

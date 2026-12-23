// The five suggested "Talk to Future You" questions, answered for demo visitors without an AI call.
import { prisma } from '../db';
import { money } from '../lib/money';
import { addDays, todayUtcNoon } from '../lib/dates';
import { academicYears, alexBalances } from './history';
import { loadForecast, loadSubscriptions } from '../engine/context';
import { assessPurchase } from '../engine/forecast';
import { calculateGoalProgress } from '../engine/goals';
import { DISCRETIONARY, projectSavings, round2 } from '../engine/math';
import { getMonthlyStats, getTypicalMonth } from '../engine/stats';
import { fill, type Placeholders } from './fill';

/** Word for word the chips the demo shows (client/src/components/future/chat/Suggestions.tsx). */
const DEMO_QUESTIONS = [
  'Was the sneaker splurge worth it?',
  "What's my biggest money leak?",
  'How do I get the laptop by summer?',
  'What do you wish I knew at 20?',
  'Can I afford a €120 concert ticket?',
];

interface Story {
  placeholders: Placeholders;
  /** Picked to fit the situation; the {placeholders} take the live numbers. */
  answer: string;
}

interface Who {
  userId: string;
  currency: string;
  hourlyRate: number | null;
  monthlyIncome: number | null;
  ageNow: number;
  age: number;
}

async function story(index: number, who: Who): Promise<Story | null> {
  const { userId, currency } = who;
  const m = (n: number) => money(Math.round(n), currency, 0);
  const goals = await calculateGoalProgress(userId);
  const laptop = goals.find((g) => /laptop/i.test(g.name) && g.currentAmount < g.targetAmount);

  if (index === 0) {
    const tx = await prisma.transaction.findFirst({
      where: { userId, type: 'expense', isPending: false, category: { name: 'Clothes & Sneakers' }, date: { gte: addDays(todayUtcNoon(), -183) } },
      orderBy: { amount: 'desc' },
      select: { amount: true },
    });
    if (!tx || !laptop) return null;
    return {
      placeholders: { price: m(tx.amount), work: `${Math.round(tx.amount / (who.hourlyRate || 8))} hours`, share: `${Math.round((tx.amount / laptop.targetAmount) * 100)}%`, goal: laptop.name },
      answer: 'Honestly? {price} on one pair was a big swing: {work} at the café, or {share} of your {goal} goal. If you still reach for them all the time, fine. Next time, park it on the wishlist and see if you still want it two days later.',
    };
  }

  if (index === 1) {
    const stats = (await getMonthlyStats(userId, 4)).slice(0, -1);
    const thisMonth = (await getMonthlyStats(userId, 1))[0];
    const top = DISCRETIONARY.filter((c) => c !== 'Subscriptions')
      .map((c) => ({ c, avg: stats.reduce((s, x) => s + (x.byCategory[c] ?? 0), 0) / Math.max(1, stats.length) }))
      .sort((a, b) => b.avg - a.avg)[0];
    if (!top || top.avg <= 0) return null;
    // First year, October to June, against the last three full months.
    const { first } = academicYears(new Date());
    const past = await prisma.transaction.aggregate({
      where: { userId, type: 'expense', isPending: false, category: { name: top.c }, date: { gte: new Date(Date.UTC(first, 9, 1)), lt: new Date(Date.UTC(first + 1, 6, 1)) } },
      _sum: { amount: true },
    });
    const firstYear = (past._sum.amount ?? 0) / 9;
    const down = firstYear > 0 ? Math.round((1 - top.avg / firstYear) * 100) : 0;
    return {
      placeholders: { category: top.c, monthly: m(top.avg), yearly: m(top.avg * 12), so_far: m(thisMonth.byCategory[top.c] ?? 0), down: `${down}%`, goal: laptop?.name ?? 'next' },
      answer:
        top.c === 'Food Delivery'
          ? `Still food delivery${down >= 15 ? ', even though you cut it by {down} since first year. Proud of that one' : ''}. It runs about {monthly} a month, or {yearly} a year, with {so_far} so far this month. Cook once on a night you would normally order, and move what you save to your {goal} goal.`
          : '{category} is your biggest leak: about {monthly} a month, which is {yearly} a year, and {so_far} so far this month. Pick a couple of days a week where it is off the table and move what you save to your {goal} goal.',
    };
  }

  if (index === 2) {
    if (!laptop) return null;
    const today = todayUtcNoon();
    const year = today.getUTCFullYear() + (today.getUTCMonth() > 5 ? 1 : 0);
    const months = Math.max(1, Math.round((Date.UTC(year, 5, 30) - today.getTime()) / (30.44 * 86_400_000)));
    const left = round2(laptop.targetAmount - laptop.currentAmount);
    const needed = Math.ceil(left / months);
    const spare = Math.max(0, (await getTypicalMonth(userId, who.monthlyIncome)).net);
    const fits = needed <= spare;
    return {
      placeholders: { left: m(left), months: `${months} ${months === 1 ? 'month' : 'months'}`, needed: m(needed), spare: m(spare) },
      answer: fits
        ? 'Totally doable. You need {left} more, so about {needed} a month for the next {months}. You usually have around {spare} left over, so it fits. Move it the day your pay lands, before it finds other plans.'
        : 'You need {left} more, about {needed} a month for {months}, and you usually have {spare} left over. So it is tight. Trim food delivery, grab an extra café shift, or give it a bit longer.',
    };
  }

  if (index === 3) {
    const [{ found }, rules] = await Promise.all([loadSubscriptions(userId), prisma.recurringRule.findMany({ where: { userId, active: true, isSubscription: true, type: 'expense' } })]);
    const yearly = found.reduce((s, x) => s + x.yearly, 0) + rules.reduce((s, r) => s + r.amount * (r.frequency === 'weekly' ? 52 : r.frequency === 'yearly' ? 1 : 12), 0);
    const years = Math.max(1, who.age - who.ageNow);
    const scare = alexBalances().slice(20).reduce((min, x) => (x.balance < min.balance ? x : min));
    const path = projectSavings({ monthly: 20, years, annualReturn: 0.05, startBalance: 0 });
    return {
      placeholders: { age: String(who.age), age_now: String(who.ageNow), save: m(20), grows: m(path[path.length - 1].total), subs: m(yearly), low: m(scare.balance) },
      answer: 'That the scary months pass. You were down to {low} that first November, and you figured it out. Also, small beats big: {save} a month from {age_now} grows to about {grows} by {age}, if returns behave, which nobody can promise. Your subscriptions cost {subs} a year, so keep the ones you actually open.',
    };
  }

  const f = await loadForecast(userId);
  const r = assessPurchase({ points: f.points, amount: 120, day: 0, buffer: f.buffer, monthlyNet: f.monthlyNet, goals: f.goals });
  const slip = r.goalImpacts[0]?.days ?? 0;
  const answer =
    r.verdict === 'comfortable'
      ? 'Yes. You have {balance}, and even at the lowest point you would still hold {lowest} after the {ticket} ticket. Go, and remember it for me.'
      : r.verdict === 'tight' && r.lowest.balance >= f.buffer
        ? 'Yes, you can cover it. You have {balance}, and your lowest point stays at {lowest} after the {ticket} ticket. The catch is your goals, which slip about {slip}. If it is a band you love, go. If it is just plans, sleep on it.'
        : r.verdict === 'tight'
        ? `You can, but it is tight. You have {balance}, and after the {ticket} ticket your lowest point is {lowest}.${slip ? ' It also pushes your goals back about {slip}.' : ''} If it is a band you love, go. If it is just plans, sleep on it.`
        : 'Not yet. You have {balance}, and {ticket} would take you down to {lowest}. Park it on the wishlist and check again after your next money lands.';
  return { placeholders: { ticket: m(120), balance: m(f.balance), lowest: m(r.lowest.balance), slip: `${slip} days` }, answer };
}

/** A ready answer for a demo visitor's suggested question, or null for anything else. */
export async function demoCoachAnswer(userId: string, question: string, age: number): Promise<string | null> {
  const index = DEMO_QUESTIONS.indexOf(question);
  if (index < 0) return null;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true, hourlyRate: true, monthlyIncome: true, birthYear: true } });
  const ageNow = user.birthYear ? new Date().getUTCFullYear() - user.birthYear : 20;
  const s = await story(index, { userId, currency: user.currency, hourlyRate: user.hourlyRate, monthlyIncome: user.monthlyIncome, ageNow, age });
  return s && fill(s.answer, s.placeholders);
}

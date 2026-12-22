// The five suggested "Talk to Future You" questions, answered for demo visitors from saved answers.
import { z } from 'zod';
import { prisma } from '../db';
import { money } from '../lib/money';
import { addDays, todayUtcNoon } from '../lib/dates';
import { loadForecast, loadSubscriptions } from '../engine/context';
import { assessPurchase } from '../engine/forecast';
import { calculateGoalProgress } from '../engine/goals';
import { DISCRETIONARY, projectSavings, round2 } from '../engine/math';
import { getMonthlyStats, getTypicalMonth } from '../engine/stats';
import { demoTemplate, fillTemplate, type DemoSource, type Placeholders } from './ai-cache';

/** Word for word the chips the demo shows (client/src/components/future/chat/Suggestions.tsx). */
export const DEMO_QUESTIONS = [
  'Was the sneaker splurge worth it?',
  "What's my biggest money leak?",
  'How do I get the laptop by summer?',
  'What do you wish I knew at 17?',
  'Can I afford a €120 concert ticket?',
];

interface Story {
  signature: Record<string, unknown>;
  placeholders: Placeholders;
  /** Hand-written answer for when the AI can't write one. Same placeholders. */
  fallback: string;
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
  const m = (n: number, meaning: string) => ({ value: money(Math.round(n), currency, 0), meaning });
  const n = (v: number, meaning: string) => ({ value: String(v), meaning });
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
      signature: { question: DEMO_QUESTIONS[0], bought: 'a pair of sneakers', goal: laptop.name },
      placeholders: {
        price: m(tx.amount, 'what the sneakers cost'),
        work_hours: { value: `${Math.round(tx.amount / (who.hourlyRate || 8))} hours`, meaning: 'the café work it took to earn that price (unit included)' },
        goal_share: { value: `${Math.round((tx.amount / laptop.targetAmount) * 100)}%`, meaning: `share of the ${laptop.name} goal` },
      },
      fallback: `Honestly? {price} on one pair was a big swing: about {work_hours} of café work, or {goal_share} of the ${laptop.name}. If you still wear them all the time, fine. Next time, park it on the wishlist and see if you still want it two days later.`,
    };
  }

  if (index === 1) {
    const stats = (await getMonthlyStats(userId, 4)).slice(0, -1);
    const thisMonth = (await getMonthlyStats(userId, 1))[0];
    const top = DISCRETIONARY.filter((c) => c !== 'Subscriptions')
      .map((c) => ({ c, avg: stats.reduce((s, x) => s + (x.byCategory[c] ?? 0), 0) / Math.max(1, stats.length) }))
      .sort((a, b) => b.avg - a.avg)[0];
    if (!top || top.avg <= 0) return null;
    return {
      signature: { question: DEMO_QUESTIONS[1], biggest_leak: top.c },
      placeholders: {
        monthly: m(top.avg, `average spent on ${top.c} in a month`),
        yearly: m(top.avg * 12, 'the same over a year'),
        this_month: m(thisMonth.byCategory[top.c] ?? 0, 'spent on it so far this month'),
      },
      fallback: `Your biggest leak is ${top.c}: about {monthly} a month, which is {yearly} a year. This month you're at {this_month}. Pick a couple of days a week where it's off the table and move what you save straight to a goal.`,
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
      signature: { question: DEMO_QUESTIONS[2], goal: laptop.name, deadline: 'summer (end of June)', fits_in_a_typical_month: fits },
      placeholders: {
        left: m(left, 'still needed for the goal'),
        months: { value: `${months} ${months === 1 ? 'month' : 'months'}`, meaning: 'time left until summer (unit included)' },
        needed: m(needed, 'to set aside each month'),
        spare: m(spare, 'usually left over in a month'),
      },
      fallback: fits
        ? `You need {left} more, so about {needed} a month for {months}. You usually have around {spare} left over, so it fits. Move it the day your allowance lands, before it finds other plans.`
        : `You need {left} more, about {needed} a month for {months}, and you usually have {spare} left over. So it's tight. Trim food delivery and grab an extra café shift.`,
    };
  }

  if (index === 3) {
    const [{ found }, rules] = await Promise.all([loadSubscriptions(userId), prisma.recurringRule.findMany({ where: { userId, active: true, isSubscription: true, type: 'expense' } })]);
    const yearly = found.reduce((s, x) => s + x.yearly, 0) + rules.reduce((s, r) => s + r.amount * (r.frequency === 'weekly' ? 52 : r.frequency === 'yearly' ? 1 : 12), 0);
    const years = Math.max(1, who.age - who.ageNow);
    const path = projectSavings({ monthly: 20, years, annualReturn: 0.05, startBalance: 0 });
    return {
      signature: { question: DEMO_QUESTIONS[3], idea: 'small monthly saving beats big plans; check subscriptions', assumption: 'a steady yearly return that is not a promise' },
      placeholders: {
        age: n(who.age, 'your age now, as future self'),
        age_now: n(who.ageNow, 'their age today'),
        save_monthly: m(20, 'a small amount to save each month'),
        grows_to: m(path[path.length - 1].total, 'what that grows to by your age'),
        subs_yearly: m(yearly, 'all their subscriptions per year'),
      },
      fallback: `That small beats big. {save_monthly} a month from {age_now} grows to about {grows_to} by {age}, if returns behave, which nobody can promise. And check your subscriptions: together they're {subs_yearly} a year. Keep the ones you actually open.`,
    };
  }

  const f = await loadForecast(userId);
  const r = assessPurchase({ points: f.points, amount: 120, day: 0, buffer: f.buffer, monthlyNet: f.monthlyNet, goals: f.goals });
  const slip = r.goalImpacts[0]?.days ?? 0;
  const dips = r.lowest.balance < f.buffer;
  const placeholders: Placeholders = {
    ticket: m(120, 'the concert ticket price'),
    balance: m(f.balance, 'money available now'),
    lowest: m(r.lowest.balance, 'lowest the balance would get if they buy it'),
    slip_days: { value: `${slip} days`, meaning: 'how much later their savings goals would be reached (unit included); it is not a time to wait' },
  };
  const fallback =
    r.verdict === 'comfortable'
      ? `Yes. You have {balance}, and even at the lowest you'd still hold {lowest} after the {ticket} ticket. Go, and send me a photo. Well, remember it for me.`
      : r.verdict === 'tight'
        ? `You can, but it's tight. You have {balance}; after the {ticket} ticket your lowest point is {lowest}${slip ? ', and your goals slip about {slip_days}' : ''}. If it's a band you love, go. If it's just plans, sleep on it.`
        : `Not yet. You have {balance}, and {ticket} would take you down to {lowest}. Park it on the wishlist and check again after your next money lands.`;
  return { signature: { question: DEMO_QUESTIONS[4], verdict: r.verdict, dips_below_cushion: dips, slows_goals: slip > 0 }, placeholders, fallback };
}

const schema = z.object({ answer: z.string().min(40).max(700) });

/** A ready answer for a demo visitor's suggested question, or null for anything else. */
export async function demoCoachAnswer(userId: string, question: string, age: number): Promise<{ text: string; source: DemoSource } | null> {
  const index = DEMO_QUESTIONS.indexOf(question);
  if (index < 0) return null;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true, hourlyRate: true, monthlyIncome: true, birthYear: true } });
  const ageNow = user.birthYear ? new Date().getUTCFullYear() - user.birthYear : 17;
  const s = await story(index, { userId, currency: user.currency, hourlyRate: user.hourlyRate, monthlyIncome: user.monthlyIncome, ageNow, age });
  if (!s) return null;
  const written = await demoTemplate({
    id: `chat:${index}`,
    signature: s.signature,
    placeholders: s.placeholders,
    schema,
    system: [
      'You are the user’s future self, writing back to them today. You are warm, funny and honest, and you speak from experience.',
      'Answer their question in English in at most 100 words, plain text, no markdown. Short sentences, like a sharp friend texting. One useful next step when it fits. No lectures, no guilt.',
      'Use only what the situation and placeholders tell you; never invent facts about their life. Education, not financial advice: no products, stocks or crypto. Age 13+.',
    ].join('\n'),
  });
  if (written) return { text: written.out.answer, source: written.source };
  return { text: `${fillTemplate(s.fallback, s.placeholders)} (The AI is busy, so that's the short version.)`, source: 'fallback' };
}

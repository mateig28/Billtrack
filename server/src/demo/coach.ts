// "Talk to Future You" for demo visitors without an AI call: the five suggested questions, and the ones that
// arrive from a wishlist item, a price check, a goal or an insight card (client/src/lib/coach-questions.ts).
import { prisma } from '../db';
import { money } from '../lib/money';
import { addDays, todayUtcNoon } from '../lib/dates';
import { academicYears, alexBalances } from './history';
import { loadForecast, loadSubscriptions } from '../engine/context';
import { assessPurchase } from '../engine/forecast';
import { calculateGoalProgress } from '../engine/goals';
import { DISCRETIONARY, projectSavings, round2 } from '../engine/math';
import { getMonthlyStats, getTypicalMonth } from '../engine/stats';
import { loadInsights } from '../engine/insight-data';
import { fill, type Placeholders } from './fill';
import { debtStatus } from '../engine/shared';
import { friendBalances, openDebts } from '../social/service';

/** Word for word the chips the demo shows (client/src/components/future/chat/Suggestions.tsx). */
const DEMO_QUESTIONS = [
  'Was the sneaker splurge worth it?',
  "What's my biggest money leak?",
  'How do I get the laptop by summer?',
  'What do you wish I knew at 20?',
  'Can I afford a €120 concert ticket?',
  'Who owes me money?',
  'Can I afford the Erasmus trip if Leo pays me back?',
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

  if (index === 5) {
    const { people, owedToYou } = await friendBalances(userId);
    const owing = people.filter((p) => p.net > 0);
    if (!owing.length) return { placeholders: {}, answer: 'Right now, nobody. Everyone is square with you, which is rarer than it sounds. Enjoy it.' };
    const exact = (n: number) => money(n, currency, n % 1 ? 2 : 0);
    const late = (await openDebts(userId)).find((d) => d.creditor === userId && debtStatus(d) === 'overdue');
    const lateName = late && people.find((p) => p.party === late.debtor)?.name.split(' ')[0];
    return {
      placeholders: { total: exact(owedToYou), list: owing.map((p) => `${p.name.split(' ')[0]} (${exact(p.net)})`).join(', '), late: lateName ?? '' },
      answer: lateName
        ? 'You are owed {total}: {list}. {late} is past the date, so send a friendly nudge from Friends. Asking is not rude. Quietly resenting a flatmate for a month is.'
        : 'You are owed {total}: {list}. Nothing is late yet. Settle up the next time you are in the same room, while everyone still remembers why.',
    };
  }

  if (index === 6) {
    const erasmus = goals.find((g) => /erasmus/i.test(g.name));
    if (!erasmus) return null;
    const left = round2(Math.max(0, erasmus.targetAmount - erasmus.currentAmount));
    const owed = (await friendBalances(userId)).people.find((p) => /^leo\b/i.test(p.name))?.net ?? 0;
    const back = Math.max(0, owed);
    const rest = round2(Math.max(0, left - back));
    const spare = Math.max(0, (await getTypicalMonth(userId, who.monthlyIncome)).net);
    const months = spare > 0 ? Math.max(1, Math.ceil(rest / spare)) : 0;
    return {
      placeholders: { left: m(left), back: m(back), rest: m(rest), spare: m(spare), months: `${months} ${months === 1 ? 'month' : 'months'}` },
      answer:
        back <= 0
          ? 'Leo is square with you already, so the trip is down to you: {left} to go, and a normal month leaves about {spare}. Move some the day your pay lands.'
          : rest <= 0
            ? 'Yes. You need {left} more and Leo owes you {back}, which covers it. Nudge him, kindly, and send it straight to the Erasmus goal before it turns into snacks.'
            : months
              ? 'Leo paying you back helps: {back} of the {left} you still need. That leaves {rest}, about {months} of what you usually have left over. So yes, if the {back} goes straight to the goal.'
              : 'Leo’s {back} covers part of the {left} you need, leaving {rest}. A normal month has nothing spare right now, so trim one thing first.',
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

/** What to do about each kind of insight, by the start of its id. */
const INSIGHT_ADVICE: Record<string, string> = {
  ready: 'Two days ago you wanted it. If you had to walk to a shop and pay in cash right now, would you? If you hesitated, let it go.',
  overdue: 'Do it today, in two short lines, no big speech. The longer a small debt sits, the weirder it gets.',
  autosaved: 'Move the same amount in your bank app so it is really out of reach, then leave the rules alone. Boring is the point.',
  'budget-over': 'No drama, the month is not ruined. Leave this one alone for a week, cook something you like, and start fresh on the 1st.',
  'budget-near': 'You can still land this. Split what is left over the days to go, and skip the ones you will not remember next week.',
  payday: 'Move it now, before the week finds other plans for it. You never miss money you did not see sitting there.',
  pace: 'It is early enough to turn. Pick the one purchase you enjoyed least and skip the next one like it.',
  win: 'Keep going, and give the difference a job: move it to a goal today so it does not quietly vanish.',
  price: 'Prices creep because nobody checks. Ask yourself if you would sign up today at the new price. If not, cancel.',
  subs: 'Open each one and ask when you last used it. Track the keepers so they stop surprising you, and cancel the rest tonight.',
  'goal-behind': 'Either move the date or move the money. Both are fine. Try a smaller trim in What-if and see which one stings less.',
  'goal-track': 'This is what working looks like: a bit boring. Set the money aside the day you get paid and leave it alone.',
  year: 'A year apart, same days: that is the fairest comparison you will get. Look at what moved most in Reports and decide if you like the direction.',
  'year-rate': 'That gap is the whole game. Raise what you set aside on payday by the same amount, before your lifestyle notices.',
  streak: 'Nice run. Do not white-knuckle it: plan one treat, enjoy it, carry on.',
  guard: 'All that money for waiting two days. Keep parking things there, it is the easiest saving you do.',
};

async function contextual(userId: string, question: string, currency: string): Promise<string | null> {
  const m = (n: number) => money(Math.round(n), currency, 0);

  const wish = /^Should I buy “(.+)” for .+\?$/.exec(question);
  const price = /^Is “(.+)” for (.+) worth it right now\?$/.exec(question);
  if (wish || price) {
    const item = wish ? await prisma.wishlistItem.findFirst({ where: { userId, name: wish[1] } }) : null;
    const amount = item?.price ?? (price ? Number(price[2].replace(/[^\d.]/g, '')) : NaN);
    if (!(amount > 0)) return null;
    const f = await loadForecast(userId);
    const r = assessPurchase({ points: f.points, amount, day: 0, buffer: f.buffer, monthlyNet: f.monthlyNet, goals: f.goals });
    const slip = r.goalImpacts[0];
    const afford =
      r.verdict === 'comfortable' ? 'The money is there: your lowest point would still be {lowest}.' : r.verdict === 'tight' ? 'You can cover it, but it costs you something: your lowest point drops to {lowest}.' : 'Not right now: it would take you down to {lowest}.';
    const delay = slip && slip.days > 0 ? ' It also pushes {goal} back about {slip} days.' : '';
    const advice =
      item?.status === 'cooling' && item.cooldownEndsAt > new Date()
        ? ' The timer is still running, so let it run. Most things on this list stop calling your name by day two.'
        : r.verdict === 'not_yet'
          ? ' Park it and look again after your next money lands.'
          : ' If you would still want it next month, get it and enjoy it. If you are not sure, that is your answer.';
    return fill(afford + delay + advice, { lowest: m(r.lowest.balance), goal: slip?.name ?? 'your goal', slip: String(slip?.days ?? 0) });
  }

  const goalName = /^How do I reach my “(.+)” goal sooner\?$/.exec(question)?.[1];
  if (goalName) {
    const goal = (await calculateGoalProgress(userId)).find((g) => g.name === goalName);
    if (!goal) return null;
    const left = round2(goal.targetAmount - goal.currentAmount);
    if (left <= 0) return fill('You already did it. {goal} is fully funded, so go and enjoy it. You earned this one.', { goal: goal.name });
    const { net, byCategory } = await getTypicalMonth(userId);
    const delivery = byCategory['Food Delivery'] ?? 0;
    const spare = Math.max(0, net);
    const months = (monthly: number) => Math.max(1, Math.ceil(left / monthly));
    if (spare < 1) return fill('You need {left} more for {goal}, and right now a normal month leaves nothing over. Start with one small trim and move it the day you get paid.', { left: m(left), goal: goal.name });
    const boost = delivery / 2;
    return fill(
      `You need {left} more. If all your usual {spare} a month went to {goal}, that is about {slow}.${boost >= 5 && months(spare + boost) < months(spare) ? ' Halve the food deliveries and it drops to {fast}.' : ''} The trick that worked for me: move the money on payday, not on the 30th.`,
      { left: m(left), spare: m(spare), goal: goal.name, slow: `${months(spare)} ${months(spare) === 1 ? 'month' : 'months'}`, fast: `${months(spare + boost)} ${months(spare + boost) === 1 ? 'month' : 'months'}` },
    );
  }

  const title = /^“(.+)”: what should I do about it\?$/.exec(question)?.[1];
  if (title) {
    const insight = (await loadInsights(userId)).find((i) => i.title === title);
    const advice = insight && INSIGHT_ADVICE[insight.id.split(':')[0]];
    return insight && advice ? `${insight.body} ${advice}` : null;
  }
  return null;
}

/** A ready answer for a demo visitor's question, or null when it needs the AI. */
export async function demoCoachAnswer(userId: string, question: string, age: number): Promise<string | null> {
  const index = DEMO_QUESTIONS.indexOf(question);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { currency: true, hourlyRate: true, monthlyIncome: true, birthYear: true } });
  if (index < 0) return contextual(userId, question, user.currency);
  const ageNow = user.birthYear ? new Date().getUTCFullYear() - user.birthYear : 20;
  const s = await story(index, { userId, currency: user.currency, hourlyRate: user.hourlyRate, monthlyIncome: user.monthlyIncome, ageNow, age });
  return s && fill(s.answer, s.placeholders);
}

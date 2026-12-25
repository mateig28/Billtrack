// The Home feed: plain rules over the user's numbers, no AI. Pure functions.
import { money } from '../lib/money';
import { DISCRETIONARY, round2 } from './math';
import { INSIGHT_PRIORITY, type Struggle } from './personalize';

export interface Insight {
  id: string;
  tone: 'positive' | 'neutral' | 'warning';
  title: string;
  body: string;
  cta?: { label: string; to: string } | { label: string; deposit: { goalId: string; amount: number } };
}

export interface InsightData {
  currency: string;
  now: Date;
  monthlyIncome: number;
  monthlyNet: number;
  /** This month's expenses. */
  spentThisMonth: { category: string; amount: number; date: Date }[];
  /** Average full month per category (last 3). */
  typical: Record<string, number>;
  budgets: { category: string; limit: number; spent: number }[];
  goals: { id: string; name: string; target: number; saved: number; deadline: Date | null }[];
  newSubscriptions: { name: string; yearly: number }[];
  priceIncreases: { name: string; from: number; to: number }[];
  /** Latest money in from the last 3 days, if any. */
  recentIncome: { amount: number; date: Date } | null;
  /** Deposits made since that money arrived. */
  savedSinceIncome: boolean;
  wishlist: { ready: { name: string; price: number }[]; savedTotal: number; savedCount: number };
  /** Days since the last discretionary purchase; null if there never was one. */
  quietDays: number | null;
  /** The same days a year ago; null without that much history. */
  yearAgo?: { spent: number; topCategory: { name: string; then: number; now: number } | null; rateThen: number | null; rateNow: number | null } | null;
  /** The latest overdue debt, in either direction. */
  overdue?: { id: string; name: string; amount: number; days: number; owedToYou: boolean } | null;
  /** Set aside by auto-save rules this month. */
  autoSaved?: number;
  /** What the person said they struggle with: those cards come first. */
  struggles?: Struggle[];
}

export function buildInsights(d: InsightData, dismissed: Set<string>): Insight[] {
  const month = d.now.toISOString().slice(0, 7);
  const day = d.now.getUTCDate();
  const monthDays = new Date(Date.UTC(d.now.getUTCFullYear(), d.now.getUTCMonth() + 1, 0)).getUTCDate();
  const fmt = (n: number, dec?: 0 | 2) => money(n, d.currency, dec);
  const out: (Insight & { rank: number })[] = [];
  // Ids are remembered when a card is dismissed, so they have to fit the 200 characters we store.
  const add = (rank: number, insight: Insight) => out.push({ rank, ...insight, id: insight.id.slice(0, 200) });

  for (const item of d.wishlist.ready.slice(0, 1)) {
    add(1, { id: `ready:${item.name}`, tone: 'neutral', title: 'Still want it?', body: `The wait on ${item.name} (${fmt(item.price)}) is over. Decide with a cool head.`, cta: { label: 'Decide', to: '/future?tab=wishlist' } });
  }

  if (d.overdue) {
    const { id, name, amount, days, owedToYou } = d.overdue;
    const late = `${days} ${days === 1 ? 'day' : 'days'} overdue`;
    add(1.5, { id: `overdue:${id}:${month}`, tone: 'warning', title: owedToYou ? `${name}’s ${fmt(amount)} is ${late}` : `You’re ${late} with ${name}`, body: owedToYou ? 'A friendly nudge usually does it.' : `${fmt(amount)} to go. Sort it and stay the reliable one.`, cta: { label: 'Open debts', to: '/friends?tab=debts' } });
  }
  if (d.autoSaved && d.autoSaved > 0) {
    add(8.5, { id: `autosaved:${month}`, tone: 'positive', title: `${fmt(d.autoSaved)} saved itself`, body: 'Your auto-save rules did that this month. You did nothing. Perfect.', cta: { label: 'See rules', to: '/goals?tab=autosave' } });
  }

  const spent: Record<string, number> = {};
  for (const t of d.spentThisMonth) spent[t.category] = (spent[t.category] ?? 0) + t.amount;

  for (const b of d.budgets) {
    const used = b.limit > 0 ? b.spent / b.limit : 0;
    if (used > 1) add(2, { id: `budget-over:${b.category}:${month}`, tone: 'warning', title: `${b.category} is over budget`, body: `${fmt(b.spent)} spent of ${fmt(b.limit)}. That's ${fmt(round2(b.spent - b.limit))} past the line.`, cta: { label: 'See budgets', to: '/budgets' } });
    else if (used >= 0.8) add(5, { id: `budget-near:${b.category}:${month}`, tone: 'warning', title: `${b.category} is at ${Math.round(used * 100)}%`, body: `${fmt(round2(b.limit - b.spent))} left for the rest of the month.`, cta: { label: 'See budgets', to: '/budgets' } });
  }

  const goal = d.goals.find((g) => g.saved < g.target);
  if (goal && d.recentIncome && !d.savedSinceIncome) {
    const amount = Math.min(round2(goal.target - goal.saved), Math.max(5, Math.round((d.recentIncome.amount * 0.2) / 5) * 5));
    add(3, { id: `payday:${d.recentIncome.date.toISOString().slice(0, 10)}`, tone: 'positive', title: 'Money just came in', body: `Move ${fmt(amount)} to ${goal.name} before it finds other plans?`, cta: { label: `Move ${fmt(amount)}`, deposit: { goalId: goal.id, amount } } });
  }

  for (const category of DISCRETIONARY) {
    const usual = d.typical[category] ?? 0;
    if (usual <= 0 || d.budgets.some((b) => b.category === category && b.spent / b.limit >= 0.8)) continue;
    const pace = (usual * day) / monthDays;
    const now = spent[category] ?? 0;
    if (now > pace * 1.3 && now - pace > d.monthlyIncome * 0.05) {
      add(4, { id: `pace:${category}:${month}`, tone: 'warning', title: `${category} is running hot`, body: `${fmt(now)} so far. By this day you're usually around ${fmt(pace, 0)}.`, cta: { label: 'Take a look', to: '/activity' } });
    } else if (day >= 10 && usual > d.monthlyIncome * 0.05 && now < pace * 0.75) {
      add(8, { id: `win:${category}:${month}`, tone: 'positive', title: now === 0 ? `Nothing on ${category} yet` : `${category} is down ${Math.round((1 - now / pace) * 100)}%`, body: `${fmt(now)} so far against a usual ${fmt(pace, 0)}. Nice.` });
    }
  }

  for (const p of d.priceIncreases.slice(0, 1)) {
    add(4, { id: `price:${p.name}:${p.to}`, tone: 'warning', title: `${p.name} got pricier`, body: `It went from ${fmt(p.from)} to ${fmt(p.to)}. Still worth it?`, cta: { label: 'Review', to: '/activity?tab=subscriptions' } });
  }
  if (d.newSubscriptions.length) {
    const names = d.newSubscriptions.map((s) => s.name);
    const yearly = d.newSubscriptions.reduce((s, x) => s + x.yearly, 0);
    const list = names.length === 1 ? names[0] : names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    add(4, { id: `subs:${names.join('+')}`, tone: 'neutral', title: names.length === 1 ? 'Found a subscription' : `Found ${names.length} subscriptions`, body: `${list} ${names.length === 1 ? 'keeps' : 'keep'} charging you, about ${fmt(yearly, 0)} a year.`, cta: { label: 'Review', to: '/activity?tab=subscriptions' } });
  }

  if (goal?.deadline && goal.deadline > d.now) {
    const months = Math.max(1, (goal.deadline.getTime() - d.now.getTime()) / (30.44 * 86_400_000));
    const needed = (goal.target - goal.saved) / months;
    if (needed > d.monthlyNet) add(6, { id: `goal-behind:${goal.id}:${month}`, tone: 'warning', title: `${goal.name} needs a push`, body: `It takes ${fmt(Math.ceil(needed), 0)} a month to make your date. You usually have ${fmt(Math.max(0, Math.round(d.monthlyNet)), 0)} left.`, cta: { label: 'Try What-if', to: '/future?tab=what-if' } });
    else add(9, { id: `goal-track:${goal.id}:${month}`, tone: 'positive', title: `${goal.name} is on track`, body: `${fmt(Math.ceil(needed), 0)} a month gets you there, and you usually have ${fmt(Math.round(d.monthlyNet), 0)} left.`, cta: { label: 'See goals', to: '/goals' } });
  }

  if (d.yearAgo && d.yearAgo.spent > 0) {
    const { spent: then, topCategory: top, rateThen, rateNow } = d.yearAgo;
    const now = d.spentThisMonth.reduce((s, t) => s + t.amount, 0);
    const change = Math.round((now / then - 1) * 100);
    const name = d.now.toLocaleDateString('en', { month: 'long', timeZone: 'UTC' });
    const detail = top ? ` ${top.name} alone went from ${fmt(top.then, 0)} to ${fmt(top.now, 0)}.` : '';
    if (rateThen !== null && rateNow !== null && rateNow >= 0.05 && rateNow - rateThen >= 0.05) {
      const before = rateThen <= 0 ? 'nothing was left over' : `it was ${Math.round(rateThen * 100)}%`;
      add(4.5, { id: `year-rate:${month}`, tone: 'positive', title: 'You keep more than a year ago', body: `Lately ${Math.round(rateNow * 100)}% of what comes in stays with you. This time last year ${before}.`, cta: { label: 'See reports', to: '/reports' } });
    } else if (change <= -10) {
      add(4.5, { id: `year:${month}`, tone: 'positive', title: `${name} is ${-change}% lighter than last year`, body: `${fmt(now, 0)} so far, against ${fmt(then, 0)} by this day back then.${detail}`, cta: { label: 'See reports', to: '/reports' } });
    } else if (change >= 15) {
      add(5.5, { id: `year:${month}`, tone: 'warning', title: `${name} is ${change}% pricier than last year`, body: `${fmt(now, 0)} so far, against ${fmt(then, 0)} by this day back then.${detail}`, cta: { label: 'See reports', to: '/reports' } });
    }
  }

  if (d.quietDays !== null && d.quietDays >= 3) {
    add(7, { id: `streak:${month}:${Math.floor(d.quietDays / 3)}`, tone: 'positive', title: `${d.quietDays}-day streak`, body: `${d.quietDays} days without an impulse-type purchase. Quietly impressive.` });
  }
  if (d.wishlist.savedCount > 0) {
    add(10, { id: `guard:${d.wishlist.savedCount}`, tone: 'positive', title: `${fmt(d.wishlist.savedTotal)} stayed with you`, body: `Impulse Guard helped you skip ${d.wishlist.savedCount} ${d.wishlist.savedCount === 1 ? 'thing' : 'things'}.`, cta: { label: 'Open wishlist', to: '/future?tab=wishlist' } });
  }

  const priority = new Set((d.struggles ?? []).flatMap((s) => INSIGHT_PRIORITY[s]));
  const weight = (i: { id: string; rank: number }) => i.rank - (priority.has(i.id.split(':')[0]) ? 20 : 0);
  return out
    .filter((i) => !dismissed.has(i.id))
    .sort((a, b) => weight(a) - weight(b))
    .slice(0, 5)
    .map(({ rank: _rank, ...insight }) => insight);
}

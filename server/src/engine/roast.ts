// The no-AI roast: same totals, hand-written punchlines. Pure functions.
import { money } from '../lib/money';
import { DISCRETIONARY } from './math';

export interface RoastFacts {
  month: string;
  currency: string;
  total: number;
  income: number;
  previousTotal: number;
  categories: { name: string; total: number; changeVsLastMonth: number }[];
  deliveries: number;
  topMerchants: { name: string; total: number; count: number }[];
  biggest: { what: string; amount: number } | null;
  overBudget: { category: string; over: number }[];
  goals: { name: string; percent: number }[];
}

export interface Roast {
  title: string;
  lines: string[];
  verdict: string;
  oneTip: string;
}

/** The category worth teasing: a treat if there is one, rather than the food shop. */
export const topTreat = (f: RoastFacts) => f.categories.find((c) => DISCRETIONARY.includes(c.name)) ?? f.categories[0];

export function templateRoast(f: RoastFacts, mode: 'gentle' | 'brutal'): Roast {
  const brutal = mode === 'brutal';
  const fmt = (n: number) => money(n, f.currency, 0);
  const lines: string[] = [];
  const top = topTreat(f);
  if (top) lines.push(brutal ? `${fmt(top.total)} on ${top.name}. That isn't a category, it's a lifestyle choice.` : `${top.name} took first place with ${fmt(top.total)}. A loyal relationship.`);
  if (f.deliveries >= 3) lines.push(brutal ? `${f.deliveries} food deliveries. The drivers know your door better than your friends do.` : `${f.deliveries} food deliveries. Your kitchen says hi.`);
  if (f.biggest) lines.push(brutal ? `${fmt(f.biggest.amount)} in one go on "${f.biggest.what}". Bold. No notes. Some notes.` : `Biggest moment: ${fmt(f.biggest.amount)} on "${f.biggest.what}". Hope it sparked joy.`);
  const merchant = f.topMerchants.find((m) => m.count >= 3);
  if (merchant) lines.push(`${merchant.name} saw you ${merchant.count} times. At this point, ask for a loyalty card.`);
  if (f.overBudget.length) lines.push(brutal ? `${f.overBudget[0].category} blew past its budget by ${fmt(f.overBudget[0].over)}. The budget was not a suggestion.` : `${f.overBudget[0].category} slipped ${fmt(f.overBudget[0].over)} over budget. It happens.`);
  if (f.previousTotal > 0) {
    const change = Math.round(((f.total - f.previousTotal) / f.previousTotal) * 100);
    if (change !== 0) lines.push(change > 0 ? `Spending is up ${change}% on last month. Growth, but not that kind.` : `Spending is down ${-change}% on last month. Who are you, and keep going.`);
  }
  while (lines.length < 3) lines.push(['Honestly, a quiet month. Suspiciously quiet.', 'Your wallet filed no complaints.', 'Hard to roast someone this sensible.'][lines.length]);

  const spare = f.income - f.total;
  return {
    title: brutal ? 'Well, well, well.' : 'A gentle little roast',
    lines: lines.slice(0, 5),
    verdict: spare >= 0 && spare < f.income * 0.05 ? `You spent ${fmt(f.total)} and kept ${fmt(spare)}. Break-even, just about.` : spare >= 0 ? `You spent ${fmt(f.total)} and still kept ${fmt(spare)}. Fine. You're fine.` : `You spent ${fmt(-spare)} more than came in. Future you has questions.`,
    oneTip: top ? `Set a ${top.name} budget a bit under ${fmt(top.total)} and check it once a week.` : 'Log what you spend for two weeks. Patterns show up fast.',
  };
}

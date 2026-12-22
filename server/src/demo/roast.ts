// The demo's first roast for this month and last. "Roast me again" asks the AI.
import { money } from '../lib/money';
import { topTreat, type Roast, type RoastFacts } from '../engine/roast';

export function demoRoast(f: RoastFacts, mode: 'gentle' | 'brutal'): Roast {
  const brutal = mode === 'brutal';
  const fmt = (v: number) => money(Math.round(v), f.currency, 0);
  const spare = f.income - f.total;
  const change = f.previousTotal > 0 ? Math.round(((f.total - f.previousTotal) / f.previousTotal) * 100) : 0;
  const top = topTreat(f);
  const over = f.overBudget[0];
  const goal = f.goals[0]?.name;
  const delivery = f.deliveries >= 3;

  const lines = [
    delivery &&
      (brutal
        ? `${f.deliveries} food deliveries. The drivers know your door better than your friends do.`
        : `${f.deliveries} food deliveries. Your kitchen says hi, and asks if it did something wrong.`),
    top && (brutal ? `${fmt(top.total)} on ${top.name}. That's not a category, that's a lifestyle choice.` : `${top.name} took first place with ${fmt(top.total)}. A very loyal relationship.`),
    f.biggest && (brutal ? `${fmt(f.biggest.amount)} in one go on "${f.biggest.what}". Bold. No notes. Some notes.` : `Biggest single buy: "${f.biggest.what}" for ${fmt(f.biggest.amount)}. Hope it's pulling its weight.`),
    over && (brutal ? `${over.category} blew past its budget by ${fmt(over.over)}. It was not a suggestion.` : `${over.category} slipped ${fmt(over.over)} past its budget. It happens to the best of us.`),
    change < 0 && (brutal ? `Spending is down ${-change}% on last month. Who are you, and what did you do with the old you?` : `Spending is down ${-change}% on last month. Quietly impressive.`),
    change > 0 && (brutal ? `Spending is up ${change}% on last month. Growth, just not that kind.` : `Spending is up ${change}% on last month. We noticed. Gently.`),
  ].filter((l): l is string => Boolean(l));
  while (lines.length < 3) lines.push(['A quiet month. Suspiciously quiet.', 'Your wallet filed no complaints.', 'Hard to roast someone this sensible.'][lines.length]);

  return {
    title: brutal ? 'Well, well, well.' : 'A gentle little roast',
    lines: lines.slice(0, 5),
    verdict:
      spare >= 0 && spare < f.income * 0.05
        ? brutal
          ? `${fmt(spare)} left over. Don't spend it all in one place.`
          : `You spent ${fmt(f.total)} and kept ${fmt(spare)}. Break-even still counts, just about.`
        : spare >= 0
        ? brutal
          ? `You still kept ${fmt(spare)}, so you're not doomed. Just dramatic.`
          : `You spent ${fmt(f.total)} and still kept ${fmt(spare)}. That's a win${goal ? ` your ${goal} can feel` : ''}.`
        : `You spent ${fmt(-spare)} more than came in. Future you would like a word.`,
    oneTip: delivery
      ? `Cook once on a night you'd normally order in, and move what you save${goal ? ` to your ${goal}` : ' to a goal'}.`
      : top
        ? `Give ${top.name} a budget a bit under ${fmt(top.total)} and check it once a week.`
        : 'Log what you spend for two weeks. Patterns show up fast.',
  };
}

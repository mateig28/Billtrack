// "A note from Future You": a short AI reflection for confirmed adults, a templated one otherwise.
import { aiObject } from '../ai/generate';
import { z } from '../lib/http';
import type { ReportData } from './data';
import { formatMoney, monthName } from './format';

export interface FutureNote {
  note: string;
  suggestion: string;
}

const schema = z.object({
  note: z.string().min(1).max(600),
  suggestion: z.string().min(1).max(280),
});

export function templateNote(d: ReportData): FutureNote {
  const { income, expenses, savings } = d.totals;
  const month = monthName(d.month);
  const money = (n: number) => formatMoney(n, d.currency);
  if (income + expenses + savings === 0) {
    return { note: `${month} is a blank page so far. No judgement: blank pages are where good habits start.`, suggestion: 'Log the next thing you buy. One entry is enough to get the story going.' };
  }
  const note =
    d.net >= 0
      ? `${month} left you ${money(d.net)} ahead${savings > 0 ? `, and ${money(savings)} went to savings` : ''}. From where I'm sitting, months like this are the ones that added up.`
      : `${month} cost ${money(-d.net)} more than it brought in. It happens. What I remember is that you looked, and that is how it turned around.`;
  const over = d.budgets.find((b) => b.spent > b.amount);
  const top = d.categories[0];
  const suggestion = over
    ? `${over.name} went ${money(over.spent - over.amount)} over budget. Give it a weekly limit next month and check it on Fridays.`
    : top && top.total > 0
      ? `${top.name} was your biggest category at ${money(top.total)}. Try trimming a tenth of it, about ${money(top.total / 10)}, and send that to a goal.`
      : 'Set aside a small amount the day money arrives, before anything else gets to it.';
  return { note, suggestion };
}

/** Aggregates only: no names of people, merchants or goals. */
export function noteFacts(d: ReportData) {
  return {
    month: `${monthName(d.month)} ${d.year}`,
    monthStillRunning: d.comparedToDay !== null,
    currency: d.currency,
    moneyIn: d.totals.income,
    moneyOut: d.totals.expenses,
    movedToSavings: d.totals.savings,
    previousMonthSamePeriod: d.prev,
    topCategories: d.categories.slice(0, 5).map((c) => ({ name: c.name, spent: c.total, previousMonth: c.prev })),
    budgetsOver: d.budgets.filter((b) => b.spent > b.amount).map((b) => ({ category: b.name, budget: b.amount, spent: b.spent })),
    budgetsKept: d.budgets.filter((b) => b.spent <= b.amount).length,
    skippedImpulseBuys: { count: d.impulse.count, amount: d.impulse.saved },
    goalProgressPercent: d.goals.map((g) => g.percent),
  };
}

/** `ok: false` means the AI should have answered and didn't, so the result isn't worth keeping for long. */
export async function futureNote(d: ReportData, useAi: boolean): Promise<FutureNote & { ok: boolean }> {
  if (!useAi || d.totals.income + d.totals.expenses === 0) return { ...templateNote(d), ok: true };
  try {
    const facts = noteFacts(d);
    const { object } = await aiObject({
      feature: 'monthly-report-note',
      schema,
      system:
        'You are the reader’s future self writing a short note at the end of their monthly money report. Warm, confident, a little witty, never preachy, short sentences. English. ' +
        '"note": 2 to 4 sentences reflecting on the month using only the numbers given. "suggestion": one concrete, small thing to do next month. ' +
        'Educational only: never recommend specific investments, products, companies or crypto. No greeting, no sign-off, no emoji.',
      prompt: JSON.stringify(facts),
      cacheInput: facts,
      // The whole report should be ready in under five seconds.
      timeoutMs: 3_000,
      maxTotalMs: 3_200,
    });
    return { ...object, ok: true };
  } catch (err) {
    console.warn('[report] note fell back to the template:', (err as Error).message);
    return { ...templateNote(d), ok: false };
  }
}

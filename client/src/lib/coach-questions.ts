import { formatMoney } from './format';

/**
 * Questions the "Ask Future You" links fill in for you. The demo answers these without the AI,
 * so the wording has to match server/src/demo/coach.ts.
 */
const price = (n: number) => formatMoney(n, undefined, { decimals: Number.isInteger(n) ? 0 : 2 });

export const askAbout = {
  wish: (name: string, amount: number) => `Should I buy “${name}” for ${price(amount)}?`,
  purchase: (name: string, amount: number) => `Is “${name}” for ${price(amount)} worth it right now?`,
  goal: (name: string) => `How do I reach my “${name}” goal sooner?`,
  insight: (title: string) => `“${title}”: what should I do about it?`,
};

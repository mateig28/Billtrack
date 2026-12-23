import type { HomeCardId, Tone } from './personalize';

export const TONE_NAMES: Record<Tone, string> = { gentle: 'Gentle', balanced: 'Balanced', brutal: 'Brutally honest' };

export const HOME_CARD_NAMES: Record<HomeCardId, string> = {
  ask: 'Ask Future You', log: 'Quick logging', guard: 'Impulse Guard', safe: 'Safe to spend', subscriptions: 'Subscriptions', budgets: 'Budgets',
  insights: 'Worth knowing', spending: 'Spending', recent: 'Recent activity', goals: 'Goals', upcoming: 'Coming up', roast: 'Roast my month',
};

/** "Rent, Gym and 2 more" */
export function listNames(names: string[], max = 4): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length > max) return `${names.slice(0, max - 1).join(', ')} and ${names.length - max + 1} more`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// The Vireo category tree, aimed at 16–22 year olds.
// `icon` is a lucide-react icon name, `color` a chart token name (see client/src/lib/categories.tsx).

export interface CategoryDef {
  name: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
  sortOrder: number;
}

const expense: Array<[string, string]> = [
  ['Groceries', 'ShoppingBasket'],
  ['Eating Out', 'Utensils'],
  ['Food Delivery', 'Bike'],
  ['Transport', 'Bus'],
  ['Shopping', 'ShoppingBag'],
  ['Clothes & Sneakers', 'Shirt'],
  ['Tech & Gaming', 'Gamepad2'],
  ['Subscriptions', 'Repeat'],
  ['Entertainment', 'Ticket'],
  ['Education', 'GraduationCap'],
  ['Health & Fitness', 'Dumbbell'],
  ['Personal Care', 'Sparkles'],
  ['Gifts', 'Gift'],
  ['Travel', 'Plane'],
  ['Other', 'CircleDashed'],
];

const income: Array<[string, string]> = [
  ['Allowance', 'Wallet'],
  ['Part-time Job', 'Briefcase'],
  ['Side Hustle', 'Rocket'],
  ['Gifts', 'Gift'],
  ['Refunds', 'Undo2'],
  ['Other Income', 'Coins'],
];

const chart = (i: number) => `chart-${(i % 6) + 1}`;

export const CATEGORY_TREE: CategoryDef[] = [
  ...expense.map(([name, icon], i) => ({ name, type: 'expense' as const, icon, color: chart(i), sortOrder: i + 1 })),
  ...income.map(([name, icon], i) => ({ name, type: 'income' as const, icon, color: chart(i), sortOrder: i + 1 })),
];

/**
 * Legacy (pre-Vireo) category identifiers → new categories. Only used by server/src/scripts/migrate-categories.ts.
 * Keys are normalized with legacyKey(): lowercase, accents stripped,
 * `${type}:${parent}` (parent + budgets) or `${type}:${parent}/${sub}` (per subcategory).
 */
export const LEGACY_CATEGORY_MAP: Record<string, string> = {
  'expense:liber': 'Other',
  'expense:liber/iesiri': 'Entertainment',
  'expense:liber/mancare/cafea': 'Eating Out',
  'expense:liber/haine': 'Clothes & Sneakers',
  'expense:liber/entertainment': 'Entertainment',
  'expense:liber/transport': 'Transport',
  'expense:liber/altele': 'Other',
  'expense:investitie in mine': 'Education',
  'expense:investitie in mine/cursuri': 'Education',
  'expense:investitie in mine/carti': 'Education',
  'expense:investitie in mine/tools/software': 'Tech & Gaming',
  'expense:investitie in mine/networking': 'Education',
  'expense:investitie in mine/altele': 'Education',
  'expense:necesar': 'Other',
  'expense:necesar/chirie': 'Other',
  'expense:necesar/utilitati': 'Other',
  'expense:necesar/sanatate': 'Health & Fitness',
  'expense:necesar/telefon/internet': 'Subscriptions',
  'expense:necesar/altele': 'Other',
  'income:recurent': 'Allowance',
  'income:recurent/internship': 'Part-time Job',
  'income:recurent/alocatie': 'Allowance',
  'income:recurent/salariu': 'Part-time Job',
  'income:recurent/altele': 'Other Income',
  'income:ocazional': 'Other Income',
  'income:ocazional/cadouri': 'Gifts',
  'income:ocazional/freelancing': 'Side Hustle',
  'income:ocazional/vanzari': 'Side Hustle',
  'income:ocazional/altele': 'Other Income',
};

export function legacyKey(type: string, parent: string, sub?: string | null): string {
  const n = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return sub ? `${type}:${n(parent)}/${n(sub)}` : `${type}:${n(parent)}`;
}

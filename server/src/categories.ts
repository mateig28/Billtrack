// The Vireo category tree, aimed at university students and first-jobbers (18–25).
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
  ['Rent & Bills', 'House'],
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
  ['Part-time Job', 'Briefcase'],
  ['Family Support', 'HeartHandshake'],
  ['Scholarship', 'Award'],
  ['Side Hustle', 'Rocket'],
  ['Gifts', 'Gift'],
  ['Refunds', 'Undo2'],
  ['Other Income', 'Coins'],
  ['Full-time Job', 'Briefcase'],
];

const chart = (i: number) => `chart-${(i % 6) + 1}`;

export const CATEGORY_TREE: CategoryDef[] = [
  ...expense.map(([name, icon], i) => ({ name, type: 'expense' as const, icon, color: chart(i), sortOrder: i + 1 })),
  ...income.map(([name, icon], i) => ({ name, type: 'income' as const, icon, color: chart(i), sortOrder: i + 1 })),
];

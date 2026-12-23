// What onboarding asks and what each answer changes. Pure, no imports: the client uses this file too.

export const SITUATIONS = ['student', 'part_time', 'full_time', 'freelance', 'between'] as const;
export const LIVING = ['family', 'dorm', 'shared', 'own'] as const;
export const STRUGGLES = ['tracking', 'food', 'impulse', 'subscriptions', 'payday', 'pointless'] as const;
export const LOGGING = ['import', 'snap', 'manual', 'mix'] as const;
export const TONES = ['gentle', 'balanced', 'brutal'] as const;
export type Situation = (typeof SITUATIONS)[number];
export type Living = (typeof LIVING)[number];
export type Struggle = (typeof STRUGGLES)[number];
export type Logging = (typeof LOGGING)[number];
export type Tone = (typeof TONES)[number];

export const HOME_CARDS = ['ask', 'log', 'guard', 'safe', 'subscriptions', 'budgets', 'insights', 'spending', 'recent', 'goals', 'upcoming', 'roast'] as const;
export type HomeCardId = (typeof HOME_CARDS)[number];

export interface Preferences {
  situation: Situation[];
  living: Living | null;
  struggles: Struggle[];
  logging: Logging | null;
  tone: Tone;
  futureAge: number | null;
  theme: 'dark' | 'light' | null;
  /** Income sources picked in "Money in". */
  sources: IncomeKey[];
  /** Home cards from top to bottom, worked out from the answers. */
  homeLayout: HomeCardId[];
  /** When the setup was finished; null if it never was. */
  completedAt: string | null;
  /** Set when an existing account said "not now" to the new setup. */
  offerDismissedAt: string | null;
}

// ─── Money in and fixed costs ────────────────────────────────────────────────
interface Preset {
  name: string;
  category: string;
}
export const INCOME_PRESETS = {
  family: { name: 'Family support', category: 'Family Support' },
  part_time: { name: 'Part-time job', category: 'Part-time Job' },
  full_time: { name: 'Full-time job', category: 'Full-time Job' },
  scholarship: { name: 'Scholarship', category: 'Scholarship' },
  freelance: { name: 'Freelance work', category: 'Side Hustle' },
  other: { name: 'Other money in', category: 'Other Income' },
} satisfies Record<string, Preset>;
export type IncomeKey = keyof typeof INCOME_PRESETS;

export const COST_PRESETS = {
  rent: { name: 'Rent', category: 'Rent & Bills' },
  utilities: { name: 'Utilities', category: 'Rent & Bills' },
  phone: { name: 'Phone plan', category: 'Rent & Bills' },
  transport: { name: 'Transport pass', category: 'Transport' },
  music: { name: 'Music streaming', category: 'Subscriptions', subscription: true },
  video: { name: 'Video streaming', category: 'Subscriptions', subscription: true },
  gym: { name: 'Gym', category: 'Health & Fitness', subscription: true },
  cloud: { name: 'Cloud storage', category: 'Subscriptions', subscription: true },
  other: { name: 'Other bill', category: 'Rent & Bills' },
} satisfies Record<string, Preset & { subscription?: boolean }>;
export type CostKey = keyof typeof COST_PRESETS;

/** Income sources to show, the likely ones first. */
export function incomeKeysFor(situation: readonly Situation[], living: Living | null): { suggested: IncomeKey[]; rest: IncomeKey[] } {
  const suggested = new Set<IncomeKey>();
  if (situation.includes('part_time')) suggested.add('part_time');
  if (situation.includes('full_time')) suggested.add('full_time');
  if (situation.includes('freelance')) suggested.add('freelance');
  if (situation.includes('student')) suggested.add('family').add('scholarship');
  if (situation.includes('between') || living === 'family') suggested.add('family');
  const all = Object.keys(INCOME_PRESETS) as IncomeKey[];
  return { suggested: [...suggested], rest: all.filter((k) => !suggested.has(k)) };
}

/** Fixed costs to show: rent and utilities lead unless someone lives with family. */
export function costKeysFor(living: Living | null): { suggested: CostKey[]; rest: CostKey[] } {
  const all = Object.keys(COST_PRESETS) as CostKey[];
  const suggested: CostKey[] = living === 'family' ? ['phone', 'transport'] : living === 'dorm' ? ['rent', 'phone'] : living ? ['rent', 'utilities', 'phone'] : [];
  return { suggested, rest: all.filter((k) => !suggested.includes(k)) };
}

/** Income categories that only make sense for some people; everything else is always offered. */
const JOB_CATEGORIES: Record<string, { situation: Situation; source: IncomeKey }> = {
  'Part-time Job': { situation: 'part_time', source: 'part_time' },
  'Full-time Job': { situation: 'full_time', source: 'full_time' },
  Scholarship: { situation: 'student', source: 'scholarship' },
  'Side Hustle': { situation: 'freelance', source: 'freelance' },
};

/** Is this category useful to this person? Without answers, every category is. */
export function categoryEnabled(name: string, p: Pick<Preferences, 'situation' | 'sources' | 'living'> | null): boolean {
  if (!p) return true;
  const job = JOB_CATEGORIES[name];
  if (job) return p.situation.length === 0 || p.situation.includes(job.situation) || p.sources.includes(job.source);
  return true;
}

/** Rent & Bills leads for people who pay rent and goes last for people living with family. */
export function sortCategories<T extends { name: string }>(list: T[], p: Pick<Preferences, 'living'> | null): T[] {
  if (!p?.living) return list;
  const weight = (c: T) => (c.name !== 'Rent & Bills' ? 0 : p.living === 'family' ? 1 : -1);
  return [...list].sort((a, b) => weight(a) - weight(b));
}

/** Quick picks for a new repeating payment, the ones that fit first. */
export function ruleTemplates(type: 'income' | 'expense', p: Pick<Preferences, 'situation' | 'living'> | null, subscriptionsOnly = false) {
  const { suggested, rest } = type === 'income' ? incomeKeysFor(p?.situation ?? [], p?.living ?? null) : costKeysFor(p?.living ?? null);
  const presets: Record<string, Preset & { subscription?: boolean }> = type === 'income' ? INCOME_PRESETS : COST_PRESETS;
  return [...suggested, ...rest]
    .filter((k) => k !== 'other')
    .map((k) => ({ ...presets[k], subscription: !!presets[k].subscription }))
    .filter((t) => type === 'income' || !subscriptionsOnly || t.subscription)
    .slice(0, 5);
}

// ─── Struggles ───────────────────────────────────────────────────────────────
/** The Home card each struggle pins to the top. */
const PINNED: Record<Struggle, HomeCardId> = {
  tracking: 'log',
  food: 'budgets',
  impulse: 'guard',
  subscriptions: 'subscriptions',
  payday: 'safe',
  pointless: 'ask',
};

/** Which insights matter most for each struggle (start of the insight id). */
export const INSIGHT_PRIORITY: Record<Struggle, string[]> = {
  tracking: ['streak', 'win'],
  food: ['budget-over', 'budget-near', 'pace', 'win'],
  impulse: ['ready', 'guard', 'pace', 'streak'],
  subscriptions: ['price', 'subs'],
  payday: ['payday', 'budget-over', 'budget-near'],
  pointless: ['goal-track', 'goal-behind', 'payday', 'year', 'year-rate'],
};

/** Budgets worth suggesting, as a share of monthly income (the same shares the Budgets page uses). */
const BUDGET_SHARES: Partial<Record<Struggle, [string, number][]>> = {
  food: [['Eating Out', 0.08], ['Food Delivery', 0.05]],
  impulse: [['Shopping', 0.07], ['Clothes & Sneakers', 0.06]],
  subscriptions: [['Subscriptions', 0.04]],
  payday: [['Eating Out', 0.08], ['Entertainment', 0.06]],
};

const tidy = (n: number) => {
  const step = n >= 1000 ? 50 : n >= 100 ? 10 : 5;
  return Math.max(step, Math.round(n / step) * step);
};

/** Budgets for the problem categories. Empty when income isn't known: a made-up number helps nobody. */
export function suggestBudgets(struggles: readonly Struggle[], monthlyIncome: number): { category: string; amount: number }[] {
  if (!(monthlyIncome > 0)) return [];
  const out = new Map<string, number>();
  for (const s of struggles) for (const [category, share] of BUDGET_SHARES[s] ?? []) if (!out.has(category)) out.set(category, tidy(monthlyIncome * share));
  return [...out].map(([category, amount]) => ({ category, amount }));
}

/** Home for people who skipped everything. */
export const DEFAULT_LAYOUT: HomeCardId[] = ['ask', 'insights', 'spending', 'recent', 'goals', 'upcoming', 'roast'];

export function homeLayoutFor(p: Pick<Preferences, 'struggles' | 'logging'>): HomeCardId[] {
  const pinned = p.struggles.map((s) => PINNED[s]);
  // Quick ways to log money are worth a card once we know which way someone likes.
  const lead: HomeCardId[] = [...pinned, 'ask', ...(p.logging ? (['log'] as const) : [])];
  // When saving feels pointless, the goals come before the spending.
  const rest: HomeCardId[] = p.struggles.includes('pointless') ? ['goals', ...DEFAULT_LAYOUT] : DEFAULT_LAYOUT;
  return [...new Set([...lead, ...rest])];
}

export const EMPTY_PREFERENCES: Preferences = {
  situation: [], living: null, struggles: [], logging: null, tone: 'balanced', futureAge: null, theme: null, sources: [], homeLayout: DEFAULT_LAYOUT, completedAt: null, offerDismissedAt: null,
};

/** The order of the ways to add money. */
export function loggingOrder(logging: Logging | null | undefined): ('manual' | 'snap' | 'import')[] {
  if (logging === 'import') return ['import', 'snap', 'manual'];
  if (logging === 'snap') return ['snap', 'manual', 'import'];
  return ['manual', 'snap', 'import'];
}

/** Money per month for one item of the setup. */
export const perMonth = (i: { amount: number; frequency: 'weekly' | 'biweekly' | 'monthly' }) => (i.frequency === 'monthly' ? i.amount : (i.amount * 52) / 12 / (i.frequency === 'biweekly' ? 2 : 1));

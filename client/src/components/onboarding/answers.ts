import { ADULTS_ONLY, futureAge, isAdultYear, latestAdultBirthYear } from '@/lib/age';
import { MAX_AMOUNT, parseAmount } from '@/lib/amount';
import { COST_PRESETS, INCOME_PRESETS, perMonth, suggestBudgets, type CostKey, type IncomeKey, type Living, type Logging, type Situation, type Struggle, type Tone } from '@/lib/personalize';
import type { User } from '@/types';

export type Frequency = 'weekly' | 'biweekly' | 'monthly';

/** One repeating amount being filled in. */
export interface ItemDraft {
  /** The payment it already is, when the setup is run again. */
  id?: string;
  name: string;
  amount: string;
  frequency: Frequency;
  /** 1–31 for monthly, 0 (Sunday) to 6 for weekly. */
  day: number;
}
export type Items<K extends string> = Partial<Record<K, ItemDraft>>;

interface GoalDraft {
  key: string;
  name: string;
  target: string;
  deadline: string;
}

export interface Answers {
  displayName: string;
  birthYear: string;
  situation: Situation[];
  living: Living | null;
  income: Items<IncomeKey>;
  costs: Items<CostKey>;
  goals: GoalDraft[];
  struggles: Struggle[];
  /** The suggested budgets were accepted. */
  budgets: boolean;
  logging: Logging | null;
  tone: Tone;
  futureAge: number;
  currency: string;
}

export const STEPS = ['name', 'handle', 'situation', 'living', 'income', 'costs', 'goals', 'struggles', 'logging', 'tone', 'look'] as const;
export type StepId = (typeof STEPS)[number];
export type Errors = Record<string, string>;

/** GET /api/onboarding */
export interface Existing {
  rules: { id: string; name: string; type: string; amount: number; frequency: string; interval: number; day: number }[];
  goals: { id: string; name: string; targetAmount: number }[];
  budgets: { category: string; amount: number }[];
}
/** What POST /api/onboarding adds to the user. */
export interface SetupResult {
  setup: Pick<Existing, 'rules' | 'budgets'> & { goals: Existing['goals'] };
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** A first guess at the currency, from the phone's region. */
export function guessCurrency(): string {
  const region = /-([A-Z]{2})\b/.exec(navigator.language)?.[1] ?? '';
  return ({ RO: 'RON', GB: 'GBP', US: 'USD', PL: 'PLN', CH: 'CHF', CA: 'CAD', AU: 'AUD', IN: 'INR' } as Record<string, string>)[region] ?? 'EUR';
}

/** Payments that are already there go back into the answer they came from. */
export function itemsFrom<K extends string>(existing: Existing, type: 'income' | 'expense', presets: Record<K, { name: string }>): Items<K> {
  const items: Items<K> = {};
  for (const key of Object.keys(presets) as K[]) {
    const rule = existing.rules.find((r) => r.type === type && r.name.toLowerCase() === presets[key].name.toLowerCase());
    const frequency = rule?.frequency === 'monthly' && rule.interval === 1 ? 'monthly' : rule?.frequency === 'weekly' && rule.interval <= 2 ? (rule.interval === 2 ? 'biweekly' : 'weekly') : null;
    if (rule && frequency && (type === 'income' || frequency === 'monthly')) items[key] = { id: rule.id, name: rule.name, amount: String(rule.amount), frequency, day: rule.day };
  }
  return items;
}

const valid = (raw: string) => {
  const n = parseAmount(raw);
  return n > 0 && n <= MAX_AMOUNT;
};
const entries = <K extends string>(items: Items<K>) => Object.entries(items) as [K, ItemDraft][];

export function monthlyIncome(a: Answers): number {
  return entries(a.income).reduce((sum, [, i]) => sum + (valid(i.amount) ? perMonth({ amount: parseAmount(i.amount), frequency: i.frequency }) : 0), 0);
}

function checkItems<K extends string>(prefix: string, items: Items<K>): Errors {
  const e: Errors = {};
  for (const [key, i] of entries(items)) {
    if (!i.amount.trim()) e[`${prefix}-${key}`] = 'Add an amount, or untap this one.';
    else if (!valid(i.amount)) e[`${prefix}-${key}`] = 'That amount looks off. Numbers only, please.';
  }
  return e;
}

/** Checks one step; mirrors the server's rules with friendlier wording. */
export function validateStep(step: StepId, a: Answers): Errors {
  const e: Errors = {};
  if (step === 'name') {
    if (!a.birthYear.trim()) e.birthYear = 'Add your birth year to carry on.';
    else if (Number(a.birthYear) > latestAdultBirthYear()) e.birthYear = `${ADULTS_ONLY} Double-check that year?`;
    else if (!isAdultYear(a.birthYear)) e.birthYear = 'That year looks off. Try four digits, like 2004.';
  }
  if (step === 'income') return checkItems('income', a.income);
  if (step === 'costs') return checkItems('costs', a.costs);
  if (step === 'goals')
    a.goals.forEach((g, i) => {
      if (!g.name.trim()) e[`goal-${i}-name`] = 'Give your goal a name.';
      if (!valid(g.target)) e[`goal-${i}-target`] = g.target.trim() ? 'That amount looks off.' : 'How much do you need?';
      if (g.deadline && g.deadline < todayIso()) e[`goal-${i}-deadline`] = 'Pick a date in the future.';
    });
  return e;
}

/** Only the steps confirmed with Continue go into the request; a skipped step leaves things as they are. */
export function buildPayload(a: Answers, done: Set<StepId>, before: Existing | null, theme: 'dark' | 'light', user: User | null) {
  const items = <K extends string>(list: Items<K>, presets: Record<K, { name: string }>) =>
    entries(list).map(([key, i]) => ({ key, id: i.id, name: i.name.trim() || presets[key].name, amount: parseAmount(i.amount), frequency: i.frequency, day: i.day }));
  const kept = new Set([...entries(a.income), ...entries(a.costs)].map(([, i]) => i.id));
  const removed = before
    ? [...(done.has('income') ? entries(itemsFrom(before, 'income', INCOME_PRESETS)) : []), ...(done.has('costs') ? entries(itemsFrom(before, 'expense', COST_PRESETS)) : [])]
        .map(([, i]) => i.id!)
        .filter((id) => !kept.has(id))
    : [];

  return {
    ...(done.has('name') && { displayName: a.displayName.trim() || null }),
    ...(isAdultYear(a.birthYear) && { birthYear: Number(a.birthYear) }),
    // Amounts were typed in this currency, so it goes along even when the last step is skipped.
    currency: a.currency,
    preferences: {
      ...(done.has('situation') && { situation: a.situation }),
      ...(done.has('living') && { living: a.living }),
      ...(done.has('struggles') && { struggles: a.struggles }),
      ...(done.has('logging') && { logging: a.logging }),
      ...(done.has('tone') && { tone: a.tone, futureAge: a.futureAge }),
      ...(done.has('look') && { theme }),
    },
    ...(done.has('income') && { income: items(a.income, INCOME_PRESETS) }),
    ...(done.has('costs') && { costs: items(a.costs, COST_PRESETS) }),
    removedRuleIds: removed,
    ...(done.has('goals') && { goals: a.goals.map((g) => ({ name: g.name.trim(), targetAmount: parseAmount(g.target), deadline: g.deadline || null })) }),
    ...(done.has('struggles') && a.budgets && { budgets: suggestBudgets(a.struggles, monthlyIncome(a) || user?.monthlyIncome || 0) }),
  };
}

/** What every setup screen gets: the answers so far, what's wrong with them, and a way to change them. */
export interface StepProps {
  answers: Answers;
  errors: Errors;
  set: (patch: Partial<Answers>) => void;
}

export const toggle = <T,>(list: T[], value: T): T[] => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

export function initialAnswers(user: User | null): Answers {
  const p = user?.preferences;
  return {
    displayName: user?.displayName ?? '',
    birthYear: user?.birthYear ? String(user.birthYear) : '',
    situation: p?.situation ?? [],
    living: p?.living ?? null,
    income: {},
    costs: {},
    goals: [],
    struggles: p?.struggles ?? [],
    budgets: false,
    logging: p?.logging ?? null,
    tone: p?.tone ?? 'balanced',
    futureAge: futureAge(user),
    currency: user?.onboardingCompleted ? user.currency : guessCurrency(),
  };
}

/** A handle idea from the name: "Sam Rivera" → "sam.rivera". */
export const handleFrom = (name: string) => {
  const base = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').slice(0, 20).replace(/^\.+|\.+$/g, '');
  return base.length >= 3 ? base : '';
};

/** Which step owns a field the API turned down. */
export function stepForField(field: string | undefined): StepId | null {
  if (!field) return null;
  if (field === 'displayName' || field === 'birthYear') return 'name';
  if (field.startsWith('income')) return 'income';
  if (field.startsWith('costs')) return 'costs';
  if (field.startsWith('goals')) return 'goals';
  if (field === 'currency') return 'look';
  return null;
}

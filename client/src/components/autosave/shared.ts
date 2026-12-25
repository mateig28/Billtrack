import { Coins, Flame, PiggyBank, Percent, Waves, type LucideIcon } from 'lucide-react';
import { formatMoney } from '@/lib/format';

export type RuleType = 'payday_percent' | 'payday_fixed' | 'roundup' | 'guilty_tax' | 'sweep';

export interface RuleConfig {
  percent?: number;
  amount?: number;
  minIncome?: number;
  to?: 1 | 2 | 5;
  every?: 'day' | 'week';
  categoryIds?: string[];
  mode?: 'fixed' | 'percent';
  value?: number;
  keep?: number;
}

export interface Preview {
  basis: 'lastMonth' | 'now';
  amount: number;
  count: number;
}

export interface Rule {
  id: string;
  type: RuleType;
  goalId: string | null;
  goalName: string | null;
  config: RuleConfig;
  capMonthly: number | null;
  active: boolean;
  usedThisMonth: number;
  preview: Preview;
}

export interface Run {
  id: string;
  ruleId: string;
  amount: number;
  status: 'applied' | 'skipped' | 'undone' | 'removed';
  note: string | null;
  createdAt: string;
}

export interface Overview {
  applied: number;
  monthTotal: number;
  defaults: { minIncome: number };
  goals: { id: string; name: string }[];
  rules: Rule[];
  runs: Run[];
}

export const RULE_META: Record<RuleType, { title: string; pitch: string; icon: LucideIcon }> = {
  payday_percent: { title: 'Payday %', pitch: 'A slice of every income, before it wanders off.', icon: Percent },
  payday_fixed: { title: 'Fixed on payday', pitch: 'Same amount every time you get paid.', icon: PiggyBank },
  roundup: { title: 'Round-ups', pitch: 'Round spending up and keep the change.', icon: Coins },
  guilty_tax: { title: 'Guilty-pleasure tax', pitch: 'Treat yourself, then tax yourself.', icon: Flame },
  sweep: { title: 'Month-end sweep', pitch: 'Leftovers go to your goal, not to a random Tuesday.', icon: Waves },
};

export function describeRule(type: RuleType, c: RuleConfig, categoryNames: (ids: string[]) => string): string {
  switch (type) {
    case 'payday_percent':
      return `${c.percent}% of each income`;
    case 'payday_fixed':
      return `${formatMoney(c.amount ?? 0)} each payday`;
    case 'roundup':
      return `Up to the next ${formatMoney(c.to ?? 1, undefined, { decimals: 0 })}, set aside ${c.every === 'week' ? 'weekly' : 'daily'}`;
    case 'guilty_tax':
      return `${c.mode === 'percent' ? `${c.value}%` : formatMoney(c.value ?? 0)} on ${categoryNames(c.categoryIds ?? [])}`;
    case 'sweep':
      return c.keep ? `What’s left above ${formatMoney(c.keep)} on the last day` : 'What’s spare on the last day';
  }
}

export function previewText(type: RuleType, p: Preview): string {
  if (type === 'sweep') return p.amount > 0 ? `If it ran today: ${formatMoney(p.amount)}` : 'Nothing spare to sweep right now';
  return p.amount > 0 ? `Last month this would have saved ${formatMoney(p.amount)}` : 'Last month had nothing for this rule to catch';
}

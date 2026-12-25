import type { Preferences } from '@/lib/personalize';

export interface User {
  id: string;
  username: string;
  /** "admin" | "user" */
  role: string;
  displayName: string | null;
  currency: string;
  birthYear: number | null;
  /** When they confirmed being 18+; null until they do */
  ageConfirmedAt: string | null;
  monthlyIncome: number | null;
  payday: number | null;
  hourlyRate: number | null;
  /** Impulse Guard cooldown: 24 | 48 | 72 | 168 */
  cooldownHours: number;
  onboardingCompleted: boolean;
  /** Answers from the setup; null until someone answers (or waves off) the questions. */
  preferences: Preferences | null;
  isDemo: boolean;
  demoExpiresAt: string | null;
  createdAt: string;
}

export type ProfilePatch = Partial<
  Pick<User, 'displayName' | 'currency' | 'birthYear' | 'monthlyIncome' | 'payday' | 'hourlyRate' | 'cooldownHours' | 'onboardingCompleted'>
>;

export interface Subcategory {
  id: string;
  name: string;
  categoryId: string;
  sortOrder: number;
  userId: string | null;
}

export interface Category {
  id: string;
  name: string;
  type: 'income' | 'expense';
  icon: string | null;
  color: string | null;
  sortOrder: number;
  isDefault: boolean;
  subcategories: Subcategory[];
}

export interface Transaction {
  id: string;
  /** Transfers are money moving between friends: they change the balance, not spending or income. */
  type: 'income' | 'expense' | 'savings' | 'transfer_in' | 'transfer_out';
  /** Set on rows written by splits and debts; they're changed from Friends. */
  sharedRef?: string | null;
  amount: number;
  currency: string;
  note: string | null;
  date: string;
  categoryId: string;
  category: {
    id: string;
    name: string;
    icon: string | null;
    color: string | null;
  };
  subcategoryId: string | null;
  subcategory: { id: string; name: string } | null;
  userId: string;
  paymentMethod: 'cash' | 'card' | null;
  isPending: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedTransactions {
  data: Transaction[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface SavingsDeposit {
  id: string;
  amount: number;
  date: string;
  paymentMethod: 'cash' | 'card';
  note: string | null;
  userId: string;
  createdAt: string;
}

export interface PaginatedDeposits {
  data: SavingsDeposit[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface SummaryCategory {
  categoryId: string;
  categoryName: string;
  categoryIcon: string | null;
  categoryColor: string | null;
  total: number;
}

export interface MonthlySummary {
  totalIncome: number;
  totalExpenses: number;
  totalSavings: number;
  balance: number;
  byCategory: SummaryCategory[];
}

export interface BalanceSummary {
  totalIncome: number;
  totalExpenses: number;
  totalDeposits: number;
  totalSavings: number;
  completedGoalsAmount: number;
  available: number;
  cashBalance: number;
  cardBalance: number;
  pendingExpenses: number;
  pendingIncomes: number;
}

export interface TrendPoint {
  month: number;
  year: number;
  totalIncome: number;
  totalExpenses: number;
  totalSavings: number;
  balance: number;
}

export interface DailyPoint {
  day: number;
  month: number;
  year: number;
  income: number;
  expenses: number;
  savings: number;
}

export interface SavingGoal {
  id: string;
  name: string;
  targetAmount: number;
  priority: number;
  isCompleted: boolean;
  completedAt: string | null;
  userId: string;
  createdAt: string;
  currentAmount: number;
  progressPercent: number;
}

export interface BudgetEntry {
  id: string;
  amount: number;
  month: number;
  year: number;
  categoryId: string;
  category: {
    id: string;
    name: string;
    icon: string | null;
    color: string | null;
  };
  spent: number;
  remaining: number;
}

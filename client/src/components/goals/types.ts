import type { SavingGoal, SavingsDeposit } from '@/types';

/** The API also returns the optional deadline on goals. */
export type Goal = SavingGoal & { deadline?: string | null };
/** Deposits carry the goal they were earmarked for, if any. */
export type Deposit = SavingsDeposit & { goalId?: string | null };

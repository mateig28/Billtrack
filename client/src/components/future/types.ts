/** GET /api/future/overview */
export interface FutureOverview {
  currency: string;
  /** null when the user never told us their birth year */
  age: number | null;
  /** Money they have today, spendable and set aside together */
  startBalance: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  /** Income minus expenses in a typical month; can be negative */
  monthlyNet: number;
  monthsUsed: number;
  /** true when there is no full month of history yet */
  estimate: boolean;
  /** Discretionary categories with their typical monthly spend, biggest first */
  categories: { name: string; icon: string | null; color: string | null; monthly: number }[];
  goals: { id: string; name: string; targetAmount: number; saved: number; deadline: string | null }[];
  presets: { id: string; label: string; monthly: number; detail: string }[];
  averageDelivery: number | null;
}

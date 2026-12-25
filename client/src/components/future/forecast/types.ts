export interface DayPoint {
  /** YYYY-MM-DD */
  date: string;
  balance: number;
  low: number;
  high: number;
}

export interface ForecastEvent {
  date: string;
  name: string;
  /** Signed: money in is positive. */
  amount: number;
  kind: 'income' | 'bill' | 'planned';
}

/** GET /api/forecast */
export interface Forecast {
  today: string;
  balance: number;
  days: DayPoint[];
  events: ForecastEvent[];
  lowest: { date: string; balance: number };
  nextIncomeDate: string;
  daysToIncome: number;
  safeToSpend: number;
  perDay: number;
  buffer: number;
  dailySpend: number;
  dailyIncome: number;
  monthlyNet: number;
  expectedIn?: { date: string; name: string; amount: number }[];
  enoughData: boolean;
}

/** POST /api/forecast/afford */
export interface Affordability {
  verdict: 'comfortable' | 'tight' | 'not_yet';
  title: string;
  message: string;
  lowest: { date: string; balance: number };
  comfortableFrom: string | null;
  goalImpacts: { name: string; days: number }[];
  days: DayPoint[];
}

export interface AffordForm {
  name: string;
  amount: string;
  /** YYYY-MM-DD; empty means today */
  date: string;
  categoryId: string;
}

export const EMPTY_AFFORD: AffordForm = { name: '', amount: '', date: '', categoryId: '' };

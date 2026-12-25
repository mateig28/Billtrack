import { useCallback, useEffect, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { useDataChanged } from '@/lib/events';
import type { DailyPoint, SummaryCategory, TrendPoint } from '@/types';

export interface TopItem {
  key: string;
  name: string;
  detail: string;
  icon: string | null;
  color: string | null;
  total: number;
  count: number;
}

export interface MonthTotals {
  totalIncome: number;
  totalExpenses: number;
  totalSavings: number;
}

export type ComparedCategory = SummaryCategory & { prev: number; lastYear: number | null };

/** GET /api/finance/report */
export interface MonthReport extends MonthTotals {
  prev: MonthTotals;
  /** The same days a year earlier; null without that much history. */
  lastYear: MonthTotals | null;
  /** Comparisons stop at this day while the month is still running. */
  comparedToDay: number | null;
  byCategory: ComparedCategory[];
  daily: DailyPoint[];
  topMerchants: TopItem[];
  topSubcategories: TopItem[];
}

export type Range = '3' | '6' | '12' | 'all';
export interface RangeTotals {
  income: number;
  expenses: number;
  savings: number;
}

/** GET /api/finance/overview */
export interface Overview {
  months: number;
  points: TrendPoint[];
  totals: RangeTotals;
  previous: RangeTotals | null;
  lastYear: RangeTotals | null;
}

/** Loads one URL. What is on screen stays there while the next one loads. */
function useReport<T>(url: string, fallback: string) {
  const [state, setState] = useState<{ url: string; data: T | null; error: string | null }>({ url: '', data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api
      .get<T>(url)
      .then((res) => !cancelled && setState({ url, data: res.data, error: null }))
      // A failed refresh keeps what is on screen.
      .catch((err) => !cancelled && setState((was) => (was.url === url && was.data ? was : { url, data: null, error: apiErrorMessage(err, fallback) })));
    return () => {
      cancelled = true;
    };
  }, [url, fallback, attempt]);

  const retry = useCallback(() => {
    setState({ url: '', data: null, error: null });
    setAttempt((a) => a + 1);
  }, []);
  useDataChanged(() => setAttempt((a) => a + 1));
  return { data: state.data, error: state.error, loading: state.url !== url, retry };
}

export const useMonthReport = (month: number, year: number) => useReport<MonthReport>(`/finance/report?month=${month}&year=${year}`, "We couldn't load this month. Try again in a moment.");
export const useOverview = (range: Range) => useReport<Overview>(`/finance/overview?range=${range}`, "We couldn't load your trend.");

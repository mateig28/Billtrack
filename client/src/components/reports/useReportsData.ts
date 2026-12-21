import { useCallback, useEffect, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import type { DailyPoint, MonthlySummary, TrendPoint } from '@/types';

/** A transaction row as the list endpoint returns it (only the fields Reports needs). */
interface ReportTxn {
  type: 'income' | 'expense' | 'savings';
  amount: number;
  merchant?: string | null;
  note: string | null;
  isPending?: boolean;
  subcategoryId: string | null;
  subcategory: { id: string; name: string } | null;
  category: { id: string; name: string; icon: string | null; color: string | null };
}

export interface TopItem {
  key: string;
  name: string;
  detail: string;
  icon: string | null;
  color: string | null;
  total: number;
  count: number;
}

export interface MonthData {
  summary: MonthlySummary;
  prev: MonthlySummary;
  daily: DailyPoint[];
  topMerchants: TopItem[];
  topSubcategories: TopItem[];
}

function prevMonth(month: number, year: number) {
  return month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };
}

function topBy(txns: ReportTxn[], keyOf: (t: ReportTxn) => { key: string; name: string } | null): TopItem[] {
  const map = new Map<string, TopItem>();
  for (const t of txns) {
    const k = keyOf(t);
    if (!k) continue;
    const item = map.get(k.key) ?? {
      key: k.key,
      name: k.name,
      detail: t.category.name,
      icon: t.category.icon,
      color: t.category.color,
      total: 0,
      count: 0,
    };
    item.total += t.amount;
    item.count += 1;
    map.set(k.key, item);
  }
  return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 5);
}

export function useMonthData(month: number, year: number) {
  const [data, setData] = useState<MonthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const p = prevMonth(month, year);
    Promise.all([
      api.get<MonthlySummary>(`/finance/summary?month=${month}&year=${year}`),
      api.get<MonthlySummary>(`/finance/summary?month=${p.month}&year=${p.year}`),
      api.get<DailyPoint[]>(`/finance/daily?month=${month}&year=${year}`),
      api.get<{ data: ReportTxn[] }>(`/finance/transactions?month=${month}&year=${year}&type=expense&limit=500`),
    ])
      .then(([summary, prev, daily, txns]) => {
        if (cancelled) return;
        const expenses = txns.data.data.filter((t) => t.type === 'expense' && !t.isPending);
        setData({
          summary: summary.data,
          prev: prev.data,
          daily: daily.data,
          topMerchants: topBy(expenses, (t) => {
            const name = (t.merchant || '').trim();
            return name ? { key: name.toLowerCase(), name } : null;
          }),
          topSubcategories: topBy(expenses, (t) =>
            t.subcategoryId && t.subcategory ? { key: t.subcategoryId, name: t.subcategory.name } : null,
          ),
        });
      })
      .catch((err) => {
        if (!cancelled) setError(apiErrorMessage(err, "We couldn't load this month. Try again in a moment."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [month, year, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { data, loading, error, retry };
}

export function useTrends(months: number) {
  const [data, setData] = useState<TrendPoint[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .get<TrendPoint[]>(`/finance/trends?months=${months}`)
      .then((res) => {
        if (!cancelled) setData(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(apiErrorMessage(err, "We couldn't load your trend."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [months, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { data, loading, error, retry };
}

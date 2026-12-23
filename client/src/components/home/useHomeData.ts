import { useCallback, useEffect, useRef, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import type { BalanceSummary, MonthlySummary, PaginatedTransactions, SavingGoal, Transaction } from '@/types';

/** One independently loaded section of Home: each card shows its own skeleton / error. */
export type Section<T> = { status: 'loading' } | { status: 'ok'; data: T } | { status: 'error'; message: string };

export interface HomeData {
  balance: Section<BalanceSummary>;
  summary: Section<MonthlySummary>;
  goals: Section<SavingGoal[]>;
  recent: Section<{ items: Transaction[]; total: number }>;
  planned: Section<Transaction[]>;
}

const LOADING: HomeData = {
  balance: { status: 'loading' },
  summary: { status: 'loading' },
  goals: { status: 'loading' },
  recent: { status: 'loading' },
  planned: { status: 'loading' },
};

function settle<T, R = T>(result: PromiseSettledResult<{ data: T }>, map?: (data: T) => R): Section<R> {
  if (result.status === 'fulfilled') {
    return { status: 'ok', data: map ? map(result.value.data) : (result.value.data as unknown as R) };
  }
  return { status: 'error', message: apiErrorMessage(result.reason) };
}

/** Everything Home needs, fetched in parallel. Partial failures only affect their own card. */
export function useHomeData(month: number, year: number) {
  const [data, setData] = useState<HomeData>(LOADING);
  /** Only the newest request may fill the page. */
  const latest = useRef(0);

  const load = useCallback(async (quiet = false) => {
    const request = ++latest.current;
    if (!quiet) setData(LOADING);
    const [balance, summary, goals, recent, planned] = await Promise.allSettled([
      api.get<BalanceSummary>('/finance/balance'),
      api.get<MonthlySummary>(`/finance/summary?month=${month}&year=${year}`),
      api.get<SavingGoal[]>('/finance/goals'),
      api.get<PaginatedTransactions>('/finance/transactions?limit=5&page=1'),
      api.get<PaginatedTransactions>('/finance/transactions?pending=true&limit=3&page=1'),
    ]);
    if (request !== latest.current) return;
    setData({
      balance: settle(balance),
      summary: settle(summary),
      goals: settle(goals),
      recent: settle(recent, (d: PaginatedTransactions) => ({ items: d.data ?? [], total: d.pagination?.total ?? 0 })),
      planned: settle(planned, (d: PaginatedTransactions) => d.data ?? []),
    });
  }, [month, year]);

  useEffect(() => {
    void load();
  }, [load]);

  const reload = useCallback(() => load(), [load]);
  /** Re-fetch without flashing skeletons, after a small change made from Home itself. */
  const refresh = useCallback(() => load(true), [load]);

  return { data, reload, refresh };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CalendarRange } from '@/components/calendar/shared';
import type { ChallengeView } from '@/components/challenges/types';
import api, { apiErrorMessage } from '@/lib/api';
import { dataChanged, useDataChanged } from '@/lib/events';
import type { BalanceSummary, MonthlySummary, PaginatedTransactions, SavingGoal, Transaction } from '@/types';

/** One independently loaded section of Home: each card shows its own skeleton / error. */
export type Section<T> = { status: 'loading' } | { status: 'ok'; data: T } | { status: 'error'; message: string };

export interface FriendsSummary {
  owedToYou: number;
  youOwe: number;
  due: { id: string; name: string; reason: string; direction: 'i_owe' | 'owes_me'; amount: number; currency: string; date: string; overdue: boolean }[];
}

export interface ChallengeSummary {
  challenge: ChallengeView | null;
  more: number;
}

export interface AutoSaveSummary {
  /** How many set-asides this very check made. */
  applied: number;
  rules: number;
  active: number;
  monthTotal: number;
}

export interface HomeData {
  balance: Section<BalanceSummary>;
  summary: Section<MonthlySummary>;
  goals: Section<SavingGoal[]>;
  recent: Section<{ items: Transaction[]; total: number }>;
  week: Section<CalendarRange>;
  friends: Section<FriendsSummary>;
  challenge: Section<ChallengeSummary>;
  autosave: Section<AutoSaveSummary>;
}

const loading = { status: 'loading' } as const;
const LOADING: HomeData = { balance: loading, summary: loading, goals: loading, recent: loading, week: loading, friends: loading, challenge: loading, autosave: loading };

/** Everything Home needs, fetched side by side. Each card fills in as its answer lands, and fails on its own. */
export function useHomeData(month: number, year: number) {
  const [data, setData] = useState<HomeData>(LOADING);
  /** Only the newest round may fill the page. */
  const latest = useRef(0);

  const load = useCallback(
    (quiet = false) => {
      const round = ++latest.current;
      if (!quiet) setData(LOADING);

      const fill = async <K extends keyof HomeData, T>(key: K, url: string, map: (raw: T) => Extract<HomeData[K], { status: 'ok' }>['data']) => {
        try {
          const res = await api.get<T>(url);
          if (round === latest.current) setData((was) => ({ ...was, [key]: { status: 'ok', data: map(res.data) } }));
          return res.data;
        } catch (err) {
          // A failed refresh keeps the numbers that are already on screen.
          if (round === latest.current) setData((was) => (was[key].status === 'ok' ? was : { ...was, [key]: { status: 'error', message: apiErrorMessage(err) } }));
        }
      };

      void fill('balance', '/finance/balance', (d: BalanceSummary) => d);
      void fill('summary', `/finance/summary?month=${month}&year=${year}`, (d: MonthlySummary) => d);
      void fill('goals', '/finance/goals', (d: SavingGoal[]) => d);
      void fill('recent', '/finance/transactions?limit=5&page=1', (d: PaginatedTransactions) => ({ items: d.data ?? [], total: d.pagination?.total ?? 0 }));
      void fill('week', '/calendar/upcoming', (d: CalendarRange) => d);
      void fill('friends', '/social/home', (d: FriendsSummary) => d);
      void fill('challenge', '/challenges/summary', (d: ChallengeSummary) => d);
      void fill('autosave', '/autosave/summary', (d: AutoSaveSummary) => d).then((d) => {
        // The check sets aside whatever is due, so the numbers above need another look.
        if (d?.applied) dataChanged();
      });
    },
    [month, year],
  );

  useEffect(() => {
    load();
  }, [load]);
  useDataChanged(() => load(true));

  return { data, reload: () => load() };
}

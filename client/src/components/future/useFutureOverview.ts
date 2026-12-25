import { useCallback, useEffect, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { useDataChanged } from '@/lib/events';
import type { FutureOverview } from './types';

/** Loads the numbers Future You and What-if start from. */
export function useFutureOverview() {
  const [data, setData] = useState<FutureOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<FutureOverview>('/future/overview');
      setData(res.data);
    } catch (err) {
      setError(apiErrorMessage(err, 'We couldn’t look into the future just now.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useDataChanged(load);

  /** Reflects a goal's new target date without refetching everything. */
  const setGoalDeadline = useCallback((goalId: string, deadline: string) => {
    setData((prev) => prev && { ...prev, goals: prev.goals.map((g) => (g.id === goalId ? { ...g, deadline } : g)) });
  }, []);

  return { data, error, loading: !data && !error, reload: load, setGoalDeadline };
}

import { useCallback, useEffect, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Forecast } from './types';

/**
 * GET /api/forecast. Refetches whenever `key` changes; pass null to wait.
 * Old numbers stay on screen while new ones load.
 */
export function useForecast(key: string | null = 'once') {
  const [state, setState] = useState<{ data: Forecast | null; error: string | null }>({ data: null, error: null });

  const load = useCallback(async () => {
    try {
      const res = await api.get<Forecast>('/forecast');
      setState({ data: res.data, error: null });
    } catch (err) {
      setState({ data: null, error: apiErrorMessage(err, 'We couldn’t work out your forecast just now.') });
    }
  }, []);

  useEffect(() => {
    if (key !== null) void load();
  }, [key, load]);

  return { ...state, loading: !state.data && !state.error, reload: load };
}

/** Forecast dates are calendar days: read them in UTC so they never shift. */
export const day = (date: string) => formatDate(date, { day: 'numeric', month: 'short', timeZone: 'UTC' });

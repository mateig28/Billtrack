import { useCallback, useEffect, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { useDataChanged } from '@/lib/events';
import { formatDate } from '@/lib/format';
import type { Forecast } from './types';

/** GET /api/forecast, again after every change. Old numbers stay on screen while new ones load. */
export function useForecast() {
  const [state, setState] = useState<{ data: Forecast | null; error: string | null }>({ data: null, error: null });

  const load = useCallback(async () => {
    try {
      const res = await api.get<Forecast>('/forecast');
      setState({ data: res.data, error: null });
    } catch (err) {
      setState((was) => (was.data ? was : { data: null, error: apiErrorMessage(err, 'We couldn’t work out your forecast just now.') }));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useDataChanged(load);

  return { ...state, loading: !state.data && !state.error, reload: load };
}

/** Forecast dates are calendar days: read them in UTC so they never shift. */
export const day = (date: string) => formatDate(date, { day: 'numeric', month: 'short', timeZone: 'UTC' });

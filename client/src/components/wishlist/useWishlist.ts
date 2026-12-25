import { useCallback, useEffect, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { useDataChanged } from '@/lib/events';
import type { Wishlist } from './types';

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Wishlist };

export function useWishlist() {
  const [state, setState] = useState<State>({ status: 'loading' });

  /** `silent` keeps the current list on screen while fetching. */
  const reload = useCallback(async (silent = false) => {
    if (!silent) setState({ status: 'loading' });
    try {
      const { data } = await api.get<Wishlist>('/wishlist');
      setState({ status: 'ready', data });
    } catch (err) {
      setState((current) => (silent && current.status === 'ready' ? current : { status: 'error', message: apiErrorMessage(err) }));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useDataChanged(() => reload(true));

  return { state, reload };
}

/** A clock that moves every 30 seconds, for countdowns. */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

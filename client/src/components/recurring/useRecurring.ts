import { useCallback, useEffect, useRef, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { useDataChanged } from '@/lib/events';
import type { RecurringList } from './shared';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; list: RecurringList };

/** Everything on repeat, with monthly totals. */
export function useRecurring() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const requestId = useRef(0);

  const load = useCallback(
    async (quiet = false) => {
      const id = ++requestId.current;
      if (!quiet) setState({ status: 'loading' });
      try {
        const { data } = await api.get<RecurringList>('/recurring');
        if (id === requestId.current) setState({ status: 'ready', list: data });
      } catch (err) {
        if (id === requestId.current) setState((was) => (quiet && was.status === 'ready' ? was : { status: 'error', message: apiErrorMessage(err, 'Couldn’t load your repeating payments.') }));
      }
    },
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useDataChanged(() => load(true));

  return { state, reload: load };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import type { RecurringList, UpcomingList } from './shared';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; list: RecurringList; upcoming: UpcomingList | null };

/** Rules + the next 30 days. Upcoming failing alone doesn't break the list. */
export function useRecurring({ withUpcoming = true }: { withUpcoming?: boolean } = {}) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const requestId = useRef(0);

  const load = useCallback(
    async (quiet = false) => {
      const id = ++requestId.current;
      if (!quiet) setState({ status: 'loading' });
      const [list, upcoming] = await Promise.allSettled([
        api.get<RecurringList>('/recurring'),
        withUpcoming ? api.get<UpcomingList>('/recurring/upcoming', { params: { days: 30 } }) : Promise.resolve(null),
      ]);
      if (id !== requestId.current) return;
      if (list.status === 'rejected') {
        setState({ status: 'error', message: apiErrorMessage(list.reason, 'Couldn’t load your repeating payments.') });
        return;
      }
      setState({
        status: 'ready',
        list: list.value.data,
        upcoming: upcoming.status === 'fulfilled' && upcoming.value ? upcoming.value.data : null,
      });
    },
    [withUpcoming],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return { state, reload: load };
}

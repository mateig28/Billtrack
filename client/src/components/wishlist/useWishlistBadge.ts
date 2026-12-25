import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '@/lib/api';
import { useDataChanged } from '@/lib/events';

/** How many wishlist items are done cooling down. Refreshes on navigation and whenever data changes. */
export function useWishlistBadge(): number {
  const { pathname } = useLocation();
  const [ready, setReady] = useState(0);
  const [version, setVersion] = useState(0);

  useDataChanged(() => setVersion((v) => v + 1));

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ ready: number }>('/wishlist/summary')
      .then(({ data }) => {
        if (!cancelled) setReady(data.ready);
      })
      .catch(() => {
        // The badge is a nicety; the wishlist page shows its own errors.
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, version]);

  return ready;
}

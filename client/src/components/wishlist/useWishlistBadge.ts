import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '@/lib/api';
import { WISHLIST_CHANGED_EVENT } from './types';

/** How many wishlist items are done cooling down. Refreshes on navigation and after wishlist changes. */
export function useWishlistBadge(): number {
  const { pathname } = useLocation();
  const [ready, setReady] = useState(0);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(WISHLIST_CHANGED_EVENT, bump);
    return () => window.removeEventListener(WISHLIST_CHANGED_EVENT, bump);
  }, []);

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

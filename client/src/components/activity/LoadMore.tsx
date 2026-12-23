import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import type { HistoryList } from './useHistory';

/** Fetches the next page when it scrolls near; the button is there for keyboards and failed loads. */
export function LoadMore({ history }: { history: HistoryList }) {
  const { hasMore, more, loadMore, items, total } = history;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !hasMore || more !== 'idle') return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && void loadMore(), { rootMargin: '600px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, more, loadMore]);

  return (
    <div ref={ref} className="flex flex-col items-center gap-2 py-2 text-center text-caption text-text-3">
      {hasMore ? (
        <>
          {more === 'error' && <p>That page didn’t load.</p>}
          <Button variant="ghost" onClick={() => void loadMore()} loading={more === 'loading'}>
            Show older
          </Button>
          <p>
            {items.length.toLocaleString('en')} of {total.toLocaleString('en')}
          </p>
        </>
      ) : (
        <p>That’s all of it, back to the very first one.</p>
      )}
    </div>
  );
}

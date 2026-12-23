import { useCallback, useEffect, useRef, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import type { PaginatedTransactions } from '@/types';
import type { FilterCategory } from './CategoryFilterSheet';
import type { ActivityTransaction } from './shared';

const PAGE = 50;
/** The most the API returns in one go. */
const MAX_AT_ONCE = 1000;

interface Filters {
  q: string;
  type: 'all' | 'income' | 'expense';
  method: 'all' | 'card' | 'cash';
  categories: string[];
  sources: string[];
}

interface HistoryState {
  items: ActivityTransaction[];
  total: number;
  totals: { income: number; out: number };
  categories: FilterCategory[];
  sources: string[];
  status: 'loading' | 'ready' | 'error';
  error: string;
}

type Response = PaginatedTransactions & Pick<HistoryState, 'totals' | 'categories' | 'sources'>;

const EMPTY: HistoryState = { items: [], total: 0, totals: { income: 0, out: 0 }, categories: [], sources: [], status: 'loading', error: '' };

/** The whole history, page by page, searched and filtered by the server. */
export function useHistory(active: boolean, filters: Filters) {
  const [state, setState] = useState<HistoryState>(EMPTY);
  const [more, setMore] = useState<'idle' | 'loading' | 'error'>('idle');
  /** Only the newest request may fill the list. */
  const latest = useRef(0);
  const loaded = useRef(0);

  const params = JSON.stringify({
    q: filters.q || undefined,
    type: filters.type === 'all' ? undefined : filters.type,
    method: filters.method === 'all' ? undefined : filters.method,
    categories: filters.categories.join(',') || undefined,
    sources: filters.sources.join(',') || undefined,
  });

  const load = useCallback(
    async (quiet = false) => {
      const id = ++latest.current;
      setMore('idle');
      if (!quiet) setState((s) => ({ ...s, status: 'loading' }));
      try {
        // After an edit, bring back as much as was on screen.
        const limit = quiet ? Math.min(MAX_AT_ONCE, Math.max(PAGE, Math.ceil(loaded.current / PAGE) * PAGE)) : PAGE;
        const { data } = await api.get<Response>('/finance/transactions', { params: { ...JSON.parse(params), page: 1, limit, facets: 1 } });
        if (id !== latest.current) return;
        const items = data.data as ActivityTransaction[];
        loaded.current = items.length;
        setState({ items, total: data.pagination.total, totals: data.totals, categories: data.categories, sources: data.sources, status: 'ready', error: '' });
      } catch (err) {
        if (id === latest.current) setState((s) => ({ ...s, status: 'error', error: apiErrorMessage(err, 'Couldn’t search your history.') }));
      }
    },
    [params],
  );

  useEffect(() => {
    if (!active) return;
    // Wait for a pause in typing.
    const timer = window.setTimeout(() => void load(), 250);
    setState((s) => ({ ...s, status: 'loading' }));
    return () => window.clearTimeout(timer);
  }, [active, load]);

  const loadMore = useCallback(async () => {
    const id = latest.current;
    setMore('loading');
    try {
      const { data } = await api.get<PaginatedTransactions>('/finance/transactions', { params: { ...JSON.parse(params), page: Math.floor(loaded.current / PAGE) + 1, limit: PAGE } });
      if (id !== latest.current) return;
      setState((s) => {
        const seen = new Set(s.items.map((t) => t.id));
        const items = [...s.items, ...(data.data as ActivityTransaction[]).filter((t) => !seen.has(t.id))];
        loaded.current = items.length;
        return { ...s, items };
      });
      setMore('idle');
    } catch {
      if (id === latest.current) setMore('error');
    }
  }, [params]);

  return { ...state, reload: load, loadMore, more, hasMore: state.items.length < state.total };
}

export type HistoryList = ReturnType<typeof useHistory>;

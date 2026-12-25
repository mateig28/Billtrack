import { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import { useDataChanged } from '@/lib/events';
import type { Frequency } from './shared';

/** A repeating charge Vireo found that isn't tracked yet. */
export interface Suggestion {
  /** The price before it went up. */
  was: number | null;
  key: string;
  name: string;
  amount: number;
  frequency: Frequency;
  count: number;
  lastDate: string;
  nextDate: string;
  yearly: number;
  category: string;
}

interface PriceIncrease {
  ruleId: string;
  name: string;
  from: number;
  to: number;
}

export interface Detection {
  suggestions: Suggestion[];
  priceIncreases: PriceIncrease[];
}

export type DetectionState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: Detection };

/** GET /api/subscriptions. A failure here never blocks the tracked list. */
export function useDetected() {
  const [state, setState] = useState<DetectionState>({ status: 'loading' });
  const requestId = useRef(0);

  const load = useCallback(async (quiet = false) => {
    const id = ++requestId.current;
    if (!quiet) setState({ status: 'loading' });
    try {
      const { data } = await api.get<Detection>('/subscriptions');
      if (id === requestId.current) setState({ status: 'ready', data });
    } catch {
      // A quiet refresh keeps what's already on screen.
      if (id === requestId.current && !quiet) setState({ status: 'error' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useDataChanged(() => load(true));

  /** Take a suggestion off the screen as soon as it's sorted. */
  const remove = useCallback((key: string) => {
    setState((s) => (s.status === 'ready' ? { status: 'ready', data: { ...s.data, suggestions: s.data.suggestions.filter((x) => x.key !== key) } } : s));
  }, []);

  return { state, reload: load, remove };
}

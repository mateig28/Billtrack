import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/lib/api';
import { aiProblem, type AiProblem } from '@/lib/ai';

/**
 * Run an AI-backed request with calm failure handling.
 * `run(fn)` resolves to the result, or null on failure; `problem` then holds the AI issue (busy/unavailable/bad output)
 * so the screen can offer its non-AI fallback. Non-AI errors show a toast.
 */
export function useAi() {
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<AiProblem | null>(null);

  const run = useCallback(async <T,>(fn: () => Promise<T>, opts: { quiet?: boolean } = {}): Promise<T | null> => {
    setLoading(true);
    setProblem(null);
    try {
      return await fn();
    } catch (err) {
      const p = aiProblem(err);
      if (p) {
        setProblem(p);
        if (!opts.quiet) toast(p.message);
      } else {
        toast.error(apiErrorMessage(err));
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return { run, loading, problem, clearProblem: () => setProblem(null) };
}

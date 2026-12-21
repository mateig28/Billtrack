import axios from 'axios';

export type AiErrorCode = 'AI_BUSY' | 'AI_UNAVAILABLE' | 'AI_BAD_OUTPUT';

export interface AiProblem {
  code: AiErrorCode;
  message: string;
}

const FALLBACK: Record<AiErrorCode, string> = {
  AI_BUSY: 'Our AI helper is catching its breath. Try again in a minute.',
  AI_UNAVAILABLE: 'The AI helper is offline right now. You can still do this by hand.',
  AI_BAD_OUTPUT: 'The AI got a bit confused by that one. Try again, or do it by hand.',
};

/** If `err` (or an `aiError` field in a successful response) is an AI problem, describe it; otherwise null. */
export function aiProblem(err: unknown): AiProblem | null {
  const data = axios.isAxiosError(err) ? (err.response?.data as { code?: string; error?: string } | undefined) : (err as { code?: string; message?: string } | null);
  const code = data?.code as AiErrorCode | undefined;
  if (code && code in FALLBACK) {
    const message = (data as { error?: string; message?: string }).error ?? (data as { message?: string }).message ?? FALLBACK[code];
    return { code, message };
  }
  return null;
}

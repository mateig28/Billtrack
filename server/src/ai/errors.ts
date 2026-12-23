import type { Response } from 'express';
import { APICallError, NoObjectGeneratedError } from 'ai';

export type AiErrorCode = 'AI_BUSY' | 'AI_UNAVAILABLE' | 'AI_BAD_OUTPUT';

const MESSAGES: Record<AiErrorCode, string> = {
  AI_BUSY: 'Our AI helper is catching its breath. Try again in a minute.',
  AI_UNAVAILABLE: 'The AI helper is offline right now. You can still do this by hand.',
  AI_BAD_OUTPUT: 'The AI got a bit confused by that one. Try again, or do it by hand.',
};

export class AiError extends Error {
  constructor(public code: AiErrorCode, message = MESSAGES[code]) {
    super(message);
    this.name = 'AiError';
  }
}

/** Worth trying the next model: an overload, or this model has been retired or renamed. */
export const shouldTryNextModel = (err: unknown): boolean => isTransient(err) || (APICallError.isInstance(err) && err.statusCode === 404);

/** Is this a "try another model / try later" failure (overload, quota, timeout, network)? */
function isTransient(err: unknown): boolean {
  if (APICallError.isInstance(err)) return err.isRetryable || [408, 429, 500, 502, 503, 504].includes(err.statusCode ?? 0);
  const e = err as { name?: string; code?: string } | undefined;
  return e?.name === 'AbortError' || e?.name === 'TimeoutError' || e?.code === 'ECONNRESET' || e?.code === 'ETIMEDOUT';
}

export function toAiError(err: unknown): AiError {
  if (err instanceof AiError) return err;
  if (NoObjectGeneratedError.isInstance(err)) return new AiError('AI_BAD_OUTPUT');
  if (APICallError.isInstance(err) && err.statusCode === 429) return new AiError('AI_BUSY');
  if (isTransient(err)) return new AiError('AI_BUSY');
  return new AiError('AI_UNAVAILABLE');
}

/** Send an AI failure in the shape the client's useAi() understands. */
export function sendAiError(res: Response, err: unknown): void {
  const e = toAiError(err);
  if (!(err instanceof AiError)) console.error('AI call failed:', err);
  const status = e.code === 'AI_BUSY' ? 429 : e.code === 'AI_BAD_OUTPUT' ? 422 : 503;
  if (!res.headersSent) res.status(status).json({ error: e.message, code: e.code });
}

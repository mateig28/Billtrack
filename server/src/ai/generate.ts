import { APICallError, generateObject, type ModelMessage } from 'ai';
import type { z } from 'zod';
import { FAST_PROVIDER_OPTIONS, aiConfigured, getModel, markModelFailed, markModelOk, orderedModels } from './model';
import { AiError, shouldTryNextModel, toAiError } from './errors';
import { acquire, release } from './limiter';
import { cacheKey, getCached, setCached } from './cache';

export interface AiObjectRequest<T> {
  /** Feature name for logs and cache keys, e.g. "import-categorize". */
  feature: string;
  schema: z.ZodType<T>;
  system?: string;
  prompt?: string;
  messages?: ModelMessage[];
  /** Input used for the cache key (omit to skip caching). Never put personal identifiers in here. */
  cacheInput?: unknown;
  cacheTtlMs?: number;
  /** Per-model timeout. */
  timeoutMs?: number;
  /** Total time budget across all models and retries (default 50 s, the serverless limit is 60 s). */
  maxTotalMs?: number;
}

export interface AiObjectResult<T> {
  object: T;
  model: string;
  cached: boolean;
}

// Test hook: AI_SIMULATE_ERROR=429|503|bad makes every call fail that way.
function simulated(): unknown | null {
  const mode = process.env.AI_SIMULATE_ERROR;
  if (!mode) return null;
  if (mode === 'bad') return new AiError('AI_BAD_OUTPUT');
  return new APICallError({ message: `Simulated ${mode}`, url: 'simulated', requestBodyValues: {}, statusCode: Number(mode), isRetryable: true });
}

/**
 * Structured output with zod: tries the newest Flash model first and falls back to older ones on overload,
 * retries once on invalid output, caches successful answers. Throws AiError (AI_BUSY / AI_UNAVAILABLE / AI_BAD_OUTPUT).
 */
export async function aiObject<T>(req: AiObjectRequest<T>): Promise<AiObjectResult<T>> {
  if (!aiConfigured()) throw new AiError('AI_UNAVAILABLE');
  const key = req.cacheInput !== undefined ? cacheKey(req.feature, req.cacheInput) : null;
  if (key) {
    const hit = await getCached<T>(key);
    if (hit) {
      const parsed = req.schema.safeParse(hit);
      if (parsed.success) return { object: parsed.data, model: 'cache', cached: true };
    }
  }

  const sim = simulated();
  if (sim) throw toAiError(sim);

  let lastErr: unknown = null;
  const deadline = Date.now() + Math.min(req.maxTotalMs ?? 50_000, 50_000); // stay inside the 60 s serverless limit
  const chain = orderedModels();
  // Up to two passes over the chain (short backoff between them) while there is time left.
  for (let pass = 0; pass < 2; pass++) {
    if (pass > 0) {
      if (Date.now() + 8_000 > deadline) break;
      await new Promise((r) => setTimeout(r, 1_500));
    }
    for (const model of chain) {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (Date.now() + 3_000 > deadline) throw toAiError(lastErr ?? new AiError('AI_BUSY'));
        await acquire();
        const started = Date.now();
        try {
          const { object } = await generateObject({
            model: getModel(model),
            schema: req.schema,
            system: req.system,
            ...(req.messages ? { messages: req.messages } : { prompt: req.prompt ?? '' }),
            providerOptions: FAST_PROVIDER_OPTIONS,
            maxRetries: 0,
            abortSignal: AbortSignal.timeout(Math.min(req.timeoutMs ?? 15_000, deadline - Date.now())),
          });
          markModelOk(model);
          console.log(`[ai] ${req.feature} ok via ${model} in ${Date.now() - started} ms`);
          if (key) await setCached(key, req.feature, object, req.cacheTtlMs);
          return { object: object as T, model, cached: false };
        } catch (err) {
          lastErr = err;
          const mapped = toAiError(err);
          const detail = (err as { statusCode?: number })?.statusCode ?? '';
          console.warn(`[ai] ${req.feature} failed via ${model} (${mapped.code} ${detail}) after ${Date.now() - started} ms: ${String((err as Error)?.message ?? err).slice(0, 120)}`);
          if (detail === 503) release();
          if (mapped.code === 'AI_BAD_OUTPUT' && attempt === 0) continue; // one retry on invalid JSON
          if (shouldTryNextModel(err) || mapped.code === 'AI_BUSY') {
            markModelFailed(model);
            break; // next model
          }
          if (mapped.code === 'AI_BAD_OUTPUT') break;
          throw mapped; // auth/config problems: no point trying other models
        }
      }
    }
  }
  throw toAiError(lastErr);
}

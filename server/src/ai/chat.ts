import { generateText, stepCountIs, type ModelMessage, type ToolSet } from 'ai';
import { FAST_PROVIDER_OPTIONS, aiConfigured, getModel, markModelFailed, markModelOk, orderedModels } from './model';
import { AiError, shouldTryNextModel, toAiError } from './errors';
import { acquire, release } from './limiter';

const MAX_STEPS = 4;
const TOTAL_MS = 48_000; // stays inside the 60 s serverless limit

/** A conversation turn with tool calling: same model fallback chain as structured output. */
export async function aiReply(req: { system: string; messages: ModelMessage[]; tools: ToolSet }): Promise<{ text: string; model: string }> {
  if (!aiConfigured() || process.env.AI_SIMULATE_ERROR) throw new AiError(process.env.AI_SIMULATE_ERROR ? 'AI_BUSY' : 'AI_UNAVAILABLE');
  const deadline = Date.now() + TOTAL_MS;
  let lastErr: unknown = null;
  for (const model of orderedModels()) {
    if (Date.now() + 5_000 > deadline) break;
    await acquire();
    const started = Date.now();
    try {
      const { text } = await generateText({
        model: getModel(model),
        system: req.system,
        messages: req.messages,
        tools: req.tools,
        stopWhen: stepCountIs(MAX_STEPS),
        // The last step has to be words, not another lookup.
        prepareStep: ({ stepNumber }) => (stepNumber >= MAX_STEPS - 1 ? { toolChoice: 'none' as const } : {}),
        providerOptions: FAST_PROVIDER_OPTIONS,
        maxRetries: 0,
        // Short per-model limit: a slow model must leave time for the fallbacks.
        abortSignal: AbortSignal.timeout(Math.min(14_000, deadline - Date.now())),
      });
      if (!text.trim()) throw new AiError('AI_BAD_OUTPUT');
      markModelOk(model);
      console.log(`[ai] chat ok via ${model} in ${Date.now() - started} ms`);
      return { text: text.trim(), model };
    } catch (err) {
      lastErr = err;
      const status = (err as { statusCode?: number })?.statusCode;
      console.warn(`[ai] chat failed via ${model} (${status ?? ''}) after ${Date.now() - started} ms: ${String((err as Error)?.message ?? err).slice(0, 120)}`);
      if (status === 503) release();
      if (shouldTryNextModel(err)) markModelFailed(model);
      else if (!(err instanceof AiError)) throw toAiError(err);
    }
  }
  throw toAiError(lastErr ?? new AiError('AI_BUSY'));
}

import { createGoogleGenerativeAI } from '@ai-sdk/google';

// Newest Flash first; a fast Lite model comes early so short time budgets still reach it. Fallbacks apply when Google reports overload (503) or quota (429).
const DEFAULT_CHAIN = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-flash-lite-latest'];

export function modelChain(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim();
  const fromEnv = process.env.GEMINI_FALLBACK_MODELS?.split(',').map((s) => s.trim()).filter(Boolean);
  const chain = [primary, ...(fromEnv ?? DEFAULT_CHAIN)].filter((m): m is string => Boolean(m));
  return [...new Set(chain)];
}

// Per-instance model health: skip models that just failed with overload for a minute,
// and try the model that last worked first.
const COOL_DOWN_MS = 60_000;
const failedAt = new Map<string, number>();
let lastGood: string | null = null;

export function markModelFailed(model: string) {
  failedAt.set(model, Date.now());
  if (lastGood === model) lastGood = null;
}

export function markModelOk(model: string) {
  failedAt.delete(model);
  lastGood = model;
}

/** The chain in the order to try right now: last good model, then healthy models, then cooling-down ones. */
export function orderedModels(): string[] {
  const chain = modelChain();
  const now = Date.now();
  const cooling = (m: string) => (failedAt.get(m) ?? 0) + COOL_DOWN_MS > now;
  const healthy = chain.filter((m) => !cooling(m));
  const ordered = lastGood && healthy.includes(lastGood) ? [lastGood, ...healthy.filter((m) => m !== lastGood)] : healthy;
  return [...ordered, ...chain.filter(cooling)];
}

let provider: ReturnType<typeof createGoogleGenerativeAI> | null = null;

export function aiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export function getModel(name: string) {
  if (!provider) provider = createGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY });
  return provider(name);
}

/** Keep answers quick: structured extraction doesn't need deep reasoning. */
export const FAST_PROVIDER_OPTIONS = { google: { thinkingConfig: { thinkingLevel: 'low' as const } } };

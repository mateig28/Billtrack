// AI answers for the demo, kept ready so a visitor never waits on (or runs out of) the free-tier quota.
// The model writes each answer once with {placeholders} instead of numbers; the real numbers are filled
// in on every request, so the text stays right as the demo's dates move.
import type { z } from 'zod';
import { aiObject } from '../ai/generate';
import { cacheKey, getCached, setCached } from '../ai/cache';

/** Bump when the demo story or the prompts change, so old answers are left behind. */
export const DEMO_TEMPLATE_VERSION = 3;

export type Placeholders = Record<string, { value: string; meaning: string }>;
/** Where a demo answer came from: saved earlier, written just now, or the hand-written stand-in. */
export type DemoSource = 'cache' | 'ai' | 'fallback';

const TOKEN = /\{([a-z][a-z0-9_]*)\}/g;

/** Only known placeholders, and no number or currency typed by hand. */
export function isTemplate(text: string, placeholders: Placeholders): boolean {
  const names = [...text.matchAll(TOKEN)].map((m) => m[1]);
  return names.every((n) => Object.prototype.hasOwnProperty.call(placeholders, n)) && !/[0-9€$£{}]/.test(text.replace(TOKEN, ''));
}

export function fillTemplate<T>(out: T, placeholders: Placeholders): T {
  if (typeof out === 'string') return out.replace(TOKEN, (all, name) => placeholders[name]?.value ?? all) as T;
  if (Array.isArray(out)) return out.map((v) => fillTemplate(v, placeholders)) as T;
  if (out && typeof out === 'object') return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, fillTemplate(v, placeholders)])) as T;
  return out;
}

const strings = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

/**
 * The saved answer for this situation, or a new one. `signature` holds everything in words the text may
 * depend on; it is the cache key and, apart from the numbers, all the model gets to see. So one demo
 * visitor can't plant text in another's answer. Returns null if there is nothing saved and the AI fails.
 */
export async function demoTemplate<T>(req: {
  id: string;
  signature: Record<string, unknown>;
  placeholders: Placeholders;
  schema: z.ZodType<T>;
  system: string;
}): Promise<{ out: T; source: DemoSource } | null> {
  const valid = req.schema.refine((v) => strings(v).every((s) => isTemplate(s, req.placeholders)));
  const key = cacheKey(`demo:v${DEMO_TEMPLATE_VERSION}:${req.id}`, req.signature);
  const saved = valid.safeParse(await getCached(key));
  if (saved.success) return { out: fillTemplate(saved.data as T, req.placeholders), source: 'cache' };
  try {
    const { object } = await aiObject({
      feature: 'demo',
      schema: valid,
      system: [
        req.system,
        'IMPORTANT: every number, amount, percentage, count or date must be one of the placeholders, written exactly like {name}.',
        'Never type a digit or a currency symbol and never spell a number out. The examples are today’s values and will change, so don’t write anything that only works for that exact value.',
        'Use a placeholder only for exactly what its meaning says: never turn hours of work or days of delay into a waiting period or anything else. You may leave placeholders out.',
        'State only what the situation and placeholders say. Never claim what they did, use, wear, love or felt, or whether they need something.',
      ].join('\n'),
      prompt: JSON.stringify({
        situation: req.signature,
        placeholders: Object.fromEntries(Object.entries(req.placeholders).map(([name, p]) => [`{${name}}`, { meaning: p.meaning, example: p.value }])),
      }),
      timeoutMs: 14_000,
      maxTotalMs: 30_000,
    });
    await setCached(key, 'demo', object);
    return { out: fillTemplate(object as T, req.placeholders), source: 'ai' };
  } catch (err) {
    console.warn(`Demo answer ${req.id} not written:`, (err as Error)?.message);
    return null;
  }
}

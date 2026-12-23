import type { Prisma } from '@prisma/client';
import { EMPTY_PREFERENCES, HOME_CARDS, INCOME_PRESETS, LIVING, LOGGING, SITUATIONS, STRUGGLES, TONES, homeLayoutFor, type IncomeKey, type Preferences } from '../engine/personalize';
import { z } from './http';

const unique = <T,>(list: T[]) => [...new Set(list)];

/** The answers themselves. Everything else in Preferences is worked out by the server. */
export const answersSchema = z
  .object({
    situation: z.array(z.enum(SITUATIONS)).max(5).transform(unique),
    living: z.enum(LIVING).nullable(),
    struggles: z.array(z.enum(STRUGGLES)).max(2, 'Pick up to two').transform(unique),
    logging: z.enum(LOGGING).nullable(),
    tone: z.enum(TONES),
    futureAge: z.number().int().min(19).max(80).nullable(),
    theme: z.enum(['dark', 'light']).nullable(),
  })
  .partial();

const storedSchema = answersSchema.extend({
  sources: z.array(z.enum(Object.keys(INCOME_PRESETS) as [IncomeKey, ...IncomeKey[]])).optional(),
  homeLayout: z.array(z.enum(HOME_CARDS)).optional(),
  completedAt: z.string().nullable().optional(),
  offerDismissedAt: z.string().nullable().optional(),
});

/** Reads the JSON column. Anything missing or odd falls back to the defaults; null = never answered. */
export function readPreferences(raw: unknown): Preferences | null {
  if (!raw) return null;
  const parsed = storedSchema.safeParse(raw);
  return parsed.success ? { ...EMPTY_PREFERENCES, ...parsed.data } : null;
}

export function mergePreferences(raw: unknown, patch: Partial<Preferences>): Preferences {
  const next = { ...EMPTY_PREFERENCES, ...readPreferences(raw), ...patch };
  return { ...next, homeLayout: homeLayoutFor(next) };
}

export const toJson = (p: Preferences) => p as unknown as Prisma.InputJsonObject;

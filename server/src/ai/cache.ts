import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../db';

/** Stable JSON: object keys sorted, so equal inputs give equal cache keys. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export function cacheKey(feature: string, input: unknown): string {
  return `${feature}:${crypto.createHash('sha256').update(canonical(input)).digest('hex')}`;
}

export async function getCached<T>(key: string): Promise<T | null> {
  const row = await prisma.aiCache.findUnique({ where: { key } }).catch(() => null);
  if (!row) return null;
  if (row.expiresAt && row.expiresAt < new Date()) return null;
  return row.response as T;
}

export async function deleteExpiredCache(): Promise<void> {
  await prisma.aiCache.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}

export async function setCached(key: string, feature: string, response: unknown, ttlMs?: number): Promise<void> {
  const expiresAt = ttlMs ? new Date(Date.now() + ttlMs) : null;
  const data = { feature, response: response as Prisma.InputJsonValue, expiresAt, createdAt: new Date() };
  await prisma.aiCache
    .upsert({ where: { key }, create: { key, ...data }, update: data })
    .catch((err) => console.error('AI cache write failed:', err));
}

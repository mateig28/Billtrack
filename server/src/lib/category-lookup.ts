import { prisma } from '../db';

/** Map of `${type}:${name}` → category id for the global category tree. */
let cache: { at: number; map: Map<string, string> } | null = null;

export async function categoryIds(): Promise<Map<string, string>> {
  // Global categories rarely change: cache them for a minute per server instance
  if (cache && Date.now() - cache.at < 60_000) return cache.map;
  const cats = await prisma.category.findMany({ select: { id: true, name: true, type: true } });
  cache = { at: Date.now(), map: new Map(cats.map((c) => [`${c.type}:${c.name}`, c.id])) };
  return cache.map;
}

export function requireCategory(map: Map<string, string>, type: 'income' | 'expense', name: string): string {
  const id = map.get(`${type}:${name}`);
  if (!id) throw new Error(`Category missing: ${type}:${name}. Run the seed or migrate-categories script.`);
  return id;
}

import { describe, expect, it } from 'vitest';
import { BATCH, insertInBatches } from './batch';

describe('insertInBatches', () => {
  it('inserts every row once, in small pieces, a few at a time', async () => {
    const rows = Array.from({ length: BATCH * 7 + 3 }, (_, i) => i);
    const seen: number[] = [];
    let running = 0;
    let most = 0;
    const count = await insertInBatches(rows, async (part) => {
      most = Math.max(most, ++running);
      expect(part.length).toBeLessThanOrEqual(BATCH);
      await new Promise((r) => setTimeout(r, 1));
      seen.push(...part);
      running--;
      return { count: part.length };
    });
    expect(count).toBe(rows.length);
    expect(seen.sort((a, b) => a - b)).toEqual(rows);
    expect(most).toBe(3);
  });
  it('does nothing without rows and passes errors on', async () => {
    expect(await insertInBatches([], async () => ({ count: 1 }))).toBe(0);
    await expect(insertInBatches([1], async () => Promise.reject(new Error('no')))).rejects.toThrow('no');
  });
});

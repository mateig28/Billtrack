/** Rows per insert, and how many inserts run side by side. The database server is small and one wide insert takes a lot of its memory. */
export const BATCH = 100;
const LANES = 3;

/** Runs a big insert in pieces. Returns how many rows went in. */
export async function insertInBatches<T>(rows: T[], insert: (part: T[]) => Promise<{ count: number }>): Promise<number> {
  let next = 0;
  let count = 0;
  const lane = async () => {
    while (next < rows.length) {
      const part = rows.slice(next, (next += BATCH));
      const done = await insert(part);
      count += done.count;
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  return count;
}

// AI core smoke test: a real structured call validated with zod, then the simulated 429 path.
// Usage (from server/): npx ts-node src/scripts/ai-smoke.ts
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

import { z } from 'zod';
import { aiObject } from '../ai/generate';
import { AiError } from '../ai/errors';
import { prisma } from '../db';

async function main() {
  const schema = z.object({
    merchant: z.string(),
    category: z.enum(['Groceries', 'Eating Out', 'Transport', 'Other']),
    confidence: z.number().min(0).max(1),
  });
  const t0 = Date.now();
  const r = await aiObject({
    feature: 'smoke',
    schema,
    prompt: 'Bank line: "UBER *EATS PENDING 12.40". Clean merchant name and pick a category.',
  });
  console.log(`real call ok in ${Date.now() - t0} ms via ${r.model}:`, r.object);

  const t1 = Date.now();
  const r2 = await aiObject({ feature: 'smoke', schema, prompt: 'Bank line: "LIDL 0421 SAGEATA 23.10". Clean merchant name and pick a category.' });
  console.log(`second call ok in ${Date.now() - t1} ms via ${r2.model}:`, r2.object);

  process.env.AI_SIMULATE_ERROR = '429';
  try {
    await aiObject({ feature: 'smoke', schema, prompt: 'x' });
    console.log('simulated 429: NOT raised (bad)');
    process.exitCode = 1;
  } catch (err) {
    console.log('simulated 429 →', err instanceof AiError ? `${err.code}: ${err.message}` : err);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

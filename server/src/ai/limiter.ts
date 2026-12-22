import { AiError } from './errors';

// Token bucket per server instance: the Gemini free tier allows roughly 10 requests per minute.
const CAPACITY = Number(process.env.AI_RPM ?? 10);
const REFILL_MS = 60_000 / CAPACITY;
let tokens = CAPACITY;
let last = Date.now();

function refill() {
  const now = Date.now();
  tokens = Math.min(CAPACITY, tokens + (now - last) / REFILL_MS);
  last = now;
}

/** Take one request slot, waiting up to `maxWaitMs` for it; otherwise AI_BUSY. */
export async function acquire(maxWaitMs = 4_000): Promise<void> {
  refill();
  if (tokens >= 1) {
    tokens -= 1;
    return;
  }
  const wait = (1 - tokens) * REFILL_MS;
  if (wait > maxWaitMs) throw new AiError('AI_BUSY');
  await new Promise((r) => setTimeout(r, wait));
  refill();
  tokens = Math.max(0, tokens - 1);
}

/** Give a slot back: an overloaded model (503) did no work, so it shouldn't starve the fallbacks. */
export function release(): void {
  tokens = Math.min(CAPACITY, tokens + 1);
}

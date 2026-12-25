// Everything that happens on a clock. Each job is idempotent, and one failing doesn't stop the rest.
import { runAutoSave } from '../autosave/run';
import { runChallenges } from '../challenges/run';
import { runReminders } from '../notifications/triggers';
import { runGroupBills } from '../social/bills';
import { autoResolve } from '../social/service';

export async function runHourly(now = new Date()) {
  const jobs: [string, () => Promise<unknown>][] = [
    ['auto-resolve', () => autoResolve(now)],
    ['group-bills', () => runGroupBills(now)],
    ['auto-save', () => runAutoSave(undefined, now)],
    ['challenges', () => runChallenges(undefined, now)],
    ['reminders', () => runReminders(now)],
  ];
  const results: Record<string, 'ok' | 'failed'> = {};
  for (const [name, job] of jobs) {
    try {
      await job();
      results[name] = 'ok';
    } catch (err) {
      console.error(`Hourly job ${name} failed:`, err);
      results[name] = 'failed';
    }
  }
  return results;
}

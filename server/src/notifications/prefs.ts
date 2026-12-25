// What each person wants pushed, and when. Pure functions: no database.
// The in-app inbox always gets everything; these rules only decide what buzzes a device.
import { z } from '../lib/http';

export const PREF_GROUPS = ['friends', 'debts', 'payday', 'budgets', 'wishlist', 'challenges', 'weekly', 'monthly'] as const;
export type PrefGroup = (typeof PREF_GROUPS)[number];

const TYPE_GROUP: Record<string, PrefGroup> = {
  friend_request: 'friends',
  friend_accepted: 'friends',
  group: 'friends',
  split_added: 'friends',
  split_disputed: 'friends',
  split_updated: 'friends',
  settle_confirm: 'friends',
  settle_confirmed: 'friends',
  debt_created: 'debts',
  debt_due: 'debts',
  debt_overdue: 'debts',
  nudge: 'debts',
  payday: 'payday',
  autosave: 'payday',
  bill_due: 'payday',
  budget: 'budgets',
  wishlist: 'wishlist',
  challenge: 'challenges',
  badge: 'challenges',
  weekly_recap: 'weekly',
  monthly_report: 'monthly',
};

/** Null for the test notification, which no setting silences. */
export const groupOf = (type: string): PrefGroup | null => TYPE_GROUP[type] ?? null;

export const DAILY_PUSH_CAP = 6;
/** Types that don't count against the daily cap: money between people shouldn't go missing. */
export const UNCAPPED_TYPES = [...Object.keys(TYPE_GROUP).filter((t) => TYPE_GROUP[t] === 'friends' || TYPE_GROUP[t] === 'debts'), 'test'];

export interface NotificationPrefs {
  groups: Record<PrefGroup, boolean>;
  quiet: { enabled: boolean; from: string; to: string };
}

export const DEFAULT_QUIET = { enabled: true, from: '22:00', to: '08:00' };

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 22:00');

export const prefsPatchSchema = z.object({
  groups: z.partialRecord(z.enum(PREF_GROUPS), z.boolean()).optional(),
  quiet: z.object({ enabled: z.boolean(), from: time, to: time }).partial().optional(),
});

/** Stored JSON may be missing, partial or old: fill the gaps with the defaults. */
export function readPrefs(raw: unknown): NotificationPrefs {
  const stored = (raw && typeof raw === 'object' ? raw : {}) as { groups?: Record<string, unknown>; quiet?: Record<string, unknown> };
  const groups = Object.fromEntries(PREF_GROUPS.map((g) => [g, stored.groups?.[g] !== false])) as Record<PrefGroup, boolean>;
  const q = stored.quiet ?? {};
  const clock = (v: unknown, fallback: string) => (time.safeParse(v).success ? (v as string) : fallback);
  return { groups, quiet: { enabled: q.enabled !== false, from: clock(q.from, DEFAULT_QUIET.from), to: clock(q.to, DEFAULT_QUIET.to) } };
}

export function isTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export interface LocalTime {
  /** YYYY-MM-DD where the person is. */
  date: string;
  /** Minutes since their midnight. */
  minutes: number;
  /** 0 = Sunday. */
  weekday: number;
}

export function localTime(at: Date, timezone: string | null | undefined): LocalTime {
  const timeZone = timezone && isTimezone(timezone) ? timezone : 'UTC';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, minutes: Number(parts.hour) * 60 + Number(parts.minute), weekday: new Date(`${date}T12:00:00Z`).getUTCDay() };
}

const toMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
const wholeMinute = (at: Date) => at.getTime() - (at.getTime() % 60_000);

/** When quiet hours end, or null if it isn't quiet now. */
export function quietUntil(now: Date, timezone: string | null | undefined, quiet: NotificationPrefs['quiet']): Date | null {
  if (!quiet.enabled) return null;
  const from = toMinutes(quiet.from);
  const to = toMinutes(quiet.to);
  const m = localTime(now, timezone).minutes;
  const inside = from < to ? m >= from && m < to : from > to && (m >= from || m < to);
  return inside ? new Date(wholeMinute(now) + ((to - m + 1440) % 1440) * 60_000) : null;
}

export function startOfLocalDay(now: Date, timezone: string | null | undefined): Date {
  return new Date(wholeMinute(now) - localTime(now, timezone).minutes * 60_000);
}

// The browser hands us the address to post to, so only known push services are allowed (no calling arbitrary hosts).
const PUSH_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && PUSH_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

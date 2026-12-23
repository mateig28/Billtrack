/** Date helpers that work in UTC at noon, so a "day" never shifts across time zones. */
export function utcNoon(y: number, m: number, d: number): Date {
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(Math.max(d, 1), last), 12));
}

/** The same calendar day, at noon. */
export const atNoon = (d: Date): Date => utcNoon(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** A calendar month as a database filter. `month` is 1–12. */
export function monthRange(year: number, month: number): { gte: Date; lt: Date } {
  return { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) };
}

export function todayUtcNoon(now = new Date()): Date {
  return utcNoon(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

/** The next date (today or later) that falls on `day` of the month. */
export function nextMonthlyDate(day: number, now = new Date()): Date {
  const today = todayUtcNoon(now);
  const thisMonth = utcNoon(today.getUTCFullYear(), today.getUTCMonth(), day);
  return thisMonth >= today ? thisMonth : utcNoon(today.getUTCFullYear(), today.getUTCMonth() + 1, day);
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86_400_000);
}

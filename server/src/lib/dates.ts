/** Date helpers that work in UTC at noon, so a "day" never shifts across time zones. */
export function utcNoon(y: number, m: number, d: number): Date {
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(Math.max(d, 1), last), 12));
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

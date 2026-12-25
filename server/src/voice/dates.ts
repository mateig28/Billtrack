const DAY = 86_400_000;
export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
export const shiftDay = (iso: string, days: number) => new Date(at(iso).getTime() + days * DAY).toISOString().slice(0, 10);
export const weekdayOf = (iso: string) => at(iso).getUTCDay();

/** The next such weekday strictly after today ("by Friday" said on a Friday means a week from now). */
export const nextWeekday = (today: string, day: number) => shiftDay(today, ((day - weekdayOf(today) + 6) % 7) + 1);
/** The most recent such weekday before today. */
export const lastWeekday = (today: string, day: number) => shiftDay(today, -(((weekdayOf(today) - day + 6) % 7) + 1));

/** The person's own date, as long as it is believably "today" somewhere on Earth; otherwise the server's. */
export function resolveToday(client: string | undefined, now = new Date()): string {
  const server = now.toISOString().slice(0, 10);
  if (!client || !/^\d{4}-\d{2}-\d{2}$/.test(client)) return server;
  const gap = Math.abs(at(client).getTime() - at(server).getTime());
  return gap <= DAY ? client : server;
}

/** A real calendar date, or null. */
export function validDay(iso: string | null | undefined): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = at(iso);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) return null;
  const year = d.getUTCFullYear();
  return year >= 1990 && year <= 2100 ? iso : null;
}

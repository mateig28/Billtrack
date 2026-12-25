import { formatDate } from '@/lib/format';
import { toDateInput } from './shared';

export interface YearMonth {
  y: number;
  m: number;
}

/** How far back the month switcher goes. */
export const MONTHS_BACK = 36;

export function currentYm(): YearMonth {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth() + 1 };
}

/** "2026-12" from the address bar; anything else means this month. */
export function parseYm(raw: string | null): YearMonth {
  const match = raw?.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return match ? { y: Number(match[1]), m: Number(match[2]) } : currentYm();
}

export const ymIndex = ({ y, m }: YearMonth) => y * 12 + (m - 1);

/** "Today", "Yesterday" or "Fri, 25 Dec" (with the year when it isn't this one and `withYear` is on). */
export function dayHeading(key: string, withYear = false): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (key === toDateInput()) return 'Today';
  if (key === toDateInput(yesterday)) return 'Yesterday';
  if (key === toDateInput(tomorrow)) return 'Tomorrow';
  const [yy, mm, dd] = key.split('-').map(Number);
  return formatDate(new Date(yy, mm - 1, dd), { weekday: 'short', day: 'numeric', month: 'short', ...(withYear && yy !== yesterday.getFullYear() && { year: 'numeric' }) });
}

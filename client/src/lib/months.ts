export interface MonthYear {
  month: number;
  year: number;
}

/** The month `by` months away: shiftMonth(1, 2026, -1) is December 2025. */
export function shiftMonth(month: number, year: number, by: number): MonthYear {
  const d = new Date(year, month - 1 + by, 1);
  return { month: d.getMonth() + 1, year: d.getFullYear() };
}

// Validation shared by the routes.
import { prisma } from '../db';
import { atNoon } from './dates';
import { z } from './http';

/** High enough for a flat in rupiah or won, low enough that sums stay exact to the cent. */
export const MAX_AMOUNT = 1_000_000_000_000;

export const amountField = (message = 'Amount must be a positive number') =>
  z.number({ error: message }).positive(message).max(MAX_AMOUNT, 'That amount is too large').transform((n) => Math.round(n * 100) / 100).refine((n) => n > 0, message);

/** "YYYY-MM-DD" (stored at noon, so it stays the same day in every time zone) or a full ISO timestamp. */
export const dateField = (message = 'Check that date') =>
  z
    .string({ error: message })
    .refine((s) => {
      const d = new Date(s);
      if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1990 || d.getUTCFullYear() > 2100) return false;
      // JavaScript reads 2026-02-31 as 3 March; that's a typo, not a date.
      return !/^\d{4}-\d{2}-\d{2}$/.test(s) || d.toISOString().slice(0, 10) === s;
    }, message)
    .transform((s) => (s.length === 10 ? atNoon(new Date(s)) : new Date(s)));

export const paymentMethodField = z.enum(['cash', 'card'], { error: 'Payment method must be "cash" or "card"' });

/** ?month=&year= */
export const monthQuery = z.object({
  month: z.coerce.number({ error: 'Month and year are required' }).int().min(1, 'Month must be between 1 and 12').max(12, 'Month must be between 1 and 12'),
  year: z.coerce.number({ error: 'Month and year are required' }).int().min(1990, 'Check that year').max(2100, 'Check that year'),
});

/** ?page=&limit= — anything odd falls back to the defaults, and a page holds at most 1000 rows. */
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
  limit: z.coerce.number().int().min(1).catch(20).transform((n) => Math.min(n, 1000)),
});

/** The category, if it exists and matches money in or out. */
export async function categoryOfType(categoryId: string, type: string) {
  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  return category?.type === type ? category : null;
}

/** A subcategory has to be the user's own and sit under the chosen category. */
export async function ownsSubcategory(userId: string, subcategoryId: string, categoryId: string): Promise<boolean> {
  return (await prisma.subcategory.count({ where: { id: subcategoryId, userId, categoryId } })) > 0;
}

export const WRONG_CATEGORY = { error: 'Pick a category that matches money in or out', field: 'categoryId' };
export const WRONG_SUBCATEGORY = { error: 'Pick one of your own subcategories', field: 'subcategoryId' };

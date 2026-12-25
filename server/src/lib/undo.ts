// Undo without a recycle bin: a delete hands back a signed copy of the row, good for ten minutes, and
// POST /api/undo puts exactly that row back. Nothing extra is stored.
import type { MonthlyBudget, SavingsDeposit, Transaction, WishlistItem } from '@prisma/client';
import jwt from 'jsonwebtoken';

export type Undoable =
  | { kind: 'transaction'; row: Transaction }
  | { kind: 'budget'; row: MonthlyBudget }
  | { kind: 'deposit'; row: SavingsDeposit }
  | { kind: 'wish'; row: WishlistItem };

/** Its own key, so an undo token can never pass for a session (or the other way round). */
function key(): string {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set');
  return `${process.env.JWT_SECRET}:undo`;
}

export const undoToken = (deleted: Undoable) => jwt.sign({ deleted }, key(), { expiresIn: '10m' });

/** What was deleted, if the token is genuine, fresh and belongs to this person. */
export function readUndoToken(token: string, userId: string): Undoable | null {
  try {
    const { deleted } = jwt.verify(token, key()) as { deleted: Undoable };
    return deleted.row.userId === userId ? deleted : null;
  } catch {
    return null;
  }
}

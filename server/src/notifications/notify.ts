// The one way to tell someone something. Writes the in-app inbox row, then hands it to push.
import { prisma } from '../db';
import { isUniqueViolation } from '../lib/users';
import { deliverPush } from './push';

export const NOTIFICATION_TYPES = [
  'friend_request', 'friend_accepted', 'group',
  'split_added', 'split_disputed', 'split_updated', 'settle_confirm', 'settle_confirmed',
  'debt_created', 'debt_due', 'debt_overdue', 'nudge',
  'payday', 'autosave', 'bill_due', 'budget', 'wishlist', 'challenge', 'badge', 'weekly_recap', 'monthly_report', 'test',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationPayload {
  title: string;
  body: string;
  /** In-app path opened on tap, e.g. "/friends?tab=debts". */
  link?: string;
  /** The same key never notifies the same person twice. */
  dedupeKey?: string;
}

/** Never throws: a lost notification must not break the thing that happened. */
export async function notify(userId: string, type: NotificationType, payload: NotificationPayload): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { isBot: true } });
    if (!user || user.isBot) return;
    const row = await prisma.notification.create({ data: { userId, type, ...payload } });
    await deliverPush(row);
  } catch (err) {
    if (!isUniqueViolation(err)) console.error(`Notification ${type} failed:`, err);
  }
}

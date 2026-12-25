// Web Push delivery: preferences, quiet hours, the daily cap and dead subscriptions.
import type { Notification } from '@prisma/client';
import { prisma } from '../db';
import { DAILY_PUSH_CAP, groupOf, quietUntil, readPrefs, startOfLocalDay, UNCAPPED_TYPES } from './prefs';

export type PushOutcome = 'sent' | 'held' | 'skipped' | 'failed';

function vapidDetails() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT } = process.env;
  return publicKey && privateKey ? { publicKey, privateKey, subject: VAPID_SUBJECT || 'https://billtrack-ten.vercel.app' } : null;
}

export const publicVapidKey = () => vapidDetails()?.publicKey ?? null;

/** Sends to every device the person has registered. Returns how many accepted it. */
async function sendToDevices(row: Notification): Promise<number> {
  const vapid = vapidDetails();
  if (!vapid) return 0;
  const subs = await prisma.pushSubscription.findMany({ where: { userId: row.userId } });
  if (!subs.length) return 0;
  // Loaded only when there is something to send, so it costs nothing on other requests.
  const { sendNotification } = await import('web-push');
  const payload = JSON.stringify({ title: row.title, body: row.body.slice(0, 400), url: row.link ?? '/notifications', tag: row.dedupeKey ?? row.id });
  const results = await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { vapidDetails: vapid, TTL: 24 * 3600, timeout: 5000 });
        return true;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // The browser threw this subscription away.
        if (status === 404 || status === 410) await prisma.pushSubscription.deleteMany({ where: { id: s.id } });
        else console.error('Push failed:', status ?? (err as Error).message);
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}

export async function deliverPush(row: Notification, now = new Date()): Promise<PushOutcome> {
  if (!vapidDetails()) return 'skipped';
  const user = await prisma.user.findUnique({
    where: { id: row.userId },
    select: { timezone: true, notificationPrefs: true, _count: { select: { pushSubs: true } } },
  });
  if (!user?._count.pushSubs) return 'skipped';
  // The test button is a direct request: no preference, quiet hour or cap applies.
  if (row.type !== 'test') {
    const prefs = readPrefs(user.notificationPrefs);
    const group = groupOf(row.type);
    if (group && !prefs.groups[group]) return 'skipped';
    const until = quietUntil(now, user.timezone, prefs.quiet);
    if (until) {
      await prisma.notification.update({ where: { id: row.id }, data: { holdUntil: until } });
      return 'held';
    }
    if (!UNCAPPED_TYPES.includes(row.type)) {
      const today = await prisma.notification.count({ where: { userId: row.userId, pushedAt: { gte: startOfLocalDay(now, user.timezone) }, type: { notIn: UNCAPPED_TYPES } } });
      if (today >= DAILY_PUSH_CAP) return 'skipped';
    }
  }
  if (!(await sendToDevices(row))) return 'failed';
  await prisma.notification.update({ where: { id: row.id }, data: { pushedAt: now } });
  return 'sent';
}

/** Sends what quiet hours held back, once they are over. Safe to call often and in parallel. */
export async function flushHeldPushes(userId?: string, now = new Date()): Promise<void> {
  const held = await prisma.notification.findMany({ where: { ...(userId && { userId }), holdUntil: { lte: now }, pushedAt: null }, orderBy: { createdAt: 'asc' }, take: 200 });
  for (const row of held) {
    // Claimed first, so two runs never send the same one.
    const { count } = await prisma.notification.updateMany({ where: { id: row.id, holdUntil: { lte: now } }, data: { holdUntil: null } });
    // Already read in the app: no need to buzz about it.
    if (count && !row.readAt) await deliverPush({ ...row, holdUntil: null }, now).catch((err) => console.error('Held push failed:', err));
  }
}

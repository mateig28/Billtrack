import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { handle, parseOr400, rateLimit, z } from '../lib/http';
import { isPushEndpoint, isTimezone, prefsPatchSchema, readPrefs } from '../notifications/prefs';
import { deliverPush, flushHeldPushes, publicVapidKey } from '../notifications/push';
import { runReminders } from '../notifications/triggers';
import { tickBots } from '../social/bots';

const router = Router();
const MAX_DEVICES = 10;
const tooFast = 'Easy there. Try again in a minute.';

router.use(authenticate);

const unreadCount = (userId: string) => prisma.notification.count({ where: { userId, readAt: null } });

// Reminders for someone with the app open, at most every few minutes per server instance.
const CHECK_EVERY = 5 * 60_000;
const checked = new Map<string, number>();
async function checkReminders(userId: string): Promise<void> {
  if (Date.now() - (checked.get(userId) ?? 0) < CHECK_EVERY) return;
  if (checked.size > 5000) checked.clear();
  checked.set(userId, Date.now());
  await runReminders(new Date(), userId);
}

const timezoneField = z.string().max(64).refine(isTimezone, 'Unknown time zone');

// GET /api/notifications/poll?tz= — the bell calls this every few seconds while the app is visible
router.get(
  '/poll',
  rateLimit({ limit: 600, windowMs: 60_000, message: tooFast }),
  handle<AuthRequest>(async (req, res) => {
    const q = parseOr400(z.object({ tz: timezoneField.optional().catch(undefined) }), req.query, res);
    if (!q) return;
    const userId = req.user!.userId;
    if (q.tz) await prisma.user.updateMany({ where: { id: userId, OR: [{ timezone: null }, { timezone: { not: q.tz } }] }, data: { timezone: q.tz } });
    // Extras: none of them may break the badge.
    const quietly = (what: string, job: Promise<unknown>) => job.catch((err) => console.error(`${what} failed:`, err));
    await quietly('Bot tick', tickBots(userId));
    await quietly('Reminder check', checkReminders(userId));
    await quietly('Held pushes', flushHeldPushes(userId));
    res.json({ unread: await unreadCount(userId) });
  }),
);

// GET /api/notifications — the inbox, newest first
router.get(
  '/',
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const [items, unread] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
      }),
      unreadCount(userId),
    ]);
    res.json({ items, unread });
  }),
);

router.post(
  '/read-all',
  handle<AuthRequest>(async (req, res) => {
    await prisma.notification.updateMany({ where: { userId: req.user!.userId, readAt: null }, data: { readAt: new Date() } });
    res.json({ unread: 0 });
  }),
);

router.post(
  '/:id/read',
  handle<AuthRequest>(async (req, res) => {
    const userId = req.user!.userId;
    const where = { id: req.params.id, userId };
    const { count } = await prisma.notification.updateMany({ where: { ...where, readAt: null }, data: { readAt: new Date() } });
    if (!count && !(await prisma.notification.count({ where }))) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }
    res.json({ unread: await unreadCount(userId) });
  }),
);

async function settings(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { notificationPrefs: true, timezone: true, _count: { select: { pushSubs: true } } } });
  return { prefs: readPrefs(user.notificationPrefs), timezone: user.timezone, devices: user._count.pushSubs, publicKey: publicVapidKey() };
}

router.get(
  '/settings',
  handle<AuthRequest>(async (req, res) => {
    res.json(await settings(req.user!.userId));
  }),
);

router.put(
  '/settings',
  rateLimit({ limit: 60, windowMs: 60_000, message: tooFast }),
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(prefsPatchSchema.extend({ timezone: timezoneField.optional() }), req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { notificationPrefs: true } });
    const current = readPrefs(user.notificationPrefs);
    const prefs = { groups: { ...current.groups, ...body.groups }, quiet: { ...current.quiet, ...body.quiet } };
    await prisma.user.update({ where: { id: userId }, data: { notificationPrefs: prefs as unknown as Prisma.InputJsonValue, ...(body.timezone && { timezone: body.timezone }) } });
    res.json(await settings(userId));
  }),
);

const subscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint, 'That browser’s push service isn’t supported'),
  keys: z.object({ p256dh: z.string().regex(/^[\w+/=-]{80,120}$/, 'Bad push key'), auth: z.string().regex(/^[\w+/=-]{16,40}$/, 'Bad push key') }),
});

router.post(
  '/subscribe',
  rateLimit({ limit: 30, windowMs: 60_000, message: tooFast }),
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(subscriptionSchema, req.body, res);
    if (!body) return;
    const userId = req.user!.userId;
    const data = { userId, p256dh: body.keys.p256dh, auth: body.keys.auth };
    // One browser, one row: whoever is signed in on it now gets its pushes.
    await prisma.pushSubscription.upsert({ where: { endpoint: body.endpoint }, update: data, create: { ...data, endpoint: body.endpoint } });
    const extra = await prisma.pushSubscription.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, skip: MAX_DEVICES, select: { id: true } });
    if (extra.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: extra.map((e) => e.id) } } });
    res.status(201).json({ ok: true });
  }),
);

router.post(
  '/unsubscribe',
  handle<AuthRequest>(async (req, res) => {
    const body = parseOr400(z.object({ endpoint: z.string().max(1000) }), req.body, res);
    if (!body) return;
    await prisma.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: req.user!.userId } });
    res.json({ ok: true });
  }),
);

// POST /api/notifications/test — "Send me a test notification"
router.post(
  '/test',
  rateLimit({ limit: 5, windowMs: 60_000, message: 'That’s plenty of tests for one minute.' }),
  handle<AuthRequest>(async (req, res) => {
    const row = await prisma.notification.create({
      data: { userId: req.user!.userId, type: 'test', title: 'It works!', body: 'This is how Vireo taps you on the shoulder.', link: '/notifications' },
    });
    res.status(201).json({ push: await deliverPush(row) });
  }),
);

export default router;

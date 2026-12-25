// Friends, groups, splits, IOUs and settling up. Vireo records who owes what; it never moves money.
import { Router, type Response } from 'express';
import { generateNudge } from '../social/nudge';
import { prisma } from '../db';
import { authenticate, requireAdult, type AuthRequest } from '../middleware/auth';
import { handle, parseOr400, rateLimit, z } from '../lib/http';
import { amountField, dateField } from '../lib/fields';
import { notify } from '../notifications/notify';
import { runGroupBills } from '../social/bills';
import { tickBots } from '../social/bots';
import { isGuest } from '../social/constants';
import * as groups from '../social/groups';
import { acceptRequest, blockUser, ensureBuddy, ensureFriendCode, findByCode, findByHandle, sendFriendRequest, setHandle } from '../social/identity';
import { userLimit } from '../social/limits';
import { handleProblem, normaliseFriendCode, normaliseHandle, paymentLinksSchema, publicHandle, readPaymentLinks, suggestHandle } from '../social/rules';
import * as service from '../social/service';
import { SocialError } from '../social/service';
import * as views from '../social/views';
import { remaining } from '../engine/shared';

const router = Router();

const DAY = 86_400_000;
const inviteLimiter = rateLimit({ limit: 30, windowMs: 60_000, message: 'Too many invite checks. Try again in a minute.' });

// GET /api/social/invite/:code — public, so an invite link can say who it is from. Name and handle only.
router.get(
  '/invite/:code',
  inviteLimiter,
  handle(async (req, res) => {
    const code = normaliseFriendCode(String(req.params.code));
    const user = code ? await findByCode(code) : null;
    if (!user) {
      res.status(404).json({ error: 'That invite link doesn’t work any more. Ask for a fresh one.' });
      return;
    }
    res.json({ name: user.displayName || `@${publicHandle(user.handle) ?? 'a friend'}`, handle: publicHandle(user.handle), isDemo: user.isDemo });
  }),
);

router.use(authenticate);

type Handler = (userId: string, req: AuthRequest, res: Response) => Promise<unknown>;

/** Runs a route for the signed-in person. Mistakes they can fix come back with their message. */
const route = (fn: Handler) =>
  handle<AuthRequest>(async (req, res) => {
    try {
      const out = await fn(req.user!.userId, req, res);
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (err) {
      if (!(err instanceof SocialError)) throw err;
      res.status(err.status).json({ error: err.message });
    }
  });

/** Like `route`, for reads: test friends get to react first. */
const read = (fn: Handler) =>
  route(async (userId, req, res) => {
    await tickBots(userId).catch((err) => console.error('Test friends failed:', err));
    return fn(userId, req, res);
  });

/** Validates the body, answering 400 itself. */
const body = <T>(schema: z.ZodType<T>, fn: (userId: string, data: T, req: AuthRequest, res: Response) => Promise<unknown>) =>
  route(async (userId, req, res) => {
    const data = parseOr400(schema, req.body, res);
    return data === null ? undefined : fn(userId, data, req, res);
  });

const id = (req: AuthRequest, name = 'id') => String(req.params[name]);

const writes = userLimit({ limit: 120, windowMs: 10 * 60_000, message: 'That’s a lot at once. Give it a few minutes.' });
const lookups = userLimit({ limit: 20, windowMs: 3_600_000, message: 'Too many searches. Try again in an hour.' });
const requestsPerDay = userLimit({ limit: 30, windowMs: DAY, message: 'That’s enough friend requests for today.' });
const handleChecks = userLimit({ limit: 80, windowMs: 3_600_000, message: 'Too many tries. Take a short break.' });
const aiLimit = userLimit({ limit: 12, windowMs: 3_600_000, message: 'The writer needs a breather. Use a preset for now.' });

// --- Me: handle, friend code, payment links ----------------------------------

async function me(userId: string) {
  const code = await ensureFriendCode(userId);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { handle: true, displayName: true, paymentLinks: true, username: true } });
  return {
    id: userId,
    handle: publicHandle(user.handle),
    code,
    name: user.displayName,
    // Never the login username: it stays private.
    suggestion: suggestHandle(user.displayName ?? ''),
    paymentLinks: readPaymentLinks(user.paymentLinks),
  };
}

router.get('/me', route((userId) => me(userId)));

router.get(
  '/handle-check',
  handleChecks,
  route(async (userId, req) => {
    const wanted = normaliseHandle(String(req.query.handle ?? ''));
    const problem = handleProblem(wanted);
    if (problem) return { handle: wanted, available: false, reason: problem };
    const holder = await prisma.user.findUnique({ where: { handle: wanted }, select: { id: true } });
    const available = !holder || holder.id === userId;
    return { handle: wanted, available, reason: available ? null : 'That handle is taken' };
  }),
);

router.put(
  '/handle',
  handleChecks,
  body(z.object({ handle: z.string().max(40).transform(normaliseHandle) }), async (userId, data, _req, res) => {
    const problem = handleProblem(data.handle);
    if (problem) return void res.status(400).json({ error: problem, field: 'handle' });
    await setHandle(userId, data.handle);
    return me(userId);
  }),
);

router.post(
  '/code/regenerate',
  writes,
  route(async (userId) => {
    await ensureFriendCode(userId, true);
    return me(userId);
  }),
);

router.put(
  '/payment-links',
  writes,
  body(paymentLinksSchema, async (userId, data) => {
    await prisma.user.update({ where: { id: userId }, data: { paymentLinks: readPaymentLinks(data) } });
    return me(userId);
  }),
);

// --- Friends ------------------------------------------------------------------

router.get('/friends', read((userId) => views.friendsOverview(userId)));
router.get('/contacts', read((userId) => views.contacts(userId)));

router.post(
  '/requests',
  body(z.object({ handle: z.string().max(40).optional(), code: z.string().max(200).optional() }), async (userId, data, req, res) => {
    // Both limits apply to every try, found or not, so handles can't be fished for.
    for (const limit of [lookups, requestsPerDay]) if (!limit.take(req, res)) return;
    const code = data.code ? normaliseFriendCode(data.code) : null;
    const target = code ? await findByCode(code) : data.handle ? await findByHandle(userId, normaliseHandle(data.handle)) : null;
    if (!target) return void res.status(404).json({ error: data.code ? 'No one has that code. Check it with your friend.' : 'No one with that exact handle. Check the spelling.' });
    return sendFriendRequest(userId, target.id);
  }),
);

router.post(
  '/buddy',
  writes,
  route(async (userId) => sendFriendRequest(userId, (await ensureBuddy()).id)),
);

router.post('/requests/:id/accept', writes, route((userId, req) => acceptRequest(userId, id(req))));

router.post(
  '/requests/:id/decline',
  writes,
  route(async (userId, req) => {
    const { count } = await prisma.friendship.deleteMany({ where: { id: id(req), addresseeId: userId, status: 'pending' } });
    if (!count) throw new SocialError('That request is gone', 404);
  }),
);

router.delete(
  '/requests/:id',
  writes,
  route(async (userId, req) => {
    const { count } = await prisma.friendship.deleteMany({ where: { id: id(req), requesterId: userId, status: 'pending' } });
    if (!count) throw new SocialError('That request is gone', 404);
  }),
);

router.delete(
  '/friends/:userId',
  writes,
  route(async (userId, req) => {
    const { count } = await prisma.friendship.deleteMany({ where: { pairKey: service.pairKey(userId, id(req, 'userId')), status: 'accepted' } });
    if (!count) throw new SocialError('You aren’t friends', 404);
  }),
);

router.post('/friends/:userId/block', writes, route((userId, req) => blockUser(userId, id(req, 'userId'))));

router.delete(
  '/blocks/:userId',
  writes,
  route(async (userId, req) => {
    await prisma.friendship.deleteMany({ where: { pairKey: service.pairKey(userId, id(req, 'userId')), status: 'blocked', blockedById: userId } });
  }),
);

router.get('/people/:party', read((userId, req) => views.personProfile(userId, id(req, 'party'))));

// --- Guests -------------------------------------------------------------------

const guestName = z.string().trim().min(1, 'Give them a name').max(40, 'Keep the name under 40 characters');

router.post(
  '/guests',
  writes,
  body(z.object({ name: guestName }), async (userId, data) => {
    const guest = await groups.createGuest(userId, data.name);
    return { party: `g:${guest.id}`, name: guest.name, handle: null, isGuest: true, isBot: false };
  }),
);
router.delete('/guests/:party', writes, route((userId, req) => groups.deleteGuest(userId, id(req, 'party'))));
router.post('/guests/:party/link', writes, body(z.object({ userId: z.string().max(60) }), (userId, data, req) => groups.linkGuest(userId, id(req, 'party'), data.userId)));

// --- Groups -------------------------------------------------------------------

const party = z.string().min(1).max(60);
const groupShape = {
  name: z.string().trim().min(1, 'Name the group').max(40, 'Keep the name under 40 characters'),
  emoji: z.string().trim().min(1).max(8),
  type: z.enum(['flat', 'trip', 'friends', 'other']),
};

router.get('/groups', read((userId) => views.groupsList(userId)));
router.post(
  '/groups',
  writes,
  body(z.object({ ...groupShape, members: z.array(party).max(30) }), async (userId, data) => ({ id: (await groups.createGroup(userId, data)).id })),
);
router.get(
  '/groups/:id',
  read(async (userId, req) => {
    await views.myGroup(userId, id(req));
    await runGroupBills(new Date(), id(req));
    return views.groupView(userId, id(req));
  }),
);
router.patch('/groups/:id', writes, body(z.object(groupShape).partial(), (userId, data, req) => groups.updateGroup(userId, id(req), data)));
router.delete('/groups/:id', writes, route((userId, req) => groups.closeGroup(userId, id(req))));
router.post('/groups/:id/members', writes, body(z.object({ parties: z.array(party).min(1).max(30) }), (userId, data, req) => groups.addMembers(userId, id(req), data.parties)));
router.delete('/groups/:id/members/:party', writes, route((userId, req) => groups.removeMember(userId, id(req), id(req, 'party'), req.query.writeOff === '1')));

router.post(
  '/groups/:id/bills',
  writes,
  body(
    z.object({
      name: z.string().trim().min(1, 'Name the bill').max(60),
      amount: amountField().nullable(),
      categoryId: z.string().min(1, 'Pick a category'),
      dayOfMonth: z.number().int().min(1, 'Pick a day from 1 to 31').max(31, 'Pick a day from 1 to 31'),
      payer: party,
      parties: z.array(party).min(1, 'Pick who is in on it').max(30),
    }),
    async (userId, data, req) => {
      const bill = await groups.createBill(userId, id(req), data);
      // A bill due today shows up straight away.
      await runGroupBills(new Date(), id(req));
      return { id: bill.id };
    },
  ),
);
router.patch('/bills/:id', writes, body(z.object({ active: z.boolean() }), (userId, data, req) => groups.setBillActive(userId, id(req), data.active)));
router.delete('/bills/:id', writes, route((userId, req) => groups.deleteBill(userId, id(req))));

// --- Shared expenses ----------------------------------------------------------

const expenseSchema = z.object({
  payer: party,
  amount: amountField(),
  description: z.string().trim().min(1, 'What was it for?').max(80, 'Keep it under 80 characters'),
  categoryId: z.string().min(1, 'Pick a category'),
  date: dateField().optional(),
  groupId: z.string().max(60).nullish(),
  method: z.enum(['equal', 'exact', 'percent', 'shares', 'items']),
  parties: z.array(party).min(1, 'Pick who is in on it').max(30),
  values: z.record(z.string(), z.number().min(0).max(1e12)).optional(),
  items: z.array(z.object({ name: z.string().trim().min(1, 'Name each item').max(60), amount: amountField('Each item needs a price'), parties: z.array(party).min(1) })).max(60).optional(),
  note: z.string().trim().max(200, 'Keep the note under 200 characters').nullish(),
  sourceTxId: z.string().max(60).nullish(),
  /** The repeating bill whose figure this is. */
  billId: z.string().max(60).nullish(),
});

router.post(
  '/expenses',
  writes,
  body(expenseSchema, async (userId, { billId, ...data }) => {
    let dedupeKey: string | null = null;
    if (billId) {
      const bill = await prisma.groupBill.findFirst({ where: { id: billId, groupId: data.groupId ?? '' } });
      if (bill) dedupeKey = `bill:${bill.id}:${(data.date ?? new Date()).toISOString().slice(0, 10).slice(0, 7)}`;
      if (dedupeKey && (await prisma.sharedExpense.count({ where: { dedupeKey } }))) throw new SocialError('This month’s figure is already in', 409);
    }
    const expense = await service.createExpense(userId, { ...data, dedupeKey });
    return { id: expense.id };
  }),
);
router.get('/expenses/:id', read((userId, req) => views.expenseDetail(userId, id(req))));
router.put(
  '/expenses/:id',
  writes,
  body(expenseSchema, async (userId, { billId: _bill, ...data }, req) => {
    await service.updateExpense(userId, id(req), data);
    return { id: id(req) };
  }),
);
router.delete('/expenses/:id', writes, route((userId, req) => service.deleteExpense(userId, id(req))));
router.post(
  '/expenses/:id/respond',
  writes,
  body(z.object({ accept: z.boolean(), note: z.string().trim().max(200).optional() }), (userId, data, req) => service.respondToShare(userId, id(req), data.accept, data.note)),
);

// The transaction behind "Split this".
router.get(
  '/split-source/:txId',
  route(async (userId, req) => {
    const tx = await prisma.transaction.findFirst({ where: { id: id(req, 'txId'), userId, type: 'expense', isPending: false, sharedRef: null } });
    if (!tx) throw new SocialError('That transaction can’t be split', 404);
    return { id: tx.id, amount: tx.amount, categoryId: tx.categoryId, date: tx.date.toISOString().slice(0, 10), description: tx.merchant || tx.note || '' };
  }),
);

// --- IOUs ---------------------------------------------------------------------

const reminder = z.enum(['none', 'before', 'on', 'overdue']);

router.get('/debts', read((userId) => views.debtsList(userId)));
router.get('/debts/:id', read((userId, req) => views.debtDetail(userId, id(req))));

router.post(
  '/debts',
  writes,
  body(
    z.object({
      direction: z.enum(['i_owe', 'owes_me']),
      other: party,
      amount: amountField(),
      reason: z.string().trim().min(1, 'What is it for?').max(80, 'Keep it under 80 characters'),
      dueDate: dateField().nullish(),
      reminder: reminder.optional(),
      installments: z.number().int().min(1).max(12, 'Twelve parts is the most').optional(),
      moneyMoved: z.boolean().optional(),
    }),
    async (userId, data) => ({ id: (await service.createDebt(userId, data)).id }),
  ),
);

router.patch(
  '/debts/:id',
  writes,
  body(z.object({ amount: amountField().optional(), dueDate: dateField().nullish(), reminder: reminder.optional() }), async (userId, data, req) => {
    const debt = await prisma.debt.findFirst({ where: { id: id(req), OR: [{ creditor: userId }, { debtor: userId }] } });
    if (!debt) throw new SocialError('We couldn’t find that debt', 404);
    if (debt.createdById !== userId) throw new SocialError('Only the person who added it can change it', 403);
    if (data.amount !== undefined && (debt.expenseId || debt.paid > 0 || debt.installments)) throw new SocialError('The amount can’t change on this one. Add a new IOU instead.');
    if (data.dueDate !== undefined && debt.installments) throw new SocialError('Instalments keep their own dates');
    // A corrected amount answers a dispute.
    await prisma.debt.update({ where: { id: debt.id }, data: { ...data, ...(data.amount !== undefined && { disputeNote: null }) } });
  }),
);

router.post('/debts/:id/forgive', writes, route((userId, req) => service.forgiveDebt(userId, id(req))));
router.post('/debts/:id/dispute', writes, body(z.object({ note: z.string().trim().min(1, 'Say what’s off').max(200).nullable() }), (userId, data, req) => service.disputeDebt(userId, id(req), data.note)));
router.delete('/debts/:id', writes, route((userId, req) => service.deleteDebt(userId, id(req))));

const tone = z.enum(['friendly', 'funny', 'firm']);

async function nudgeable(userId: string, debtId: string) {
  const debt = await prisma.debt.findFirst({ where: { id: debtId, creditor: userId } });
  if (!debt || remaining(debt) <= 0) throw new SocialError('There’s nothing to nudge about', 404);
  return debt;
}

// A message written by AI in the chosen tone; the preset when AI is off or busy.
router.post(
  '/debts/:id/nudge-draft',
  requireAdult,
  aiLimit,
  body(z.object({ tone }), async (userId, data, req) => {
    const debt = await nudgeable(userId, id(req));
    return generateNudge(data.tone, remaining(debt), debt.currency, debt.reason);
  }),
);

router.post(
  '/debts/:id/nudge',
  writes,
  body(z.object({ message: z.string().trim().min(1, 'Write something first').max(240, 'Keep it under 240 characters') }), async (userId, data, req) => {
    const debt = await nudgeable(userId, id(req));
    if (isGuest(debt.debtor)) throw new SocialError('Guests aren’t on Vireo. Share the message with them instead.');
    const now = new Date();
    const { count } = await prisma.debt.updateMany({
      where: { id: debt.id, OR: [{ nudgedAt: null }, { nudgedAt: { lt: new Date(now.getTime() - DAY) } }] },
      data: { nudgedAt: now },
    });
    if (!count) throw new SocialError('One nudge a day. Let this one sink in.', 429);
    const name = (await service.partyInfo([userId])).get(userId)?.name ?? 'A friend';
    await notify(debt.debtor, 'nudge', { title: `${name} nudged you`, body: data.message, link: `/friends?tab=debts&debt=${debt.id}`, dedupeKey: `nudge:${debt.id}:${now.toISOString().slice(0, 13)}` });
  }),
);

// --- Settling up ----------------------------------------------------------------

router.post(
  '/payments',
  writes,
  body(
    z.object({
      with: party,
      direction: z.enum(['i_paid', 'they_paid']),
      amount: amountField(),
      method: z.enum(['cash', 'bank', 'revolut', 'paypal', 'other']).optional(),
      note: z.string().trim().max(200).nullish(),
      groupId: z.string().max(60).nullish(),
      debtId: z.string().max(60).optional(),
    }),
    async (userId, data) => {
      if (data.groupId) await views.myGroup(userId, data.groupId);
      const [from, to] = data.direction === 'i_paid' ? [userId, data.with] : [data.with, userId];
      const payment = await service.recordPayment(userId, { from, to, amount: data.amount, method: data.method, note: data.note, groupId: data.groupId, debtId: data.debtId });
      return { id: payment.id, status: payment.status };
    },
  ),
);
router.post('/payments/:id/confirm', writes, route(async (userId, req) => void (await service.confirmPayment(userId, id(req)))));
router.post('/payments/:id/reject', writes, route((userId, req) => service.rejectPayment(userId, id(req))));

// --- Feed, badge, Home ----------------------------------------------------------

router.get(
  '/feed',
  read(async (userId, req) => {
    const filter = String(req.query.filter ?? 'all');
    const [actions, items] = await Promise.all([views.actionItems(userId), filter === 'action' ? [] : views.feedItems(userId)]);
    return { actions, items: filter === 'groups' ? items.filter((i) => i.groupId) : items };
  }),
);
router.get('/badge', read(async (userId) => ({ count: (await views.actionItems(userId)).length })));
router.get('/home', read((userId) => views.homeSummary(userId)));

export default router;

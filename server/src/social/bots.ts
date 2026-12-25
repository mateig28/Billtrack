// The test friends' brain. Serverless has no timers, so they "react" when your data is next read:
// anything older than a few seconds gets an answer. Safe to call often.
import { prisma } from '../db';
import { remaining } from '../engine/shared';
import { notify } from '../notifications/notify';
import { acceptRequest } from './identity';
import { botDelayMs, botDisputes, botRepayment, BUDDY_HANDLE, DISPUTE_LINES, hashOf } from './rules';
import { confirmPayment, recordPayment, respondToShare } from './service';

export async function tickBots(userId: string, now = new Date()): Promise<void> {
  const bots = await prisma.user.findMany({
    where: { isBot: true, OR: [{ demoOwnerId: userId }, { handle: BUDDY_HANDLE }] },
    select: { id: true, displayName: true, handle: true, botPersona: true },
  });
  if (!bots.length) return;
  const byId = new Map(bots.map((b) => [b.id, b]));
  const ids = [...byId.keys()];
  const due = (since: Date, key: string, min: number, max: number) => now.getTime() - since.getTime() >= botDelayMs(key, min, max);
  // One bad item (say, a split edited in the middle) must not stop the others.
  const attempt = async (job: () => Promise<unknown>) => {
    try {
      await job();
    } catch (err) {
      console.error('Test friend hiccup:', err);
    }
  };

  const [requests, shares, debts, payments] = await Promise.all([
    prisma.friendship.findMany({ where: { status: 'pending', requesterId: userId, addresseeId: { in: ids } } }),
    prisma.expenseShare.findMany({ where: { status: 'pending', party: { in: ids }, expense: { creatorId: userId } }, include: { expense: true } }),
    prisma.debt.findMany({ where: { creditor: userId, debtor: { in: ids }, nudgedAt: { not: null }, disputeNote: null } }),
    prisma.payment.findMany({ where: { status: 'pending', fromParty: userId, toParty: { in: ids } } }),
  ]);

  for (const r of requests) if (due(r.createdAt, r.id, 2, 6)) await attempt(() => acceptRequest(r.addresseeId, r.id));

  for (const s of shares) {
    const e = s.expense;
    if (!due(e.updatedAt, s.id, 2, 6)) continue;
    // An edit settles the argument, so only an untouched, hand-added split can be questioned.
    const untouched = e.updatedAt.getTime() - e.createdAt.getTime() < 2000 && !e.dedupeKey;
    const dispute = untouched && byId.get(s.party)!.handle !== BUDDY_HANDLE && botDisputes(e.id, s.party);
    await attempt(() => respondToShare(s.party, e.id, !dispute, dispute ? DISPUTE_LINES[hashOf(s.id) % DISPUTE_LINES.length] : undefined));
  }

  for (const p of payments) if (due(p.createdAt, p.id, 3, 7)) await attempt(() => confirmPayment(p.toParty, p.id));

  for (const d of debts) {
    const left = remaining(d);
    if (left <= 0 || !due(d.nudgedAt!, d.id, 5, 10)) continue;
    await attempt(async () => {
      const answered = await prisma.payment.count({ where: { fromParty: d.debtor, toParty: userId, OR: [{ status: 'pending' }, { createdAt: { gte: d.nudgedAt! } }] } });
      if (answered) return;
      // Two reads at once must not both pay: whoever moves updatedAt first wins.
      const claim = await prisma.debt.updateMany({ where: { id: d.id, updatedAt: d.updatedAt }, data: { updatedAt: now } });
      if (!claim.count) return;
      const bot = byId.get(d.debtor)!;
      const { amount, line } = botRepayment(bot.botPersona, left, `${d.id}:${d.nudgedAt!.getTime()}`);
      await recordPayment(bot.id, { from: bot.id, to: userId, amount, method: 'revolut', debtId: d.id, groupId: null });
      await notify(userId, 'nudge', { title: `${bot.displayName} replied`, body: `“${line}”`, link: '/friends?tab=feed&filter=action', dedupeKey: `botreply:${d.id}:${d.nudgedAt!.getTime()}` });
    });
  }
}

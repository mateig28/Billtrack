// Repeating group bills: rent, internet, the electricity nobody remembers until it's due.
import { prisma } from '../db';
import { todayUtcNoon } from '../lib/dates';
import { isUniqueViolation } from '../lib/users';
import { notify } from '../notifications/notify';
import { isGuest } from './constants';
import { nextBillDate } from './rules';
import { createExpense, SocialError } from './service';

/** Creates the shared expense (or the reminder) for every bill that is due. Once per bill per month. */
export async function runGroupBills(now = new Date(), groupId?: string): Promise<void> {
  // A bill is due for the whole of its day, not from noon.
  const today = todayUtcNoon(now);
  const bills = await prisma.groupBill.findMany({
    where: { active: true, nextDate: { lte: today }, ...(groupId && { groupId }) },
    include: { group: { include: { members: { where: { leftAt: null } } } } },
    take: 200,
  });
  for (const bill of bills) {
    const members = new Set(bill.group.members.map((m) => m.party));
    const parties = (bill.parties as string[]).filter((p) => members.has(p));
    let date = bill.nextDate;
    // Catch up at most a year, one month at a time.
    for (let i = 0; i < 12 && date <= today; i++) {
      const month = date.toISOString().slice(0, 7);
      const key = `bill:${bill.id}:${month}`;
      if (bill.group.closedAt || !members.has(bill.payer) || !parties.length) break;
      try {
        if (bill.amount) {
          await createExpense(bill.creatorId, { payer: bill.payer, amount: bill.amount, description: bill.name, categoryId: bill.categoryId, groupId: bill.groupId, method: 'equal', parties, date, dedupeKey: key });
        } else {
          const who = isGuest(bill.payer) ? bill.creatorId : bill.payer;
          await notify(who, 'bill_due', { title: `Add this month’s ${bill.name}`, body: `${bill.group.name} is waiting for the number.`, link: `/friends?group=${bill.groupId}&split=new&bill=${bill.id}`, dedupeKey: key });
        }
      } catch (err) {
        if (err instanceof SocialError) {
          console.warn(`Group bill ${bill.id} skipped: ${err.message}`);
        } else if (!isUniqueViolation(err)) throw err;
      }
      date = nextBillDate(date, bill.dayOfMonth);
    }
    if (date > bill.nextDate) await prisma.groupBill.updateMany({ where: { id: bill.id, nextDate: bill.nextDate }, data: { nextDate: date } });
  }
}

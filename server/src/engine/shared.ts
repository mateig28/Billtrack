// The rules for money shared between people. Pure functions, no database.
//
// How it shows up in someone's own numbers (see social/ledger.ts):
//   - "expense" rows hold only the person's own share, so spending, budgets and reports stay true.
//   - "transfer_out" / "transfer_in" rows move the rest of the cash (friends' shares, loans, settlements).
//     They change the balance and nothing else: every spending or income figure ignores them.
//   - A share counts as spending on the day of the split, not the day it is paid back.
import { round2 } from './math';

export const toCents = (n: number) => Math.round(n * 100);
const fromCents = (c: number) => c / 100;

export type SplitMethod = 'equal' | 'exact' | 'percent' | 'shares' | 'items';

export interface SplitInput {
  method: SplitMethod;
  total: number;
  /** Everyone sharing the bill, payer included when they take a share. */
  parties: string[];
  payer: string;
  /** exact: amounts · percent: percentages · shares: weights. Keyed by party. */
  values?: Record<string, number>;
  /** items: each line and who had it. Whatever the lines don't cover (tax, tip, discount) is spread in proportion. */
  items?: { name: string; amount: number; parties: string[] }[];
}

export class SplitError extends Error {}

/**
 * Cents out of `total` in proportion to `weights`. Leftover cents go one each to the largest remainders;
 * ties go to the payer first, then in the order the parties were listed.
 */
function proportional(total: number, parties: string[], weights: number[], payer: string): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) throw new SplitError('Give at least one person a share');
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map((r) => Math.floor(r + 1e-9));
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = parties
    .map((p, i) => ({ i, rest: raw[i] - out[i], payer: p === payer ? 1 : 0, w: weights[i] }))
    .filter((o) => o.w > 0)
    .sort((a, b) => b.rest - a.rest || b.payer - a.payer || a.i - b.i);
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length].i] += 1;
  return out;
}

/** What each party owes of the bill. Always adds up to the total, to the cent. */
export function splitAmount({ method, total, parties, payer, values = {}, items = [] }: SplitInput): Record<string, number> {
  const cents = toCents(total);
  if (cents <= 0) throw new SplitError('Amount must be a positive number');
  if (!parties.length || new Set(parties).size !== parties.length) throw new SplitError('Pick who is in on it');
  const value = (p: string) => Math.max(0, values[p] ?? 0);
  let out: number[];
  if (method === 'equal') out = proportional(cents, parties, parties.map(() => 1), payer);
  else if (method === 'shares') out = proportional(cents, parties, parties.map(value), payer);
  else if (method === 'percent') {
    if (Math.abs(parties.reduce((s, p) => s + value(p), 0) - 100) > 0.01) throw new SplitError('The percentages need to add up to 100');
    out = proportional(cents, parties, parties.map(value), payer);
  } else if (method === 'exact') {
    out = parties.map((p) => toCents(value(p)));
    if (out.reduce((a, b) => a + b, 0) !== cents) throw new SplitError('The amounts need to add up to the total');
  } else {
    const had = parties.map(() => 0);
    for (const item of items) {
      const who = item.parties.filter((p) => parties.includes(p));
      if (!who.length) throw new SplitError(`Who had "${item.name}"?`);
      const each = proportional(toCents(item.amount), who, who.map(() => 1), payer);
      who.forEach((p, i) => (had[parties.indexOf(p)] += each[i]));
    }
    if (had.reduce((a, b) => a + b, 0) <= 0) throw new SplitError('Add at least one item');
    out = proportional(cents, parties, had, payer);
  }
  return Object.fromEntries(parties.map((p, i) => [p, fromCents(out[i])]));
}

export interface DebtLike {
  creditor: string;
  debtor: string;
  amount: number;
  paid: number;
  forgiven: number;
  dueDate?: Date | null;
  disputeNote?: string | null;
  installments?: unknown;
}

export const remaining = (d: Pick<DebtLike, 'amount' | 'paid' | 'forgiven'>) => fromCents(Math.max(0, toCents(d.amount) - toCents(d.paid) - toCents(d.forgiven)));

export interface Installment {
  amount: number;
  dueDate: string;
}

export function readInstallments(raw: unknown): Installment[] {
  return Array.isArray(raw) ? (raw as Installment[]).filter((i) => i && typeof i.amount === 'number' && typeof i.dueDate === 'string') : [];
}

/** `count` dated parts that add up to the amount, a month apart from `first`. */
export function planInstallments(amount: number, count: number, first: Date): Installment[] {
  const parts = proportional(toCents(amount), Array.from({ length: count }, (_, i) => String(i)), Array.from({ length: count }, () => 1), '0');
  return parts.map((c, i) => {
    const y = first.getUTCFullYear();
    const m = first.getUTCMonth() + i;
    const day = Math.min(first.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate());
    return { amount: fromCents(c), dueDate: new Date(Date.UTC(y, m, day, 12)).toISOString().slice(0, 10) };
  });
}

/** The next date something is owed and how much of it is still open, or null when nothing has a date. */
export function nextDue(d: DebtLike): { date: string; amount: number } | null {
  const left = toCents(remaining(d));
  if (left <= 0) return null;
  const parts = readInstallments(d.installments);
  if (!parts.length) return d.dueDate ? { date: d.dueDate.toISOString().slice(0, 10), amount: fromCents(left) } : null;
  let covered = toCents(d.paid) + toCents(d.forgiven);
  for (const part of parts) {
    const c = toCents(part.amount);
    if (covered >= c) covered -= c;
    else return { date: part.dueDate, amount: fromCents(Math.min(left, c - covered)) };
  }
  return null;
}

export type DebtStatus = 'open' | 'partial' | 'paid' | 'overdue' | 'disputed' | 'forgiven';

export function debtStatus(d: DebtLike, now = new Date()): DebtStatus {
  if (remaining(d) <= 0) return d.forgiven > 0 ? 'forgiven' : 'paid';
  if (d.disputeNote) return 'disputed';
  const due = nextDue(d);
  if (due && due.date < now.toISOString().slice(0, 10)) return 'overdue';
  return d.paid > 0 ? 'partial' : 'open';
}

/** Net between `me` and every counterpart. Positive: they owe me. */
export function netByParty(debts: DebtLike[], me: string): Record<string, number> {
  const net: Record<string, number> = {};
  for (const d of debts) {
    const other = d.creditor === me ? d.debtor : d.debtor === me ? d.creditor : null;
    if (!other) continue;
    net[other] = (net[other] ?? 0) + (d.creditor === me ? 1 : -1) * toCents(remaining(d));
  }
  return Object.fromEntries(Object.entries(net).map(([k, v]) => [k, fromCents(v)]));
}

/** Where each person stands inside a set of debts. Positive: they are owed money. */
export function standings(debts: DebtLike[]): Record<string, number> {
  const net: Record<string, number> = {};
  for (const d of debts) {
    const c = toCents(remaining(d));
    net[d.creditor] = (net[d.creditor] ?? 0) + c;
    net[d.debtor] = (net[d.debtor] ?? 0) - c;
  }
  return Object.fromEntries(Object.entries(net).map(([k, v]) => [k, fromCents(v)]));
}

/** Few payments that settle everyone: the biggest debtor pays the biggest creditor, repeat. */
export function simplifyDebts(net: Record<string, number>): { from: string; to: string; amount: number }[] {
  const side = (sign: 1 | -1) =>
    Object.entries(net)
      .map(([party, v]) => ({ party, c: toCents(v) * sign }))
      .filter((x) => x.c > 0);
  const creditors = side(1);
  const debtors = side(-1);
  const out: { from: string; to: string; amount: number }[] = [];
  const biggest = (list: { party: string; c: number }[]) => list.sort((a, b) => b.c - a.c || a.party.localeCompare(b.party))[0];
  while (creditors.some((x) => x.c > 0) && debtors.some((x) => x.c > 0)) {
    const to = biggest(creditors);
    const from = biggest(debtors);
    const c = Math.min(to.c, from.c);
    out.push({ from: from.party, to: to.party, amount: fromCents(c) });
    to.c -= c;
    from.c -= c;
  }
  return out;
}

export interface Allocation {
  debtId: string;
  amount: number;
}

type OpenDebt = DebtLike & { id: string; createdAt: Date };

/**
 * Which debts a payment from `from` to `to` closes: the oldest due first. Paying the full net amount
 * also cancels out what runs the other way, so both sides end at zero.
 */
export function allocatePayment(debts: OpenDebt[], from: string, to: string, amount: number): Allocation[] {
  const open = (debtor: string, creditor: string) =>
    debts
      .filter((d) => d.debtor === debtor && d.creditor === creditor && !d.disputeNote && remaining(d) > 0)
      .sort((a, b) => (a.dueDate?.getTime() ?? Infinity) - (b.dueDate?.getTime() ?? Infinity) || a.createdAt.getTime() - b.createdAt.getTime());
  const owed = open(from, to);
  const back = open(to, from);
  const total = (list: OpenDebt[]) => list.reduce((s, d) => s + toCents(remaining(d)), 0);
  const cents = toCents(amount);
  const net = total(owed) - total(back);
  if (cents <= 0 || cents > total(owed)) throw new SplitError('That is more than is owed');
  const full = cents === net;
  const out: Allocation[] = [];
  if (full) for (const d of back) out.push({ debtId: d.id, amount: remaining(d) });
  let left = full ? total(owed) : cents;
  for (const d of owed) {
    const c = Math.min(left, toCents(remaining(d)));
    if (c <= 0) break;
    out.push({ debtId: d.id, amount: fromCents(c) });
    left -= c;
  }
  return out;
}

export const sumAmounts = (list: { amount: number }[]) => round2(list.reduce((s, x) => s + x.amount, 0));

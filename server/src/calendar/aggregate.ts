// The money calendar, day by day. Pure functions, no database.
// Money in and out counts income and expense only; transfers are listed and never counted.
import { readInstallments, remaining } from '../engine/shared';
import { round2 } from '../engine/math';
import { addDays, utcNoon } from '../lib/dates';

export type Marker = 'income' | 'expense' | 'bill' | 'debt' | 'payday' | 'challenge' | 'autosave';
export type ItemStatus = 'done' | 'planned' | 'expected' | 'due' | 'overdue';

export interface CalendarItem {
  id: string;
  marker: Marker | null;
  title: string;
  detail?: string;
  amount?: number;
  currency?: string;
  /** Which way the money goes for this person; "none" moves it between their own pots. */
  flow: 'in' | 'out' | 'none';
  status: ItemStatus;
  link?: string;
}

export interface CalendarDay {
  date: string;
  items: CalendarItem[];
  markers: Marker[];
  /** Income minus spending: what happened, or for days ahead what is expected. */
  net: number;
  spend: number;
  /** 0–4, spending compared with the other days shown. */
  heat: number;
  /** Forecast balance at the end of the day; today and later only. */
  balance?: number;
  alert?: 'low' | 'negative';
}

export interface TxnInput {
  id: string;
  type: string;
  amount: number;
  date: Date;
  title: string;
  isPending: boolean;
  recurring: boolean;
  shared: boolean;
  currency?: string;
}

export interface ExpectedInput {
  ruleId: string;
  type: string;
  title: string;
  amount: number;
  date: Date;
}

export interface DebtInput {
  id: string;
  owedToMe: boolean;
  name: string;
  reason: string;
  amount: number;
  paid: number;
  forgiven: number;
  dueDate: Date | null;
  installments: unknown;
  currency: string;
}

export interface ChallengeInput {
  id: string;
  title: string;
  startDate: Date;
  endDate: Date;
}

export interface SaveInput {
  id: string;
  title: string;
  amount: number;
  date: Date;
  done: boolean;
}

export interface CalendarInput {
  from: Date;
  to: Date;
  today: Date;
  transactions: TxnInput[];
  expected: ExpectedInput[];
  debts: DebtInput[];
  challenges: ChallengeInput[];
  saves: SaveInput[];
  balances: Map<string, number>;
  /** A forecast balance under this is "low". */
  buffer: number;
  payday: number | null;
}

export const keyOf = (d: Date) => d.toISOString().slice(0, 10);

/** The parts of a debt still open, each with its own date. */
export function openDues(d: Pick<DebtInput, 'amount' | 'paid' | 'forgiven' | 'dueDate' | 'installments'>): { date: string; amount: number; part?: string }[] {
  const left = Math.round(remaining(d) * 100);
  if (left <= 0) return [];
  const parts = readInstallments(d.installments);
  if (!parts.length) return d.dueDate ? [{ date: keyOf(d.dueDate), amount: left / 100 }] : [];
  let covered = Math.round((d.paid + d.forgiven) * 100);
  let open = left;
  const out: { date: string; amount: number; part?: string }[] = [];
  parts.forEach((p, i) => {
    const cents = Math.round(p.amount * 100);
    const skip = Math.min(covered, cents);
    covered -= skip;
    const due = Math.min(cents - skip, open);
    if (due <= 0) return;
    open -= due;
    out.push({ date: p.dueDate.slice(0, 10), amount: due / 100, part: `part ${i + 1} of ${parts.length}` });
  });
  return out;
}

/** 1–4 against the 90th percentile of the spending days, so one huge day doesn't wash out the rest. */
export function heatLevels(spends: number[]): number[] {
  const spent = spends.filter((s) => s > 0).sort((a, b) => a - b);
  if (!spent.length) return spends.map(() => 0);
  const top = spent[Math.floor((spent.length - 1) * 0.9)];
  return spends.map((s) => (s > 0 ? Math.min(4, Math.max(1, Math.ceil((s / top) * 4))) : 0));
}

const dayNumber = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;

export function buildDays(input: CalendarInput): CalendarDay[] {
  const today = keyOf(input.today);
  const byDay = new Map<string, { items: CalendarItem[]; in: number; out: number }>();
  const days: string[] = [];
  for (let d = input.from; d <= input.to; d = addDays(d, 1)) {
    days.push(keyOf(d));
    byDay.set(keyOf(d), { items: [], in: 0, out: 0 });
  }

  const count = (key: string, type: string, amount: number) => {
    const day = byDay.get(key)!;
    if (type === 'income') day.in += amount;
    else if (type === 'expense') day.out += amount;
  };

  for (const t of input.transactions) {
    const key = keyOf(t.date);
    const day = byDay.get(key);
    if (!day) continue;
    const transfer = t.type === 'transfer_in' || t.type === 'transfer_out';
    const flow = t.type === 'income' || t.type === 'transfer_in' ? 'in' : 'out';
    day.items.push({
      id: `txn:${t.id}`,
      marker: transfer ? null : t.type === 'income' ? 'income' : t.recurring ? 'bill' : 'expense',
      title: t.title,
      ...(transfer && { detail: 'Transfer · not counted as income or spending' }),
      amount: t.amount,
      currency: t.currency,
      flow,
      status: t.isPending ? 'planned' : 'done',
      link: t.shared ? '/friends' : `/activity?month=${key.slice(0, 7)}`,
    });
    // A plan whose day has passed without being ticked off hasn't happened.
    if (!t.isPending || key >= today) count(key, t.type, t.amount);
  }

  for (const e of input.expected) {
    const key = keyOf(e.date);
    const day = byDay.get(key);
    if (!day) continue;
    day.items.push({
      id: `rule:${e.ruleId}:${key}`,
      marker: e.type === 'income' ? 'income' : 'bill',
      title: e.title,
      detail: 'Repeats',
      amount: e.amount,
      flow: e.type === 'income' ? 'in' : 'out',
      status: 'expected',
      link: '/activity?tab=recurring',
    });
    count(key, e.type, e.amount);
  }

  for (const d of input.debts) {
    for (const due of openDues(d)) {
      const day = byDay.get(due.date);
      if (!day) continue;
      day.items.push({
        id: `debt:${d.id}:${due.date}`,
        marker: 'debt',
        title: d.owedToMe ? `${d.name} owes you` : `You owe ${d.name}`,
        detail: [d.reason, due.part].filter(Boolean).join(' · '),
        amount: due.amount,
        currency: d.currency,
        flow: d.owedToMe ? 'in' : 'out',
        status: due.date < today ? 'overdue' : 'due',
        link: '/friends?tab=debts',
      });
    }
  }

  for (const c of input.challenges) {
    const start = keyOf(c.startDate);
    const end = keyOf(c.endDate);
    const length = dayNumber(utcNoon(c.startDate.getUTCFullYear(), c.startDate.getUTCMonth(), c.startDate.getUTCDate()), utcNoon(c.endDate.getUTCFullYear(), c.endDate.getUTCMonth(), c.endDate.getUTCDate()));
    for (const key of days) {
      if (key < start || key > end) continue;
      const n = dayNumber(new Date(`${start}T12:00:00Z`), new Date(`${key}T12:00:00Z`));
      byDay.get(key)!.items.push({
        id: `challenge:${c.id}:${key}`,
        marker: 'challenge',
        title: c.title,
        detail: key === end ? 'Challenge ends' : `Day ${n} of ${length}`,
        flow: 'none',
        status: key < today ? 'done' : 'due',
        link: '/goals?tab=challenges',
      });
    }
  }

  for (const s of input.saves) {
    const key = keyOf(s.date);
    const day = byDay.get(key);
    if (!day) continue;
    day.items.push({
      id: `save:${s.id}:${key}`,
      marker: 'autosave',
      title: s.title,
      detail: s.done ? 'Set aside automatically' : 'Auto-save planned',
      amount: s.amount,
      flow: 'none',
      status: s.done ? 'done' : 'expected',
      link: '/goals?tab=autosave',
    });
  }

  if (input.payday) {
    for (const key of days) {
      const [y, m, d] = key.split('-').map(Number);
      if (utcNoon(y, m - 1, input.payday).getUTCDate() !== d) continue;
      const day = byDay.get(key)!;
      // A payday that has passed only counts if money actually arrived.
      if (key < today && day.in <= 0) continue;
      day.items.unshift({ id: `payday:${key}`, marker: 'payday', title: 'Payday', flow: 'none', status: key < today ? 'done' : 'expected' });
    }
  }

  const heat = heatLevels(days.map((key) => byDay.get(key)!.out));
  return days.map((key, i) => {
    const day = byDay.get(key)!;
    const balance = key >= today ? input.balances.get(key) : undefined;
    const alert = balance === undefined ? undefined : balance < 0 ? 'negative' : balance < input.buffer ? 'low' : undefined;
    return {
      date: key,
      items: day.items,
      markers: [...new Set(day.items.flatMap((x) => (x.marker ? [x.marker] : [])))],
      net: round2(day.in - day.out),
      spend: round2(day.out),
      heat: heat[i],
      ...(balance !== undefined && { balance }),
      ...(alert && { alert }),
    };
  });
}

// Shapes of /api/social and the small hooks that read and change it.
import { useCallback, useEffect, useRef, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import type { DebtStatus, Installment, SplitMethod } from './shared';

export interface Person {
  party: string;
  name: string;
  handle: string | null;
  isGuest: boolean;
  isBot: boolean;
}
export type Balance = Person & { net: number };

export interface Me {
  id: string;
  handle: string | null;
  code: string;
  name: string | null;
  suggestion: string;
  paymentLinks: PaymentLinks;
}
export interface PaymentLinks {
  revolut?: string;
  paypal?: string;
  iban?: string;
}

export interface Friends {
  friends: Balance[];
  guests: Balance[];
  others: Balance[];
  incoming: (Person & { id: string })[];
  outgoing: (Person & { id: string })[];
  blocked: Person[];
  owedToYou: number;
  youOwe: number;
  empty: boolean;
}

export interface Debt {
  id: string;
  direction: 'i_owe' | 'owes_me';
  other: Person;
  amount: number;
  paid: number;
  forgiven: number;
  left: number;
  currency: string;
  reason: string;
  dueDate: string | null;
  next: { date: string; amount: number } | null;
  status: DebtStatus;
  reminder: 'none' | 'before' | 'on' | 'overdue';
  installments: Installment[];
  expenseId: string | null;
  groupId: string | null;
  disputeNote: string | null;
  nudgedAt: string | null;
  mine: boolean;
}
export type DebtDetail = Debt & { timeline: { at: string; text: string; amount?: number; state?: string }[] };

export interface Action {
  kind: 'request' | 'share' | 'payment' | 'dispute' | 'due' | 'overdue';
  id: string;
  person: Person;
  title: string;
  amount?: number;
  currency?: string;
  date?: string;
  link: string;
}
export interface FeedEntry {
  id: string;
  kind: 'expense' | 'payment' | 'debt' | 'nudge' | 'challenge';
  at: string;
  title: string;
  detail: string;
  amount?: number;
  currency?: string;
  link: string;
}
export interface Feed {
  actions: Action[];
  items: FeedEntry[];
}

export interface Profile {
  person: Person;
  isFriend: boolean;
  net: number;
  links: PaymentLinks;
  groups: { id: string; name: string; emoji: string }[];
  debts: Debt[];
  activity: FeedEntry[];
  challenges: { id: string; title: string }[];
}

export interface GroupSummary {
  id: string;
  name: string;
  emoji: string;
  type: string;
  closed: boolean;
  members: number;
  net: number;
  settled: boolean;
}

export interface GroupBill {
  id: string;
  name: string;
  amount: number | null;
  categoryId: string;
  dayOfMonth: number;
  nextDate: string;
  payer: Person;
  parties: string[];
  active: boolean;
  canEdit: boolean;
}

export interface Group {
  id: string;
  name: string;
  emoji: string;
  type: string;
  closed: boolean;
  isAdmin: boolean;
  members: (Person & { net: number; isMe: boolean; isOwner: boolean })[];
  transfers: { from: Person; to: Person; amount: number }[];
  expenses: { id: string; description: string; amount: number; currency: string; date: string; payer: Person; myShare: number; category: { name: string; icon: string | null; color: string | null } | null }[];
  stats: { total: number; mine: number; count: number; byCategory: { name: string; total: number }[]; byMonth: { month: string; total: number }[] };
  bills: GroupBill[];
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  currency: string;
  date: string;
  method: SplitMethod;
  note: string | null;
  items: { name: string; amount: number; parties: string[] }[] | null;
  category: { id: string; name: string; icon: string | null; color: string | null } | null;
  group: { id: string; name: string; emoji: string } | null;
  payer: Person;
  creator: Person;
  shares: (Person & { amount: number; status: 'pending' | 'accepted' | 'disputed'; disputeNote: string | null })[];
  myStatus: 'pending' | 'accepted' | 'disputed' | null;
  canRespond: boolean;
  canEdit: boolean;
  canDelete: boolean;
  locked: boolean;
  fromTransaction: boolean;
}

export type Contact = Person & { currency: string | null };

/** Test friends and bills react a few seconds after you look, so open screens check again now and then. */
export const LIVE_MS = 8000;

/**
 * GET `url` (pass null to wait). Reloads when data changes anywhere, and every `poll` ms while the tab is visible.
 */
export function useLoad<T>(url: string | null, poll?: number) {
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string | null }>({ url: null, data: null, error: null });
  const latest = useRef(0);
  const reload = useCallback(() => {
    if (!url) return;
    const id = ++latest.current;
    api
      .get<T>(url.replace(/^\/api/, ''))
      .then(({ data }) => id === latest.current && setState({ url, data, error: null }))
      // A failed refresh keeps what is on screen.
      .catch((err) => id === latest.current && setState((s) => ({ url, data: s.url === url ? s.data : null, error: apiErrorMessage(err) })));
  }, [url]);

  useEffect(() => {
    reload();
    window.addEventListener(DATA_CHANGED_EVENT, reload);
    const timer = poll ? window.setInterval(() => document.visibilityState === 'visible' && reload(), poll) : undefined;
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, reload);
      window.clearInterval(timer);
    };
  }, [reload, poll]);

  const fresh = state.url === url;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, reload };
}

export const changed = () => window.dispatchEvent(new Event(DATA_CHANGED_EVENT));

/** Runs one change at a time, toasting the outcome and refreshing every list. Resolves true when it worked. */
export function useAction() {
  const { showToast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async (key: string, work: () => Promise<unknown>, done?: string): Promise<boolean> => {
      setBusy(key);
      try {
        await work();
        if (done) showToast(done);
        changed();
        return true;
      } catch (err) {
        showToast(apiErrorMessage(err), 'error');
        return false;
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );
  return { busy, run };
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The phone's share sheet, or the clipboard where there isn't one. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'shared';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

export const inviteLink = (code: string) => `${window.location.origin}/add/${code}`;

import { parseAmount } from '@/lib/amount';

export type VoiceKind = 'expense' | 'income' | 'split' | 'iou';
type PartyRef = { party: string } | { guestName: string };

export interface VoicePerson {
  party: string;
  name: string;
  handle: string | null;
  isGuest: boolean;
}

export interface VoiceCategory {
  id: string;
  name: string;
  type: string;
}

interface ServerItem {
  kind: VoiceKind;
  amount: number | null;
  description: string;
  categoryId: string | null;
  date: string;
  paymentMethod: 'card' | 'cash';
  people: { said: string; status: 'matched' | 'ambiguous' | 'unknown'; ref: PartyRef | null; candidates: string[] }[];
  payer: 'me' | number;
  includeMe: boolean;
  direction: 'i_owe' | 'owes_me';
  dueDate: string | null;
  moneyMoved: boolean;
}

export interface ParseResponse {
  transcript: string;
  engine: 'ai' | 'simple' | 'sample';
  notice: string | null;
  today: string;
  items: ServerItem[];
  people: VoicePerson[];
  categories: VoiceCategory[];
}

/** A person on the card. `value` is a party id, "new:Name" for a new guest, or "" while nobody is picked. */
export interface PersonPick {
  key: number;
  said: string;
  value: string;
  candidates: string[];
  /** Typing a brand-new name. */
  typing?: boolean;
}

export interface Draft extends Omit<ServerItem, 'amount' | 'people' | 'payer' | 'categoryId' | 'dueDate'> {
  key: number;
  amount: string;
  categoryId: string;
  dueDate: string;
  people: PersonPick[];
  /** 'me' or the key of a person on this card. */
  payer: 'me' | number;
  error?: string;
}

let nextKey = 1;
export const newKey = () => nextKey++;

export function toDrafts(items: ServerItem[]): Draft[] {
  return items.map((item) => {
    const people = item.people.map((p) => ({
      key: newKey(),
      said: p.said,
      value: p.ref ? ('party' in p.ref ? p.ref.party : `new:${p.ref.guestName}`) : '',
      candidates: p.candidates,
    }));
    return {
      ...item,
      key: newKey(),
      amount: item.amount === null ? '' : String(item.amount),
      categoryId: item.categoryId ?? '',
      dueDate: item.dueDate ?? '',
      people,
      payer: item.payer === 'me' ? 'me' : (people[item.payer]?.key ?? 'me'),
    };
  });
}

export const categoryType = (kind: VoiceKind) => (kind === 'income' ? 'income' : 'expense');

export function fallbackCategory(categories: VoiceCategory[], kind: VoiceKind): string {
  const type = categoryType(kind);
  return categories.find((c) => c.type === type && c.name === (type === 'income' ? 'Other Income' : 'Other'))?.id ?? '';
}

const ref = (value: string): PartyRef => (value.startsWith('new:') ? { guestName: value.slice(4).trim() } : { party: value });
const picked = (p: PersonPick) => p.value !== '' && p.value !== 'new:';

/** What's still missing before this one can be saved, or null. */
export function problemWith(d: Draft): string | null {
  const amount = parseAmount(d.amount);
  if (!(amount > 0)) return 'Add an amount.';
  if (!d.description.trim()) return 'Say what it was for.';
  if (d.kind !== 'iou' && !d.categoryId) return 'Pick a category.';
  if (d.kind === 'split' && (!d.people.length || !d.people.every(picked))) return 'Pick who you’re splitting with.';
  if (d.kind === 'iou' && (!d.people[0] || !picked(d.people[0]))) return 'Pick who it’s with.';
  return null;
}

export function toPayload(d: Draft) {
  const base = { kind: d.kind, amount: parseAmount(d.amount), description: d.description.trim(), date: d.date };
  if (d.kind === 'split') {
    const payer = d.people.find((p) => p.key === d.payer);
    return { ...base, categoryId: d.categoryId, people: d.people.map((p) => ref(p.value)), payer: payer ? ref(payer.value) : 'me', includeMe: payer ? true : d.includeMe };
  }
  if (d.kind === 'iou') return { ...base, person: ref(d.people[0].value), direction: d.direction, dueDate: d.dueDate || null, moneyMoved: d.moneyMoved };
  return { ...base, categoryId: d.categoryId, paymentMethod: d.paymentMethod };
}

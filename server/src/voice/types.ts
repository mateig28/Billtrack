export type VoiceKind = 'expense' | 'income' | 'split' | 'iou';

/** What was understood from the words, before names and categories are matched to real records. */
export interface ParsedItem {
  kind: VoiceKind;
  amount: number | null;
  title: string;
  merchant: string | null;
  category: string | null;
  /** YYYY-MM-DD */
  date: string | null;
  paymentMethod: 'card' | 'cash' | null;
  /** Other people involved, as they were named. */
  people: string[];
  /** 'me' or one of the names. */
  payer: string | null;
  includeMe: boolean;
  direction: 'i_owe' | 'owes_me' | null;
  dueDate: string | null;
  /** The money changed hands now (lent or borrowed), so the balance moves. */
  lentNow: boolean;
}

/** A person picked for an item: someone already known, or a new name-only guest. */
export type PartyRef = { party: string } | { guestName: string };

export interface DraftPerson {
  said: string;
  status: 'matched' | 'ambiguous' | 'unknown';
  ref: PartyRef | null;
  /** Parties that could be meant, when more than one fits. */
  candidates: string[];
}

export interface DraftItem {
  kind: VoiceKind;
  amount: number | null;
  description: string;
  categoryId: string | null;
  date: string;
  paymentMethod: 'card' | 'cash';
  people: DraftPerson[];
  /** 'me' or an index into `people`. */
  payer: 'me' | number;
  includeMe: boolean;
  direction: 'i_owe' | 'owes_me';
  dueDate: string | null;
  moneyMoved: boolean;
}

export interface KnownPerson {
  party: string;
  name: string;
  handle: string | null;
  isGuest: boolean;
}

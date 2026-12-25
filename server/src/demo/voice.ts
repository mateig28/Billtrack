// The "Try a sample" utterance: already parsed, so it needs no microphone and no AI.
import { cleanHandle, resolveName } from '../voice/names';
import { toDraft, type VoiceCategory } from '../voice/draft';
import type { DraftItem, DraftPerson, KnownPerson, ParsedItem } from '../voice/types';

export const SAMPLE_TRANSCRIPT = '12 euro pizza with Mara and Leo, I paid. And a coffee, 3.50.';

const base = { merchant: null, date: null, paymentMethod: null, people: [] as string[], payer: null, includeMe: true, direction: null, dueDate: null, lentNow: false };
const SAMPLE: ParsedItem[] = [
  { ...base, kind: 'split', amount: 12, title: 'Pizza', category: 'Eating Out', people: ['Mara', 'Leo'], payer: 'me' },
  { ...base, kind: 'expense', amount: 3.5, title: 'Coffee', category: 'Eating Out' },
];
const HANDLES: Record<string, string> = { Mara: 'mara.io', Leo: 'leo.b' };

/** Mara and Leo are the demo's flatmates when they exist, plain names (saved as guests) when they don't. */
function pick(said: string, people: KnownPerson[]): DraftPerson {
  const friend = people.find((p) => !p.isGuest && cleanHandle(p.handle) === HANDLES[said]);
  if (friend) return { said, status: 'matched', ref: { party: friend.party }, candidates: [] };
  const found = resolveName(said, people.filter((p) => p.isGuest));
  return found.ref ? found : { said, status: 'unknown', ref: { guestName: said }, candidates: [] };
}

export function sampleDrafts(today: string, categories: VoiceCategory[], people: KnownPerson[]): DraftItem[] {
  return SAMPLE.map((item) => {
    const draft = toDraft(item, { today, categories, people, rules: new Map() });
    return { ...draft, people: item.people.map((n) => pick(n, people)) };
  });
}

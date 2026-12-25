// The no-AI parser: amounts plus a few everyday words. Good enough for "coffee 3.50 and bus 2".
import { lastWeekday, nextWeekday, shiftDay, WEEKDAYS } from './dates';
import { plain } from './names';
import type { ParsedItem } from './types';

const NUMBER = /(?<![\p{L}\d.,])(\d{1,3}(?:[ ,.]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d\p{L}])/gu;
const CURRENCY = '(?:euros?|eur|lei|leu|ron|dollars?|usd|bucks?|pounds?|quid|gbp|[€$£])';

function toNumber(raw: string): number {
  const s = raw.replace(/ /g, '');
  const decimals = /[.,](\d{1,2})$/.exec(s);
  const whole = (decimals ? s.slice(0, decimals.index) : s).replace(/[.,]/g, '');
  return Number(`${whole}.${decimals?.[1] ?? 0}`);
}

/** The number that is the money: the one next to a currency, otherwise the last one. */
function findAmount(text: string): { value: number; raw: string } | null {
  const all = [...text.matchAll(NUMBER)].filter((m) => !/^(st|nd|rd|th|x|:)/i.test(text.slice(m.index! + m[0].length)));
  const priced = all.find(
    (m) => new RegExp(`^\\s?${CURRENCY}(?![\\p{L}])`, 'iu').test(text.slice(m.index! + m[0].length)) || new RegExp(`${CURRENCY}\\s?$`, 'iu').test(text.slice(0, m.index)),
  );
  const hit = priced ?? all[all.length - 1];
  return hit ? { value: toNumber(hit[1]), raw: hit[1] } : null;
}

/** One chunk per amount: words without a number of their own stay with the chunk before them. */
function chunks(text: string): string[] {
  const parts = text.split(/(\s+(?:and|plus|then|și|si)\s+|\s*;\s*|\s*,(?!\d)\s*|\.(?!\d)\s*)/i);
  const out: string[] = [];
  let pending = '';
  for (let i = 0; i < parts.length; i += 2) {
    const piece = pending + parts[i];
    const sep = parts[i + 1] ?? '';
    if (findAmount(parts[i])) {
      out.push(piece);
      pending = '';
    } else if (out.length && !pending) out[out.length - 1] += (parts[i - 1] ?? '') + parts[i];
    else pending = piece + sep;
  }
  if (pending && out.length) out[out.length - 1] += pending;
  return out;
}

const CATEGORY_WORDS: Array<[string, 'income' | 'expense', RegExp]> = [
  ['Food Delivery', 'expense', /\b(delivery|glovo|wolt|uber ?eats|bolt ?food|deliveroo|tazz)\b/i],
  ['Eating Out', 'expense', /\b(coffee|caf[eé]|latte|pizza|burger|lunch|dinner|breakfast|brunch|restaurant|kebab|sushi|beers?|drinks?|snacks?)\b/i],
  ['Groceries', 'expense', /\b(groceries|grocery|supermarket|market|lidl|kaufland|carrefour|aldi|tesco|milk|bread)\b/i],
  ['Transport', 'expense', /\b(bus|metro|tram|train|taxi|uber|bolt|fuel|petrol|gas|parking)\b/i],
  ['Rent & Bills', 'expense', /\b(rent|bills?|electricity|internet|utilities|water|phone)\b/i],
  ['Subscriptions', 'expense', /\b(spotify|netflix|subscription|icloud)\b/i],
  ['Entertainment', 'expense', /\b(concert|cinema|movie|tickets?|festival|club|theatre|theater)\b/i],
  ['Education', 'expense', /\b(books?|course|print(ing)?|tuition)\b/i],
  ['Health & Fitness', 'expense', /\b(gym|pharmacy|medicine|doctor|dentist)\b/i],
  ['Clothes & Sneakers', 'expense', /\b(sneakers?|shoes|jacket|jeans|clothes|shirt)\b/i],
  ['Travel', 'expense', /\b(flight|hotel|hostel|airbnb)\b/i],
  ['Gifts', 'expense', /\b(gift|present)\b/i],
  ['Part-time Job', 'income', /\b(shift|salary|wages?|paycheck|tips?|job|work)\b/i],
  ['Scholarship', 'income', /\b(scholarship|grant|bursary)\b/i],
  ['Family Support', 'income', /\b(mom|mum|dad|parents|grandma|grandpa|allowance)\b/i],
  ['Refunds', 'income', /\b(refund|cashback)\b/i],
  ['Gifts', 'income', /\b(birthday|gift)\b/i],
  ['Side Hustle', 'income', /\b(freelance|sold|vinted|olx|gig)\b/i],
];

const guessCategory = (text: string, type: 'income' | 'expense') =>
  CATEGORY_WORDS.find(([, t, re]) => t === type && re.test(text))?.[0] ?? (type === 'income' ? 'Other Income' : 'Other');

const NOT_NAMES = new Set(['i', 'me', 'my', 'the', 'a', 'an', 'today', 'yesterday', 'tomorrow', 'cash', 'card', 'friends', 'got', 'and', 'euro', 'euros', 'lei', 'by', 'for', 'on', 'at', 'we', 'he', 'she', 'they', 'it', 'split', 'paid', ...WEEKDAYS]);
const WORD = "[\\p{L}][\\p{L}'’-]*";

/** A word counts as a name when it is capitalised or already someone we know. */
function isName(word: string, known: Set<string>): boolean {
  const low = plain(word);
  return !NOT_NAMES.has(low) && (known.has(low) || /^\p{Lu}/u.test(word));
}

/** "with Mara, Leo and Sam" → the names, stopping at the first word that isn't one. */
function namesAfterWith(text: string, known: Set<string>): string[] {
  const start = /\bwith\s+/i.exec(text);
  if (!start) return [];
  const out: string[] = [];
  const next = new RegExp(`^\\s*(?:,|&|\\band\\b)?\\s*(${WORD})`, 'iu');
  let rest = text.slice(start.index + start[0].length);
  for (let m = next.exec(rest); m && isName(m[1], known); m = next.exec(rest)) {
    // "Leo paid" is the next thought, not one more name in the list.
    if (out.includes(m[1]) || /^\s+(paid|owes)\b/i.test(rest.slice(m[0].length))) break;
    out.push(m[1]);
    rest = rest.slice(m[0].length);
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What's left once the money, the date and the filler are gone. */
function title(chunk: string, amountRaw: string): string {
  const words = chunk
    .replace(new RegExp(`${CURRENCY}?\\s?${amountRaw.replace(/[.]/g, '\\.')}\\s?(?:${CURRENCY}(?![\\p{L}]))?`, 'iu'), ' ')
    .replace(/\b(?:i|we|he|she)\s+paid\b.*$/i, ' ')
    .replace(new RegExp(`\\b(?:by|due|on|last)?\\s*\\b(?:today|yesterday|tomorrow|${WEEKDAYS.join('|')})\\b`, 'gi'), ' ')
    .replace(/\bwith\s+.*$/i, ' ')
    .replace(/\b(?:in|by)\s+(?:cash|card)\b/gi, ' ')
    .replace(/^\W*(?:and\s+)?(?:i\s+)?(?:just\s+)?(?:got|received|earned|made|spent|paid|bought)\b/i, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.]*(?:(?:from|for|on|a|an|the|my|some)\s+)+/i, '')
    .replace(/[\s,.]+(?:for|from|on|of)?[\s,.]*$/i, '')
    .replace(/^[\s,.]+/, '')
    .trim();
  return cap(words).slice(0, 80);
}

function dateIn(chunk: string, today: string): { date: string | null; due: string | null } {
  const due = /\b(?:by|due|until|before)\s+(?:next\s+)?(today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.exec(chunk);
  if (due) {
    const w = due[1].toLowerCase();
    return { date: null, due: w === 'today' ? today : w === 'tomorrow' ? shiftDay(today, 1) : nextWeekday(today, WEEKDAYS.indexOf(w)) };
  }
  if (/\byesterday\b/i.test(chunk)) return { date: shiftDay(today, -1), due: null };
  const day = new RegExp(`\\b(?:on|last)\\s+(${WEEKDAYS.join('|')})\\b`, 'i').exec(chunk);
  return { date: day ? lastWeekday(today, WEEKDAYS.indexOf(day[1].toLowerCase())) : null, due: null };
}

function iou(chunk: string): { person: string; direction: 'i_owe' | 'owes_me'; lentNow: boolean } | null {
  const amount = `(?:${CURRENCY}\\s?)?\\d[\\d.,]*\\s?(?:${CURRENCY})?`;
  const patterns: Array<[RegExp, 'i_owe' | 'owes_me', boolean]> = [
    [new RegExp(`\\bi\\s+owe\\s+(${WORD})`, 'iu'), 'i_owe', false],
    [new RegExp(`(${WORD})\\s+owes\\s+me\\b`, 'iu'), 'owes_me', false],
    [new RegExp(`\\bi\\s+borrowed\\s+${amount}\\s+from\\s+(${WORD})`, 'iu'), 'i_owe', true],
    [new RegExp(`(${WORD})\\s+lent\\s+me\\b`, 'iu'), 'i_owe', true],
    [new RegExp(`\\b(?:i\\s+)?lent\\s+${amount}\\s+to\\s+(${WORD})`, 'iu'), 'owes_me', true],
    [new RegExp(`\\b(?:i\\s+)?lent\\s+(${WORD})`, 'iu'), 'owes_me', true],
  ];
  for (const [re, direction, lentNow] of patterns) {
    const m = re.exec(chunk);
    if (m && !['i', 'he', 'she'].includes(m[1].toLowerCase())) return { person: cap(m[1]), direction, lentNow };
  }
  return null;
}

/** Reads money moves out of a sentence without any AI. Returns nothing when there is no number to go on. */
export function parseSimple(text: string, { today, knownNames = [] }: { today: string; knownNames?: string[] }): ParsedItem[] {
  const known = new Set(knownNames.flatMap((n) => [plain(n), plain(n).split(' ')[0]]));
  return chunks(text.trim().slice(0, 500))
    .slice(0, 10)
    .flatMap((chunk): ParsedItem[] => {
      const amount = findAmount(chunk);
      if (!amount || amount.value <= 0) return [];
      const { date, due } = dateIn(chunk, today);
      const base = { amount: amount.value, merchant: null, date, paymentMethod: /\bcash\b/i.test(chunk) ? ('cash' as const) : null, people: [] as string[], payer: null, includeMe: true, direction: null, dueDate: due, lentNow: false };
      const debt = iou(chunk);
      if (debt) {
        const reason = /\bfor\s+(?:the\s+|a\s+|an\s+|my\s+)?([^,.;]+?)(?=\s+(?:by|due|until|before)\b|[,.;]|$)/i.exec(chunk)?.[1];
        return [{ ...base, kind: 'iou', title: cap(reason?.replace(NUMBER, '').trim() || 'IOU').slice(0, 80), category: null, people: [debt.person], direction: debt.direction, lentNow: debt.lentNow }];
      }
      const income = /\b(got|received|earned|salary|paycheck|paid me|sold|scholarship|refund|tips)\b/i.test(chunk) && !/\b(i paid|spent|bought)\b/i.test(chunk);
      if (income) {
        const what = title(chunk, amount.raw) || 'Money in';
        return [{ ...base, kind: 'income', title: what, category: guessCategory(chunk, 'income') }];
      }
      const people = namesAfterWith(chunk, known);
      const paidBy = new RegExp(`(${WORD})\\s+paid\\b`, 'iu').exec(chunk)?.[1];
      const payer = paidBy && plain(paidBy) === 'i' ? 'me' : paidBy && isName(paidBy, known) ? cap(paidBy) : null;
      if (payer && payer !== 'me' && !people.some((p) => plain(p) === plain(payer))) people.push(payer);
      const what = title(chunk, amount.raw) || 'Expense';
      return [{ ...base, kind: people.length ? 'split' : 'expense', title: what, category: guessCategory(chunk, 'expense'), people, payer: people.length ? (payer ?? 'me') : null }];
    });
}

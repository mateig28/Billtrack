// Friend-feature rules with no database: handles, friend codes, payment links, test friend behaviour.
import { z } from '../lib/http';

export const BUDDY_HANDLE = 'vireo.buddy';

const RESERVED = new Set(['admin', 'administrator', 'support', 'root', 'help', 'system', 'staff', 'moderator', 'mod', 'official', 'security', 'api', 'me', 'null', 'undefined', 'everyone', 'all', 'anonymous', 'guest', 'demo']);

/** Why a handle can't be used, or null when it is fine. Expects it lowercased. */
export function handleProblem(handle: string): string | null {
  if (handle.length < 3 || handle.length > 24) return 'Handles are 3–24 characters';
  if (!/^[a-z0-9._]+$/.test(handle)) return 'Use letters, numbers, dots and _ only';
  if (/^\.|\.$|\.\./.test(handle)) return 'Dots can’t start, end or double up';
  if (RESERVED.has(handle) || handle.replace(/[._]/g, '').startsWith('vireo')) return 'That one is reserved';
  return null;
}

export const normaliseHandle = (raw: string) => raw.trim().replace(/^@/, '').toLowerCase();

/** Demo accounts keep "<handle>~<suffix>" because handles are unique; nobody sees the suffix. */
export const publicHandle = (stored: string | null | undefined): string | null => (stored ? stored.split('~')[0] : null);

/** A handle idea from a person's name: "Alex Rivera" → "alex.rivera". */
export function suggestHandle(name: string): string {
  const base = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 20).replace(/\.+$/, '');
  if (!base) return '';
  const padded = base.length < 3 ? `${base}.money` : base;
  return handleProblem(padded) ? '' : padded;
}

// No 0/O or 1/I/L: codes get read out loud.
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function makeFriendCode(random: () => number = Math.random): string {
  const pick = (n: number) => Array.from({ length: n }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join('');
  return `VR-${pick(4)}-${pick(2)}`;
}

/** Accepts "vr-7k2m-q9", "VR7K2MQ9" or a whole invite link; returns "VR-7K2M-Q9" or null. */
export function normaliseFriendCode(raw: string): string | null {
  const tail = raw.trim().split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() ?? '';
  const flat = tail.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^VR[A-Z0-9]{6}$/.test(flat) ? `VR-${flat.slice(2, 6)}-${flat.slice(6)}` : null;
}

const linkName = (what: string) =>
  z
    .string()
    .trim()
    .transform((s) => s.replace(/^(https?:\/\/)?(www\.)?(revolut\.me|paypal\.me)\//i, '').replace(/^@/, '').replace(/\/+$/, ''))
    .refine((s) => s === '' || /^[A-Za-z0-9._-]{2,40}$/.test(s), `That doesn’t look like a ${what} username`);

/** ISO 13616 check digits, so a typo doesn't send money nowhere. */
export function validIban(iban: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  let rest = 0;
  for (const ch of iban.slice(4) + iban.slice(0, 4)) for (const digit of String(parseInt(ch, 36))) rest = (rest * 10 + Number(digit)) % 97;
  return rest === 1;
}

export const paymentLinksSchema = z.object({
  revolut: linkName('Revolut.me').optional(),
  paypal: linkName('PayPal.me').optional(),
  iban: z
    .string()
    .transform((s) => s.replace(/\s/g, '').toUpperCase())
    .refine((s) => s === '' || validIban(s), 'Check that IBAN. The numbers don’t add up.')
    .optional(),
});

export type PaymentLinks = { revolut?: string; paypal?: string; iban?: string };

export function readPaymentLinks(raw: unknown): PaymentLinks {
  const o = (raw ?? {}) as Record<string, unknown>;
  return Object.fromEntries(['revolut', 'paypal', 'iban'].filter((k) => typeof o[k] === 'string' && o[k]).map((k) => [k, o[k] as string]));
}

export type NudgeTone = 'friendly' | 'funny' | 'firm';
export const NUDGE_PRESETS: Record<NudgeTone, (amount: string, reason: string) => string> = {
  friendly: (a, r) => `Hey! Just a little reminder about ${a} for ${r}, whenever you get a sec.`,
  funny: (a, r) => `My wallet misses its ${a} from ${r}. It keeps asking about you.`,
  firm: (a, r) => `Reminder: ${a} for ${r} is still open. Can you sort it this week?`,
};

/** A small stable number from a string, so test friends behave the same way every time you look. */
export function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Milliseconds a test friend "takes" to react, between min and max seconds. */
export const botDelayMs = (key: string, min: number, max: number) => (min + (hashOf(key) % (max - min + 1))) * 1000;

/** Test friends question about one split in five. */
export const botDisputes = (expenseId: string, party: string) => hashOf(`${expenseId}:${party}`) % 5 === 0;

export const DISPUTE_LINES = [
  'I only had water. Very expensive water, apparently?',
  'Hold on, my maths says otherwise. My maths is mostly vibes, though.',
  'Wasn’t I the one who skipped dessert? Justice for me.',
  'This number looks a bit ambitious. Double-check it?',
];

const EXCUSES = [
  'Sent some! The rest is emotionally tied up in a kebab.',
  'Part payment! My scholarship and I are on a break.',
  'Here’s a bit. The rest arrives when Mercury leaves retrograde.',
  'Chipping away at it. Rome wasn’t repaid in a day.',
];
const PROMPT_REPLIES = ['Oh! Sent it just now.', 'Good catch. Paid!', 'Done, we’re square.', 'Sorry, slipped my mind. Sent!'];

/** What a test friend does when nudged: punctual ones pay it all, chaotic ones pay part with a story. */
export function botRepayment(persona: string | null, left: number, key: string): { amount: number; line: string } {
  const chaotic = persona === 'chaotic' && left > 5;
  const lines = chaotic ? EXCUSES : PROMPT_REPLIES;
  return {
    amount: chaotic ? Math.max(1, Math.min(Math.round(left * 0.4), Math.floor(left))) : left,
    line: lines[hashOf(key) % lines.length],
  };
}

/** The same day next month (or the last day of a shorter one), at noon UTC. */
export function nextBillDate(from: Date, dayOfMonth: number): Date {
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth() + 1;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(dayOfMonth, last), 12));
}

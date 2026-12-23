import crypto from 'crypto';
import { utcNoon } from '../lib/dates';

export type DateFormat = 'YMD' | 'DMY' | 'MDY';

export interface ColumnMapping {
  date: number;
  description: number;
  /** Signed amount column (negative = money out) */
  amount?: number;
  /** Separate money-out / money-in columns (positive numbers) */
  debit?: number;
  credit?: number;
  currency?: number;
  /** Bank's own transaction type column (e.g. Revolut "Type") */
  kind?: number;
  /** Status column: rows that aren't completed are skipped (e.g. Revolut "State") */
  state?: number;
  fee?: number;
}

export interface NormalizedRow {
  /** Row index in the file (0-based, excluding header) */
  index: number;
  date: string; // YYYY-MM-DD
  description: string;
  merchantKey: string;
  amount: number; // positive
  type: 'income' | 'expense';
  currency: string | null;
  importHash: string;
  isTransfer: boolean;
  /** Fee rows we split out from a Revolut line */
  isFee?: boolean;
}

/** "1.234,56" | "1,234.56" | "-12.40" | "€12.40" | "(12.40)" → number, or null. */
export function parseAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  // Banks also write a real minus sign (−) and some put it at the end: "12.40-".
  s = s.replace(/[\u2212\u2013]/g, '-').replace(/[^\d,.\-+]/g, '');
  if (s.startsWith('-') || s.endsWith('-')) negative = !negative;
  s = s.replace(/[-+]/g, '');
  const commas = s.split(',').length - 1;
  const dots = s.split('.').length - 1;
  if (commas && dots) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (commas > 1 || dots > 1 || /^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) s = s.replace(/[.,]/g, ''); // only thousands separators: 1.234.567 or 1,234
  else s = s.replace(',', '.');
  const n = Number(s);
  if (!Number.isFinite(n) || s === '') return null;
  return negative ? -n : n;
}

/** Parse a date string in the given order; accepts '-', '/', '.' separators and an optional time. */
export function parseDate(raw: unknown, format: DateFormat): string | null {
  const s = String(raw ?? '').trim();
  const iso = s.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  let y: number, m: number, d: number;
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else {
    const parts = s.match(/^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})/);
    if (!parts) return null;
    const [a, b, c] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
    if (format === 'YMD') [y, m, d] = [a, b, c];
    else if (format === 'MDY') [y, m, d] = [c, a, b];
    else [y, m, d] = [c, b, a];
    if (y < 100) y += 2000;
  }
  if (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate() || y < 1990 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Guess the date order from sample values. */
export function guessDateFormat(samples: string[]): DateFormat {
  let dmy = 0;
  let mdy = 0;
  for (const s of samples) {
    if (/^\d{4}[./-]/.test(s.trim())) return 'YMD';
    const p = s.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-]\d{2,4}/);
    if (!p) continue;
    if (Number(p[1]) > 12) dmy++;
    if (Number(p[2]) > 12) mdy++;
  }
  return mdy > dmy ? 'MDY' : 'DMY';
}

const NOISE = /\b(pending|card|payment|purchase|pos|contactless|visa|mastercard|debit|credit|ref|txn|transaction|online|www|com|ltd|srl|sa|inc|gmbh)\b/g;

/** "UBER *EATS PENDING 4821" → "uber eats" — a stable key for remembering categories. */
export function merchantKey(description: string): string {
  const key = description
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[*#_/\\|:;,.]+/g, ' ')
    .replace(/\d+/g, ' ')
    .replace(NOISE, ' ')
    .replace(/[^a-z&' -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length > 1 || w === '&')
    .slice(0, 3)
    .join(' ');
  return key.slice(0, 80).trim() || description.toLowerCase().trim().slice(0, 30);
}

const TRANSFER_KINDS = new Set(['TOPUP', 'TOP-UP', 'EXCHANGE', 'TRANSFER_OWN', 'SAVINGS', 'VAULT']);
const TRANSFER_TEXT = /\b(top[- ]?up|exchanged? to|to (my )?(savings|pocket|vault)|from (my )?(savings|pocket|vault)|own account|internal transfer|between accounts)\b/i;

function looksLikeTransfer(description: string, kind?: string): boolean {
  if (kind && TRANSFER_KINDS.has(kind.trim().toUpperCase())) return true;
  return TRANSFER_TEXT.test(description);
}

export function importHash(date: string, signedAmount: number, key: string): string {
  return crypto.createHash('sha256').update(`${date}|${signedAmount.toFixed(2)}|${key}`).digest('hex').slice(0, 40);
}

/** Turn raw CSV rows into clean rows. Skips non-completed and unreadable lines; splits out fees. */
export function normalizeRows(rows: string[][], mapping: ColumnMapping, dateFormat: DateFormat): { rows: NormalizedRow[]; skipped: number } {
  const out: NormalizedRow[] = [];
  let skipped = 0;
  rows.forEach((r, index) => {
    if (mapping.state !== undefined) {
      const state = (r[mapping.state] ?? '').trim().toUpperCase();
      if (state && state !== 'COMPLETED') {
        skipped++;
        return;
      }
    }
    const date = parseDate(r[mapping.date], dateFormat);
    const description = (r[mapping.description] ?? '').trim().slice(0, 200);
    let signed: number | null = null;
    if (mapping.amount !== undefined) signed = parseAmount(r[mapping.amount]);
    else {
      const debit = mapping.debit !== undefined ? parseAmount(r[mapping.debit]) : null;
      const credit = mapping.credit !== undefined ? parseAmount(r[mapping.credit]) : null;
      if (debit) signed = -Math.abs(debit);
      else if (credit) signed = Math.abs(credit);
    }
    const kind = mapping.kind !== undefined ? r[mapping.kind] : undefined;
    // Amounts without a sign, next to a column that says which way the money went
    if (signed !== null && signed > 0 && /^(debit|dr|d|withdrawal|money out|out|expense)$/i.test(kind?.trim() ?? '')) signed = -signed;
    if (!date || signed === null || signed === 0 || !description) {
      skipped++;
      return;
    }
    const key = merchantKey(description);
    const currency = mapping.currency !== undefined ? (r[mapping.currency] || '').trim().toUpperCase() || null : null;
    out.push({
      index,
      date,
      description,
      merchantKey: key,
      amount: Math.round(Math.abs(signed) * 100) / 100,
      type: signed < 0 ? 'expense' : 'income',
      currency,
      importHash: importHash(date, signed, key),
      isTransfer: looksLikeTransfer(description, kind),
    });
    const fee = mapping.fee !== undefined ? parseAmount(r[mapping.fee]) : null;
    if (fee && Math.abs(fee) > 0) {
      out.push({
        index,
        date,
        description: `Fee: ${description}`.slice(0, 200),
        merchantKey: 'bank fee',
        amount: Math.round(Math.abs(fee) * 100) / 100,
        type: 'expense',
        currency,
        importHash: importHash(date, -Math.abs(fee), `fee ${key}`),
        isTransfer: false,
        isFee: true,
      });
    }
  });
  return { rows: out, skipped };
}

export const toDate = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return utcNoon(y, m - 1, d);
};

import type { Category } from '@/types';

export const MAX_ROWS = 2000;

export type DateFormat = 'YMD' | 'DMY' | 'MDY';
export type Preset = 'revolut' | 'generic' | 'debit_credit' | 'ai' | 'unknown';

export interface ColumnMapping {
  date: number;
  description: number;
  amount?: number;
  debit?: number;
  credit?: number;
  currency?: number;
  kind?: number;
  state?: number;
  fee?: number;
}

export interface AiErrorInfo {
  code: string;
  message: string;
}

export interface DetectResult {
  preset: Preset;
  label: string;
  mapping: Partial<ColumnMapping> | null;
  dateFormat: DateFormat;
  aiUsed: boolean;
  aiError?: AiErrorInfo | null;
}

/** The CSV, parsed in the browser. */
export interface ParsedFile {
  name: string;
  headers: string[];
  rows: string[][];
}

export interface PreviewRow {
  index: number;
  date: string;
  description: string;
  merchantKey: string;
  amount: number;
  type: 'income' | 'expense';
  currency: string | null;
  importHash: string;
  isTransfer: boolean;
  isFee?: boolean;
  duplicate: null | 'existing' | 'file';
}

export interface PreviewSummary {
  total: number;
  skippedUnreadable: number;
  duplicates: number;
  transfers: number;
  from: string;
  to: string;
  currencies: string[];
}

export interface PreviewResult {
  rows: PreviewRow[];
  summary: PreviewSummary;
}

export interface Suggestion {
  merchantKey: string;
  categoryId: string;
  categoryName: string;
  confidence: number;
  cleanName: string;
  via: 'rule' | 'ai' | 'keywords';
}

export interface CategorizeResult {
  suggestions: Suggestion[];
  aiUsed: boolean;
  aiError: AiErrorInfo | null;
}

export interface CommitResult {
  batch: { id: string; label: string; source: string; createdAt: string };
  imported: number;
  skippedDuplicates: number;
  moneyIn: number;
  moneyOut: number;
  topCategories: { id: string; name: string; total: number }[];
  undoUntil: string;
}

export interface ImportBatch {
  id: string;
  label: string;
  source: string;
  rowCount: number;
  importedCount: number;
  duplicateCount: number;
  createdAt: string;
  canUndo: boolean;
}

/** A preview row plus everything the review screen needs. */
export interface ReviewRow extends PreviewRow {
  cleanName: string;
  categoryId: string;
  /** Confidence of the current category (1 once the user picked it). */
  confidence: number;
  aiCategorized: boolean;
  included: boolean;
}

export type ImportCategory = Pick<Category, 'id' | 'name' | 'type' | 'icon' | 'color'>;

/** Key that ties all rows of one merchant (per money direction) together. */
export const merchantSlot = (r: Pick<PreviewRow, 'merchantKey' | 'type'>) => `${r.type}|${r.merchantKey}`;

/** "Other" for expenses, "Other Income" for income — or the last category of that type. */
export function fallbackCategory(categories: ImportCategory[], type: 'income' | 'expense'): ImportCategory | undefined {
  const ofType = categories.filter((c) => c.type === type);
  return ofType.find((c) => c.name === (type === 'income' ? 'Other Income' : 'Other')) ?? ofType[ofType.length - 1];
}

/** Turn a description like "CARD PAYMENT  BOOKISH LTD" into something readable when no clean name came back. */
export function tidyName(description: string): string {
  const s = description.replace(/\s+/g, ' ').trim();
  if (!s) return 'Unknown';
  if (s === s.toUpperCase() && /[A-Z]/.test(s)) return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return s;
}

/** Local YYYY-MM-DD → Date at local noon (no timezone drift when formatting). */
export function localDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export interface Suggestion {
  merchantKey: string;
  categoryId: string;
  categoryName: string;
  confidence: number;
  cleanName: string;
  via: 'rule' | 'ai' | 'keywords';
}

export interface ReceiptItem {
  name: string;
  amount: number;
  suggestion?: Suggestion;
}

export interface SnapReceipt {
  merchant: string;
  merchantKey: string;
  date: string;
  total: number;
  importHash: string;
  suggestion?: Suggestion;
  items: ReceiptItem[];
}

export interface BankRow {
  date: string;
  description: string;
  merchantKey: string;
  cleanName: string;
  amount: number;
  type: 'income' | 'expense';
  importHash: string;
  duplicate: 'existing' | null;
  suggestion?: Suggestion;
}

export interface AiNote {
  code: string;
  message: string;
}

export type SnapResponse =
  | { kind: 'receipt'; model: string; currency: string | null; receipt: SnapReceipt; aiError: AiNote | null }
  | { kind: 'bank_screenshot'; model: string; currency: string | null; rows: BankRow[]; aiError: AiNote | null }
  | { kind: 'other'; message: string };

export interface CommitRow {
  date: string;
  description: string;
  merchant: string | null;
  merchantKey?: string;
  amount: number;
  type: 'income' | 'expense';
  categoryId: string;
  importHash: string;
  aiCategorized: boolean;
  paymentMethod?: 'card' | 'cash';
}

export interface CommitPayload {
  source: 'snap';
  label: string;
  rowCount: number;
  duplicateCount: number;
  rows: CommitRow[];
  remember: Array<{ merchantKey: string; categoryId: string }>;
}

/** What the success screen shows. */
export interface SnapDone {
  count: number;
  total: number;
  merchant: string | null;
}

import type { ColumnMapping, DateFormat } from './normalize';
import { guessDateFormat } from './normalize';

export type PresetId = 'revolut' | 'generic' | 'debit_credit';

const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, '');

/** Exact header first, then one that contains the name. Two-letter words match exactly only: "in" is in "running balance". */
function find(headers: string[], ...names: string[]): number | undefined {
  const hs = headers.map(norm);
  for (const n of names) {
    const i = hs.indexOf(norm(n));
    if (i >= 0) return i;
  }
  for (const n of names.filter((n) => n.length > 3)) {
    const i = hs.findIndex((h) => h.includes(norm(n)));
    if (i >= 0) return i;
  }
  return undefined;
}

export interface Detection {
  preset: PresetId | 'ai' | 'unknown';
  label: string;
  mapping: ColumnMapping | null;
  dateFormat: DateFormat;
}

/** Recognise known statement layouts by their header signature. */
export function detectPreset(headers: string[], sampleRows: string[][]): Detection {
  const H = headers.map(norm);
  const revolut = ['type', 'product', 'starteddate', 'completeddate', 'description', 'amount', 'fee', 'currency', 'state', 'balance'];
  if (revolut.every((h) => H.includes(h))) {
    const mapping: ColumnMapping = {
      date: H.indexOf('completeddate'),
      description: H.indexOf('description'),
      amount: H.indexOf('amount'),
      fee: H.indexOf('fee'),
      currency: H.indexOf('currency'),
      kind: H.indexOf('type'),
      state: H.indexOf('state'),
    };
    return { preset: 'revolut', label: 'Revolut statement', mapping, dateFormat: 'YMD' };
  }

  const date = find(headers, 'date', 'booking date', 'transaction date', 'posted date', 'value date', 'data');
  const description = find(headers, 'description', 'details', 'merchant', 'payee', 'narrative', 'memo', 'reference', 'name');
  const debit = find(headers, 'debit', 'money out', 'paid out', 'withdrawal', 'out');
  const credit = find(headers, 'credit', 'money in', 'paid in', 'deposit', 'in');
  const amount = find(headers, 'amount', 'value', 'sum', 'suma');
  const currency = find(headers, 'currency', 'ccy');
  // "Debit" / "Credit" written out per row, for banks that leave the sign off the amount
  const kind = headers.findIndex((_, i) => sampleRows.length > 0 && sampleRows.every((r) => /^(debit|credit|dr|cr)$/i.test((r[i] ?? '').trim())));
  if (date !== undefined && description !== undefined) {
    const dateFormat = guessDateFormat(sampleRows.map((r) => r[date] ?? ''));
    if (debit !== undefined && credit !== undefined && debit !== credit) {
      return { preset: 'debit_credit', label: 'Bank statement (money in / money out columns)', mapping: { date, description, debit, credit, currency }, dateFormat };
    }
    if (amount !== undefined) {
      return { preset: 'generic', label: 'Bank statement (date / description / amount)', mapping: { date, description, amount, currency, ...(kind >= 0 && { kind }) }, dateFormat };
    }
  }
  return { preset: 'unknown', label: 'Unknown layout', mapping: null, dateFormat: 'DMY' };
}

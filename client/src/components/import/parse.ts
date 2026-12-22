import Papa from 'papaparse';
import { MAX_ROWS, type ParsedFile } from './types';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_CELL = 500;

export class ParseProblem extends Error {}

/** Parse CSV text into a header row + data rows. Throws ParseProblem with a friendly message. */
export function parseCsvText(text: string, name: string): ParsedFile {
  const clean = text.replace(/^\uFEFF/, '');
  if (!clean.trim()) throw new ParseProblem('That file is empty. Export the statement again and try once more.');
  if (clean.includes('\u0000')) throw new ParseProblem('That doesn’t look like a CSV. Export your statement as CSV and try again.');

  const result = Papa.parse<string[]>(clean, { header: false, skipEmptyLines: 'greedy', delimiter: '' });
  const all = result.data
    .map((r) => r.map((c) => String(c ?? '').trim().slice(0, MAX_CELL)))
    .filter((r) => r.some((c) => c !== ''));
  if (all.length === 0) throw new ParseProblem('We couldn’t find any rows in that file.');

  // Some banks put a few lines of account info above the real header. Use the first row
  // that is about as wide as the table itself.
  const width = Math.max(...all.slice(0, 50).map((r) => r.filter(Boolean).length));
  const headerAt = Math.max(
    0,
    all.slice(0, 15).findIndex((r) => r.filter(Boolean).length >= Math.max(2, Math.ceil(width * 0.6))),
  );
  const headers = all[headerAt].map((h, i) => h || `Column ${i + 1}`);
  const rows = all.slice(headerAt + 1);

  if (headers.length < 2) throw new ParseProblem('We could only find one column. Is this a bank statement in CSV format?');
  if (headers.length > 60) throw new ParseProblem('That file has too many columns to be a statement. Try the CSV export from your bank app.');
  if (rows.length === 0) throw new ParseProblem('We found the column names but no transactions underneath.');
  if (rows.length > MAX_ROWS)
    throw new ParseProblem(`That’s a big one: ${rows.length.toLocaleString('en')} rows. Import up to ${MAX_ROWS.toLocaleString('en')} at a time — try a shorter date range.`);

  return { name, headers, rows };
}

export async function parseCsvFile(file: File): Promise<ParsedFile> {
  if (file.size === 0) throw new ParseProblem('That file is empty. Export the statement again and try once more.');
  if (file.size > MAX_BYTES) throw new ParseProblem('That file is over 5 MB. Export a shorter date range and try again.');
  const looksCsv = /\.(csv|txt)$/i.test(file.name) || /csv|text\/plain|excel/i.test(file.type);
  if (!looksCsv) throw new ParseProblem('We read CSV files only. In your bank app, export the statement as CSV.');
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new ParseProblem('We couldn’t open that file. Try exporting it again.');
  }
  return parseCsvText(text, file.name);
}

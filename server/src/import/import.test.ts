import { describe, expect, it } from 'vitest';
import { guessDateFormat, normalizeRows, parseAmount, parseDate } from './normalize';
import { detectPreset } from './presets';
import { receiptLines } from '../routes/snap';

describe('parseAmount', () => {
  it.each([
    ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['-12.40', -12.4], ['€12.40', 12.4], ['(12.40)', -12.4], ['12,5', 12.5],
    ['\u221212.40', -12.4], ['12.40-', -12.4], ['1,234', 1234], ['1.234', 1234], ['1.234.567', 1234567], ['1,234,567.89', 1234567.89],
    ['1 234,50 RON', 1234.5], ['0.125', 0.125], ['12.50', 12.5],
  ])('reads %s', (raw, expected) => expect(parseAmount(raw)).toBe(expected));
  it.each(['', 'abc', null, undefined])('gives null for %s', (raw) => expect(parseAmount(raw)).toBeNull());
});

describe('parseDate', () => {
  it('follows the given order', () => {
    expect(parseDate('05/12/2026', 'DMY')).toBe('2026-12-05');
    expect(parseDate('05/12/2026', 'MDY')).toBe('2026-05-12');
    expect(parseDate('5.12.26', 'DMY')).toBe('2026-12-05');
  });
  it('knows a year when it comes first, whatever the separator', () => {
    expect(parseDate('2026/05/12', 'DMY')).toBe('2026-05-12');
    expect(guessDateFormat(['2026/05/12'])).toBe('YMD');
  });
  it('refuses days that do not exist', () => {
    expect(parseDate('31/02/2026', 'DMY')).toBeNull();
    expect(parseDate('2027-02-29', 'YMD')).toBeNull();
    expect(parseDate('2028-02-29', 'YMD')).toBe('2028-02-29');
  });
});

describe('detectPreset', () => {
  it('does not mistake "Running balance" for a money-in column', () => {
    const d = detectPreset(['Date', 'Description', 'Amount', 'Routing', 'Running balance'], [['01/12/2026', 'Shop', '-5', 'x', '100']]);
    expect(d.preset).toBe('generic');
    expect(d.mapping).toMatchObject({ date: 0, description: 1, amount: 2 });
  });
  it('still finds In / Out columns', () => {
    expect(detectPreset(['Date', 'Details', 'Out', 'In'], [['01/12/2026', 'Shop', '5', '']]).mapping).toMatchObject({ debit: 2, credit: 3 });
  });
  it('uses a DEBIT / CREDIT column when amounts have no sign', () => {
    const rows = [['01/12/2026', 'Shop', '5.00', 'DEBIT'], ['02/12/2026', 'Pay', '100.00', 'CREDIT']];
    const d = detectPreset(['Date', 'Description', 'Amount', 'Type'], rows);
    expect(normalizeRows(rows, d.mapping!, d.dateFormat).rows.map((r) => r.type)).toEqual(['expense', 'income']);
  });
});

it('keeps very long descriptions within what can be saved', () => {
  const [row] = normalizeRows([['2026-12-01', 'x'.repeat(400), '-1']], { date: 0, description: 1, amount: 2 }, 'YMD').rows;
  expect(row.description.length).toBeLessThanOrEqual(200);
  expect(row.merchantKey.length).toBeLessThanOrEqual(80);
});

it('takes receipt discounts off the item above', () => {
  expect(receiptLines([{ name: 'Milk', amount: 2 }, { name: 'Discount', amount: -0.5 }, { name: ' ', amount: 3 }, { name: 'Bread', amount: 1.1 }])).toEqual([
    { name: 'Milk', amount: 1.5 },
    { name: 'Bread', amount: 1.1 },
  ]);
});

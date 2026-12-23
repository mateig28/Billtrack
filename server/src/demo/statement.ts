// A fictional Revolut-style CSV statement for Alex's previous month, generated relative to today.
// It contains purchases Alex never logged, 3 exact duplicates of demo transactions (to show duplicate
// detection) and 2 internal top-ups (to show that transfers are left out).
import { buildAlexTransactions } from './history';
import { todayUtcNoon, utcNoon } from '../lib/dates';
import { merchantKey } from '../import/normalize';
import { SAMPLE_CATEGORIES } from './categories';

const HEADER = 'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance';

function stamp(d: Date, hour: number, minute: number): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(hour)}:${p(minute)}:${p((hour * 7 + minute) % 60)}`;
}

const csvField = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function buildAlexStatementCsv(now = new Date()): string {
  const today = todayUtcNoon(now);
  const Y = today.getUTCFullYear();
  const M = today.getUTCMonth() - 1; // previous month
  const day = (d: number) => utcNoon(Y, M, d);

  type Row = { type: string; date: Date; hour: number; minute: number; description: string; amount: number };
  const rows: Row[] = [];

  // 35 purchases (and a couple of paybacks) Alex didn't log by hand
  const fresh: Array<[number, string, number, number]> = [
    [1, 'Station Kiosk', -2.4, 8], [1, 'Bubble & Tea', -4.9, 16], [2, 'Corner Shop', -3.15, 17], [3, 'Bookish', -12.99, 15],
    [4, 'Station Kiosk', -1.9, 8], [5, 'PixelPrint', -3.6, 13], [6, 'Bubble & Tea', -5.4, 17], [6, 'Payment from Sam R.', 7.5, 20],
    [7, 'Corner Shop', -2.75, 18], [8, 'Vinyl Corner', -18.0, 14], [9, 'Station Kiosk', -2.4, 8], [10, 'QuickBite', -11.8, 21],
    [11, 'Corner Shop', -4.05, 17], [12, 'GameVault', -3.99, 22], [13, 'Bubble & Tea', -4.9, 16], [14, 'Laundry Lane', -6.0, 11],
    [15, 'Station Kiosk', -2.4, 8], [16, 'PixelPrint', -1.8, 12], [17, 'Corner Shop', -3.3, 18], [18, 'Bookish', -8.5, 15],
    [19, 'Bubble & Tea', -5.4, 17], [20, 'Glovio', -13.6, 20], [21, 'Station Kiosk', -2.4, 8], [21, 'Payment from Mia K.', 12.0, 19],
    [22, 'Corner Shop', -2.9, 18], [23, 'Vinyl Corner', -9.0, 14], [24, 'Bubble & Tea', -4.9, 16], [25, 'GameVault', -1.99, 22],
    [25, 'Station Kiosk', -2.4, 8], [26, 'Corner Shop', -3.6, 17], [27, 'Laundry Lane', -6.0, 11], [27, 'QuickBite', -9.7, 21],
    [28, 'PixelPrint', -2.2, 13], [28, 'Bubble & Tea', -4.9, 16], [28, 'Corner Shop', -2.85, 18],
  ];
  for (const [d, description, amount, hour] of fresh) {
    rows.push({ type: amount > 0 ? 'TRANSFER' : 'CARD_PAYMENT', date: day(d), hour, minute: (d * 13) % 60, description, amount });
  }

  // 3 exact duplicates of transactions that already exist in the demo account
  const lastMonth = buildAlexTransactions(now).filter((t) => {
    const d = new Date(t.date as Date);
    // Only shops the sample already knows, so the import never has to wait for the AI.
    return `expense:${merchantKey(String(t.merchant))}` in SAMPLE_CATEGORIES && t.type === 'expense' && t.paymentMethod === 'card' && t.source === 'manual' && d.getUTCFullYear() === utcNoon(Y, M, 1).getUTCFullYear() && d.getUTCMonth() === utcNoon(Y, M, 1).getUTCMonth();
  });
  for (const t of [lastMonth[2], lastMonth[Math.floor(lastMonth.length / 2)], lastMonth[lastMonth.length - 3]].filter(Boolean)) {
    rows.push({ type: 'CARD_PAYMENT', date: new Date(t.date as Date), hour: 13, minute: 5, description: String(t.merchant), amount: -Number(t.amount) });
  }

  // 2 internal top-ups (transfers between Alex's own accounts)
  rows.push({ type: 'TOPUP', date: day(3), hour: 9, minute: 30, description: 'Top-Up by *4821', amount: 50 });
  rows.push({ type: 'TOPUP', date: day(17), hour: 9, minute: 45, description: 'Top-Up by *4821', amount: 30 });

  rows.sort((a, b) => a.date.getTime() - b.date.getTime() || a.hour - b.hour || a.minute - b.minute);

  let balance = 148.6;
  const lines = rows.map((r) => {
    balance = Math.round((balance + r.amount) * 100) / 100;
    const t = stamp(r.date, r.hour, r.minute);
    return [r.type, 'Current', t, t, csvField(r.description), r.amount.toFixed(2), '0.00', 'EUR', 'COMPLETED', balance.toFixed(2)].join(',');
  });
  return [HEADER, ...lines].join('\n') + '\n';
}

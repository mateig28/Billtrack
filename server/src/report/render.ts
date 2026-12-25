// Draws the report: five A4 pages, light theme for print. Everything is vectors, fonts are embedded.
import type { CategoryLine, ReportData, Totals } from './data';
import { formatMoney, monthName, shortDate } from './format';
import { LOGO_PATHS, LOGO_VIEWBOX } from './logo';
import type { FutureNote } from './note';
import { DEFAULT_FONT, createWriter, type Face } from './text';

// The light values of client/src/styles/tokens.css. Keep them in step.
const C = {
  bg: '#f7f5ef',
  surface: '#ffffff',
  surface2: '#f1efe7',
  surface3: '#e6eee8',
  border: '#dce3dc',
  borderStrong: '#c5d2c8',
  text: '#0b1f16',
  text2: '#4a5f53',
  text3: '#5e7166',
  brand: '#0e4a32',
  brandSoft: '#1e6943',
  onBrand: '#f7f5ef',
  positive: '#1e7a4f',
  negative: '#b4533f',
  chart1: '#0e4a32',
  chart2: '#3fa372',
  chart3: '#7bd3a0',
};

const PAGE = { width: 595.28, height: 841.89 };
const M = 48;
const W = PAGE.width - M * 2;
export const DISCLAIMER = 'Educational overview, not financial advice.';

export function renderReport(d: ReportData, note: FutureNote): Promise<Buffer> {
  // Loaded here so the rest of the API doesn't pay for it on a cold start.
  const PDFDocument = require('pdfkit') as typeof import('pdfkit');
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    autoFirstPage: false,
    // Start on an embedded font, so pdfkit never reaches for its built-in Helvetica.
    font: DEFAULT_FONT,
    info: { Title: `Your ${monthName(d.month)} ${d.year} with Vireo`, Author: 'Vireo' },
  });
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const t = createWriter(doc);
  const money = (n: number, currency = d.currency) => formatMoney(n, currency);
  const whole = (n: number) => formatMoney(n, d.currency, { decimals: 0 });
  const title = `${monthName(d.month)} ${d.year}`;
  const pm = d.month === 1 ? { month: 12, year: d.year - 1 } : { month: d.month - 1, year: d.year };
  const upTo = d.comparedToDay ? `1–${d.comparedToDay} ` : '';
  const prevLabel = `${upTo}${monthName(pm.month, 'short')}`;
  const yearLabel = `${upTo}${monthName(d.month, 'short')} ${d.year - 1}`;
  let page = 0;

  const newPage = () => {
    doc.addPage();
    page += 1;
    doc.rect(0, 0, PAGE.width, PAGE.height).fill(C.bg);
    t.line(DISCLAIMER, M, PAGE.height - 34, { size: 8, color: C.text3 });
    t.line(`${title} · ${page}`, PAGE.width - M, PAGE.height - 34, { size: 8, color: C.text3, align: 'right' });
  };

  const logo = (x: number, y: number, width: number, color: string) => {
    const scale = width / LOGO_VIEWBOX.width;
    doc.save().translate(x, y).scale(scale).translate(-LOGO_VIEWBOX.x, -LOGO_VIEWBOX.y);
    for (const p of LOGO_PATHS) doc.path(p).fill(color, 'even-odd');
    doc.restore();
  };

  const card = (x: number, y: number, width: number, height: number) => doc.roundedRect(x, y, width, height, 12).fillAndStroke(C.surface, C.border);
  const bar = (x: number, y: number, width: number, height: number, color: string) => {
    if (width > 0) doc.roundedRect(x, y, Math.max(width, 2), height, Math.min(height / 2, Math.max(width, 2) / 2)).fill(color);
  };

  const heading = (text: string, y: number) => {
    t.line(text, M, y, { face: 'display', size: 22, color: C.text });
    return y + 40;
  };
  const section = (text: string, y: number, aside?: string) => {
    t.line(text, M, y, { face: 'display', size: 14, color: C.brand });
    if (aside) t.line(aside, M + W, y + 4, { size: 9, color: C.text3, align: 'right' });
    doc.moveTo(M, y + 23).lineTo(M + W, y + 23).lineWidth(0.75).stroke(C.borderStrong);
    return y + 34;
  };
  const empty = (text: string, y: number) => y + t.paragraph(text, M, y, W, { size: 10, color: C.text3, maxLines: 2 }) + 8;
  /** A label on the left, an amount on the right, a small second line under the label. */
  const row = (y: number, label: string, value: string, sub?: string, opts: { color?: string; subColor?: string; face?: Face } = {}) => {
    t.line(label, M, y, { size: 10, face: opts.face ?? 'bold', color: C.text, maxWidth: W - 130 });
    t.line(value, M + W, y, { size: 10, face: 'bold', color: opts.color ?? C.text, align: 'right' });
    if (sub) t.line(sub, M, y + 14, { size: 8.5, color: opts.subColor ?? C.text3, maxWidth: W - 130 });
    return y + (sub ? 31 : 19);
  };

  // --- 1. Cover -------------------------------------------------------------
  newPage();
  logo(M, 60, 54, C.brand);
  t.line('Vireo', M + 66, 64, { face: 'display', size: 24, color: C.brand });
  t.line('YOUR MONTH WITH VIREO', M, 190, { size: 10, face: 'bold', color: C.text3 });
  t.line(monthName(d.month), M, 214, { face: 'display', size: 56, color: C.text });
  t.line(String(d.year), M, 280, { face: 'display', size: 28, color: C.text2 });
  t.line(`Hi ${d.name}. Here’s how it went${d.comparedToDay ? ' so far' : ''}.`, M, 336, { size: 13, color: C.text2, maxWidth: W });

  doc.roundedRect(M, 388, W, 190, 18).fill(C.brand);
  const ahead = d.net >= 0;
  t.line(ahead ? 'NET SAVED' : 'SPENT MORE THAN CAME IN', M + 28, 418, { size: 10, face: 'bold', color: C.chart3 });
  const headline = money(Math.abs(d.net));
  t.line(headline, M + 28, 442, { face: 'display', size: Math.min(58, (58 * (W - 56)) / t.widthOf(headline, 58, 'display')), color: C.onBrand });
  const quiet = d.totals.income + d.totals.expenses + d.totals.savings === 0;
  const kept = d.totals.income > 0 ? Math.round((d.net / d.totals.income) * 100) : null;
  const summary = quiet
    ? 'A quiet one: nothing was logged. The next page is waiting.'
    : `${money(d.totals.income)} came in and ${money(d.totals.expenses)} went out${kept !== null && kept > 0 ? `, so you kept ${kept}% of it` : ''}.${d.totals.savings > 0 ? ` ${money(d.totals.savings)} moved to savings.` : ''}`;
  t.paragraph(summary, M + 28, 522, W - 56, { size: 11, color: C.onBrand, maxLines: 2 });
  if (d.comparedToDay) t.line(`Month still running: figures up to ${d.comparedToDay} ${monthName(d.month)}.`, M, 600, { size: 9, color: C.text3 });
  t.line('Money that grows with you.', M, PAGE.height - 90, { face: 'display', size: 16, color: C.brandSoft });

  // --- 2. Money in and out --------------------------------------------------
  newPage();
  let y = heading('Money in, money out', 48);
  const change = (curr: number, before: number, label: string) => {
    if (before <= 0) return `Nothing in ${label}`;
    const pct = ((curr - before) / before) * 100;
    if (Math.abs(pct) < 0.5) return `Same as ${label}`;
    return `${pct > 0 ? '↑' : '↓'} ${Math.abs(pct) >= 999 ? '999+' : Math.abs(pct).toFixed(0)}% vs ${label}`;
  };
  const stats: [string, keyof Totals, string][] = [
    ['Money in', 'income', C.positive],
    ['Money out', 'expenses', C.text],
    ['Saved', 'savings', C.brandSoft],
  ];
  const cw = (W - 20) / 3;
  stats.forEach(([label, key, color], i) => {
    const x = M + i * (cw + 10);
    card(x, y, cw, 96);
    t.line(label, x + 14, y + 13, { size: 9, color: C.text3 });
    const amount = money(d.totals[key]);
    t.line(amount, x + 14, y + 29, { face: 'display', size: Math.min(18, (18 * (cw - 28)) / t.widthOf(amount, 18, 'display')), color });
    t.line(change(d.totals[key], d.prev[key], prevLabel), x + 14, y + 60, { size: 8.5, color: C.text2, maxWidth: cw - 24 });
    if (d.lastYear) t.line(change(d.totals[key], d.lastYear[key], yearLabel), x + 14, y + 75, { size: 8.5, color: C.text2, maxWidth: cw - 24 });
  });
  y += 122;

  y = section('Where it went', y, 'Spending by category');
  const series: [string, string, (c: CategoryLine) => number][] = [
    [`${upTo}${monthName(d.month, 'short')} ${d.year}`, C.chart1, (c) => c.total],
    [prevLabel, C.chart2, (c) => c.prev],
    ...(d.lastYear ? [[yearLabel, C.chart3, (c: CategoryLine) => c.lastYear ?? 0] as [string, string, (c: CategoryLine) => number]] : []),
  ];
  let lx = M;
  for (const [label, color] of series) {
    doc.roundedRect(lx, y + 1, 9, 9, 2).fill(color);
    lx += 15 + t.line(label, lx + 14, y, { size: 8.5, color: C.text2 }) + 18;
  }
  y += 24;
  const MAX_ROWS = 7;
  const shown = d.categories.length > MAX_ROWS ? d.categories.slice(0, MAX_ROWS - 1) : d.categories;
  const rest = d.categories.slice(shown.length);
  const total = (get: (c: CategoryLine) => number) => rest.reduce((s, c) => s + get(c), 0);
  const chart = rest.length
    ? [...shown, { name: 'Everything else', total: total((c) => c.total), prev: total((c) => c.prev), lastYear: d.lastYear ? total((c) => c.lastYear ?? 0) : null }]
    : shown;
  if (!chart.length) y = empty('No spending to chart. Your wallet had the month off.', y);
  const max = Math.max(1, ...chart.flatMap((c) => series.map(([, , get]) => get(c))));
  for (const c of chart) {
    t.line(c.name, M, y, { size: 9.5, face: 'bold', color: C.text, maxWidth: 110 });
    series.forEach(([, color, get], i) => {
      const by = y + i * 14;
      const width = ((W - 190) * get(c)) / max;
      bar(M + 118, by + 1, width, 9, color);
      t.line(money(get(c)), M + 118 + Math.max(width, 0) + 6, by, { size: 8, color: i ? C.text3 : C.text });
    });
    y += series.length * 14 + 16;
  }

  // --- 3. Budgets, purchases, subscriptions, Impulse Guard -------------------
  newPage();
  y = heading('The details', 48);
  const over = d.budgets.filter((b) => b.spent > b.amount).length;
  y = section('Budgets', y, d.budgets.length ? `${d.budgets.length - over} of ${d.budgets.length} kept` : undefined);
  if (!d.budgets.length) y = empty('No budgets this month. Set one and this turns into a scoreboard.', y);
  for (const b of d.budgets.slice(0, 6)) {
    const isOver = b.spent > b.amount;
    t.line(b.name, M, y, { size: 10, face: 'bold', color: C.text, maxWidth: 200 });
    t.line(`${money(b.spent)} of ${money(b.amount)}${isOver ? ` · ${money(b.spent - b.amount)} over` : ''}`, M + W, y, { size: 9, color: isOver ? C.negative : C.text2, align: 'right' });
    bar(M, y + 17, W, 6, C.surface3);
    bar(M, y + 17, W * Math.min(1, b.amount > 0 ? b.spent / b.amount : 1), 6, isOver ? C.negative : C.chart2);
    y += 33;
  }
  if (d.budgets.length > 6) y = empty(`Plus ${d.budgets.length - 6} more in the app.`, y);

  y = section('Biggest purchases', y + 10);
  if (!d.purchases.length) y = empty('Nothing bought, nothing to list.', y);
  for (const p of d.purchases) y = row(y, p.label, money(p.amount), `${shortDate(p.date)} · ${p.category}`);

  y = section('Subscriptions', y + 10, d.subscriptions.count ? `${money(d.subscriptions.monthly)} a month, tracked today` : undefined);
  if (!d.subscriptions.count) y = empty('No subscriptions tracked. Either you are very disciplined or they are hiding.', y);
  else {
    y = empty(`${d.subscriptions.count} active. Charged in ${monthName(d.month)}: ${money(d.subscriptions.charged)}.`, y);
    y = empty(d.subscriptions.top.map((s) => `${s.name} ${money(s.monthly)}`).join('  ·  '), y - 4);
  }

  y = section('Impulse Guard', y + 10, d.impulse.savedEver > 0 ? `${whole(d.impulse.savedEver)} skipped in total` : undefined);
  if (!d.impulse.count) empty('Nothing skipped this month. Park the next “I need it” in your wishlist and let it cool.', y);
  else {
    y = empty(`${money(d.impulse.saved)} stayed with you: ${d.impulse.count} ${d.impulse.count === 1 ? 'thing' : 'things'} you let go.`, y);
    empty(d.impulse.items.map((i) => `${i.name} ${money(i.price)}`).join('  ·  '), y - 4);
  }

  // --- 4. Goals, auto-save, challenges, badges ------------------------------
  newPage();
  y = heading('What you built', 48);
  y = section('Goals', y, 'Progress as of today');
  for (const name of d.completedGoals.slice(0, 2)) y = row(y, `Reached: ${name}`, 'Done', undefined, { color: C.positive });
  if (!d.goals.length && !d.completedGoals.length) y = empty('No goals yet. Name one thing worth saving for and give it a number.', y);
  for (const g of d.goals.slice(0, 4)) {
    t.line(g.name, M, y, { size: 10, face: 'bold', color: C.text, maxWidth: 240 });
    t.line(`${money(g.current)} of ${money(g.target)} · ${g.percent}%`, M + W, y, { size: 9, color: C.text2, align: 'right' });
    bar(M, y + 17, W, 6, C.surface3);
    bar(M, y + 17, (W * g.percent) / 100, 6, C.chart2);
    if (g.addedThisMonth > 0) t.line(`${money(g.addedThisMonth)} added in ${monthName(d.month)}`, M, y + 27, { size: 8.5, color: C.text3 });
    y += g.addedThisMonth > 0 ? 45 : 33;
  }

  y = section('Auto-save', y + 10, d.autoSave.total > 0 ? `${money(d.autoSave.total)} set aside` : undefined);
  if (!d.autoSave.rules.length) y = empty('No rule ran this month. A round-up or a payday percentage saves while you’re busy.', y);
  for (const r of d.autoSave.rules.slice(0, 4)) y = row(y, r.label, money(r.total), `${r.runs} ${r.runs === 1 ? 'time' : 'times'}${r.goal ? ` · into ${r.goal}` : ''}`);

  y = section('Challenges', y + 10);
  if (!d.challenges.length) y = empty('No challenge this month. Next month has room for one.', y);
  for (const c of d.challenges.slice(0, 4)) {
    const status = c.status === 'won' ? 'Won' : c.status === 'lost' ? 'Missed' : `${c.progress}% there`;
    y = row(y, c.title, status, undefined, { color: c.status === 'won' ? C.positive : c.status === 'lost' ? C.negative : C.text2 });
  }

  y = section('Badges', y + 10, d.badges.length ? `${d.badges.length} new` : undefined);
  if (!d.badges.length) empty('No new badges this month.', y);
  let bx = M;
  for (const badge of d.badges.slice(0, 6)) {
    const width = t.widthOf(badge, 9, 'bold') + 22;
    if (bx + width > M + W) {
      bx = M;
      y += 28;
    }
    doc.roundedRect(bx, y, width, 21, 10.5).fill(C.surface3);
    t.line(badge, bx + 11, y + 5, { size: 9, face: 'bold', color: C.brand });
    bx += width + 8;
  }

  // --- 5. Friends and the note ----------------------------------------------
  newPage();
  y = heading('Friends, and a note', 48);
  const { friends } = d;
  y = section(`Settled in ${monthName(d.month)}`, y);
  if (!friends.settled.length) y = empty('No paybacks either way this month.', y);
  for (const s of friends.settled.slice(0, 3)) {
    const parts = [s.received > 0 ? `paid you ${money(s.received, s.currency)}` : '', s.paid > 0 ? `you paid ${money(s.paid, s.currency)}` : ''].filter(Boolean);
    y = row(y, s.name, parts.join(' · '));
  }

  y = section('Still open', y + 10, friends.open.length ? `Today: you’re owed ${money(friends.owedToYou)}, you owe ${money(friends.youOwe)}` : undefined);
  if (!friends.open.length) y = empty('All square. Nobody owes anybody.', y);
  for (const o of friends.open.slice(0, 5)) {
    const due = o.due ? ` · ${o.overdue ? 'overdue since' : 'due'} ${shortDate(o.due)}` : '';
    y = row(y, o.youOwe ? `You owe ${o.name}` : `${o.name} owes you`, money(o.amount, o.currency), `${o.reason}${due}`, { subColor: o.overdue ? C.negative : C.text3 });
  }
  if (friends.open.length > 5) y = empty(`Plus ${friends.open.length - 5} more in the app.`, y);

  // The note sits in what's left of the page; the caps above keep enough room for it.
  y += 18;
  const inner = W - 48;
  const body = t.wrap(note.note, inner, 11.5, 'sans', 9).length * 17.25;
  const tip = t.wrap(note.suggestion, inner - 28, 10.5, 'bold', 4).length * 15.75;
  const height = 24 + 30 + body + 14 + tip + 38 + 16;
  card(M, y, W, height);
  t.line('A note from Future You', M + 24, y + 20, { face: 'display', size: 16, color: C.brand });
  t.paragraph(note.note, M + 24, y + 52, inner, { size: 11.5, color: C.text, maxLines: 9 });
  const ty = y + 52 + body + 14;
  doc.roundedRect(M + 24, ty, inner, tip + 36, 10).fill(C.surface2);
  t.line('ONE THING TO TRY', M + 38, ty + 10, { size: 8, face: 'bold', color: C.brandSoft });
  t.paragraph(note.suggestion, M + 38, ty + 26, inner - 28, { size: 10.5, face: 'bold', color: C.text, maxLines: 4 });

  doc.end();
  return done;
}

// Every everyday job is at most two taps from Home, on a phone. Typing and saving come after that.
// Usage: [BASE_URL=https://billtrack-ten.vercel.app] node scripts/smoke-taps.mjs
import { chromium } from 'playwright';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const MAX_TAPS = 2;

const button = (name) => (page) => page.getByRole('button', { name }).first();
const link = (name) => (page) => page.getByRole('link', { name }).first();
const tab = (name) => (page) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });
const add = (page) => page.getByRole('button', { name: /^add/i }).first();
const menu = button('Open menu');

/** What to tap, in order, and what must be there afterwards. */
const JOBS = [
  ['add an expense', [add, button(/^Add manually/)], (p) => p.locator('#txn-merchant')],
  ['speak an expense', [add, button(/^Speak it/)], (p) => p.getByRole('button', { name: /try a sample/i })],
  ['split a bill', [add, button(/^Split a bill/)], (p) => p.getByRole('dialog').getByLabel(/amount|total/i).first()],
  ['write down a loan', [add, button(/^Lent or borrowed/)], (p) => p.getByRole('dialog').getByLabel(/amount/i).first()],
  ['see who owes me', [tab(/^Friends/)], (p) => p.getByText('Leo Brandt').first()],
  ['nudge a late friend', [link(/^Leo Brandt pays you/)], (p) => p.getByRole('button', { name: /nudge/i }).first()],
  ['settle up', [tab(/^Friends/), button(/^Leo Brandt|^Settle up/)], (p) => p.getByRole('button', { name: /settle|record|paid/i }).first()],
  ['can I afford this?', [tab(/^Future/)], (p) => p.getByLabel('Price')],
  ['start a challenge', [tab(/^Goals/), (p) => p.getByRole('tab', { name: 'Challenges' })], (p) => p.getByRole('button', { name: /take it on/i }).first()],
  ['set an auto-save rule', [tab(/^Goals/), (p) => p.getByRole('tab', { name: 'Auto-save' })], (p) => p.getByRole('button', { name: 'New rule' })],
  ['last month’s food spending', [link(/full report/i), button('Previous month')], (p) => p.getByText('Food & Groceries').or(p.getByText('Groceries')).first()],
  ['the monthly PDF', [link(/full report/i)], (p) => p.getByRole('button', { name: /pdf/i }).first()],
  ['add a friend', [tab(/^Friends/), button('Add friend')], (p) => p.getByRole('dialog').getByRole('textbox').first()],
  ['change currency', [menu, link(/^Currency/)], (p) => p.locator('#currency')],
  ['change the theme', [menu], (p) => p.getByRole('button', { name: /switch to light theme/i })],
];

const browser = await chromium.launch();
const { token } = await (await fetch(`${base}/api/demo/start`, { method: 'POST' })).json();
let failed = 0;

async function run([job, taps, goal]) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
  await context.addInitScript((t) => localStorage.setItem('vireo_token', t), token);
  const page = await context.newPage();
  try {
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    for (const target of taps) await target(page).tap({ timeout: 20_000 });
    await goal(page).waitFor({ timeout: 20_000 });
    const ok = taps.length <= MAX_TAPS;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${taps.length} tap${taps.length === 1 ? '' : 's'}: ${job}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${job}: ${err.message.split('\n').slice(0, 3).join(' ')}`);
  }
  await context.close();
}

// Four phones at a time.
const queue = [...JOBS];
await Promise.all(Array.from({ length: 4 }, async () => { for (let next; (next = queue.shift()); ) await run(next); }));
await browser.close();
console.log(failed ? `\n${failed} job(s) take too long or lead nowhere` : '\nall within two taps');
process.exit(failed ? 1 : 0);

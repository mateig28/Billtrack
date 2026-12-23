// Playwright end-to-end test for Smart Input, run on fresh demo sessions:
// recurring rules, statement import (preset + AI mapping, duplicates, undo) and Snap & Track.
// Usage: BASE_URL=http://localhost:5173 node scripts/smoke-smart.mjs [label]
// Screenshots go to docs/screenshots/<label>/ (git-ignored). Exits 1 on failures or console errors.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { demoLogin } from './demo-login.mjs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const label = process.argv[2] ?? 'smart';
const outDir = fileURLToPath(new URL(`../docs/screenshots/${label}/`, import.meta.url));
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const problems = [];
const check = (ok, message) => {
  console.log(`${ok ? '  ok ' : 'FAIL '} ${message}`);
  if (!ok) problems.push(message);
};

async function open(theme, width) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 812 : 900 } });
  await context.addInitScript((t) => localStorage.setItem('vireo-theme', t), theme);
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && problems.push(`[${theme} ${width}] console: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`[${theme} ${width}] pageerror: ${e.message}`));
  const token = await demoLogin(page, base);
  const headers = { Authorization: `Bearer ${token}` };
  const api = async (method, path, data) => {
    const res = await page.request.fetch(`${base}/api${path}`, { method, headers, data });
    const body = await res.json().catch(() => null);
    if (!res.ok()) throw new Error(`${method} ${path} → ${res.status()} ${JSON.stringify(body)}`);
    return body;
  };
  const shot = async (name) => {
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 0, `${name} ${theme} ${width}: no horizontal scroll`);
    await page.screenshot({ path: `${outDir}${name}-${theme}-${width}.png`, fullPage: true });
  };
  return { context, page, api, shot };
}

async function importSample(page) {
  await page.goto(`${base}/import`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /sample statement/i }).click();
  await page.getByRole('button', { name: /looks right/i }).click({ timeout: 45_000 });
  await page.getByRole('button', { name: /^(Import \d+|Pick something)/ }).waitFor({ timeout: 70_000 });
}

await Promise.all([['dark', 375], ['light', 1280], ['light', 375], ['dark', 1280]].map(async ([theme, width]) => {
  console.log(`\n== ${theme} ${width}`);
  const { context, page, api, shot } = await open(theme, width);
  try {
    // Recurring + subscriptions
    await page.goto(`${base}/activity?tab=recurring`, { waitUntil: 'networkidle' });
    await shot('recurring');
    await page.goto(`${base}/activity?tab=subscriptions`, { waitUntil: 'networkidle' });
    await shot('subscriptions');
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    await shot('home');

    // Backfill happens once: a monthly rule starting ~3 months ago
    const categories = await api('GET', '/finance/categories');
    const expense = categories.find((c) => c.type === 'expense');
    const start = new Date(Date.now() - 75 * 86_400_000).toISOString().slice(0, 10);
    await api('POST', '/recurring', { type: 'expense', name: 'QA rent', amount: 11.11, categoryId: expense.id, frequency: 'monthly', nextDate: start });
    const count = async () => {
      let total = 0;
      for (let i = 0; i < 4; i++) {
        const d = new Date();
        d.setUTCDate(1);
        d.setUTCMonth(d.getUTCMonth() - i);
        const list = await api('GET', `/finance/transactions?month=${d.getUTCMonth() + 1}&year=${d.getUTCFullYear()}&limit=2000`);
        total += list.data.filter((t) => t.amount === 11.11).length;
      }
      return total;
    };
    await api('GET', '/recurring');
    const first = await count();
    await api('GET', '/recurring');
    const second = await count();
    check(first === 3 && second === 3, `recurring backfill is exactly once (${first} then ${second}, expected 3)`);

    // Import the sample statement
    await importSample(page);
    await shot('import-review');
    const importButton = page.getByRole('button', { name: /^Import \d+/ });
    console.log(`     ${await importButton.textContent()}`);
    await importButton.click();
    await page.getByRole('button', { name: /undo import/i }).waitFor({ timeout: 45_000 });
    await shot('import-done');

    // Same file again imports nothing
    await importSample(page);
    check(await page.getByRole('button', { name: /pick something/i }).isVisible(), 're-import finds 0 new rows');
    await shot('import-again');

    // Undo
    const before = await api('GET', '/import/batches');
    await api('DELETE', `/import/batches/${before[0].id}`);
    const after = await api('GET', '/import/batches');
    check(after.length === before.length - 1, 'undo removes the batch');

    // Snap the sample receipt
    await page.goto(`${base}/snap`, { waitUntil: 'networkidle' });
    await shot('snap-capture');
    await page.getByTestId('snap-sample').click();
    await page.getByTestId('snap-receipt-review').or(page.getByTestId('snap-problem')).waitFor({ timeout: 80_000 });
    const read = await page.getByTestId('snap-receipt-review').isVisible();
    check(read, 'sample receipt is read');
    if (read) {
      await shot('snap-review');
      await page.getByTestId('snap-split-toggle').click();
      await shot('snap-split');
      await page.getByTestId('snap-split-toggle').click();
      await page.getByTestId('snap-save').click();
      await page.getByTestId('snap-success').waitFor({ timeout: 30_000 });
      await shot('snap-done');
    }
  } catch (err) {
    check(false, `[${theme} ${width}] ${err.message.split('\n')[0]}`);
    await page.screenshot({ path: `${outDir}failed-${theme}-${width}.png`, fullPage: true });
  }
  await context.close();
}));

await browser.close();
if (problems.length) {
  console.log(`\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`\nOK → docs/screenshots/${label}/`);

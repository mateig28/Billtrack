// Interaction smoke test for the app shell: Add sheet → manual transaction, profile sheet, theme persistence.
// Usage: BASE_URL=http://localhost:5173 QA_USER=qa QA_PASSWORD=... node scripts/smoke-shell.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const outDir = fileURLToPath(new URL('../docs/screenshots/shell/', import.meta.url));
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const problems = [];
const page = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
await page.locator('input').nth(0).fill(process.env.QA_USER);
await page.locator('input[type="password"]').first().fill(process.env.QA_PASSWORD);
await page.locator('button[type="submit"]').click();
await page.waitForURL(`${base}/`);

// Add sheet
await page.getByRole('button', { name: 'Add', exact: true }).click();
await page.getByText('Add manually').waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: outDir + 'add-sheet-375.png' });
await page.getByText('Add manually').click();
await page.waitForTimeout(400);
await page.screenshot({ path: outDir + 'add-manual-375.png' });
const note = `Smoke ${Date.now()}`;
await page.locator('input[type="number"], input[inputmode="decimal"]').first().fill('12.5');
await page.locator('.cat-btn').first().waitFor();
await page.locator('.cat-btn').first().click();
const noteToggle = page.getByText(/Details/);
if (await noteToggle.count()) await noteToggle.first().click();
const noteInput = page.locator('input[placeholder*="ote" i], textarea').first();
if (await noteInput.count()) await noteInput.fill(note);
await page.getByRole('button', { name: /Add expense/ }).click();
await page.waitForTimeout(1500);
await page.goto(`${base}/activity`, { waitUntil: 'networkidle' });
const listed = await page.getByText('12.50').count();
if (!listed) problems.push('new transaction not visible in Activity');

// Profile sheet + theme toggle persists across reload
await page.getByRole('button', { name: 'Open menu' }).click();
await page.getByRole('link', { name: 'Budgets' }).waitFor();
await page.screenshot({ path: outDir + 'profile-sheet-375.png' });
await page.getByRole('button', { name: /Switch to light theme/ }).click();
await page.reload({ waitUntil: 'networkidle' });
const theme = await page.evaluate(() => document.documentElement.dataset.theme);
if (theme !== 'light') problems.push(`theme after reload: ${theme}`);
await page.getByRole('button', { name: 'Open menu' }).click();
await page.getByRole('link', { name: 'Budgets' }).click();
await page.waitForURL(`${base}/budgets`);

await browser.close();
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log('OK: add sheet, manual transaction, profile sheet, theme persistence');

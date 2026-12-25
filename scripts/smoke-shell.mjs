// App shell on a fresh demo session, at 375 px: Add sheet → transaction typed by hand, menu, theme that survives a
// reload, a server hiccup that must not sign anyone out, and a session that really did end.
// Usage: [BASE_URL=http://localhost:5173] node scripts/smoke-shell.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { demoLogin } from './demo-login.mjs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const outDir = fileURLToPath(new URL('../docs/screenshots/shell/', import.meta.url));
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const problems = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) problems.push(what);
};
// Service workers would answer some requests themselves and hide them from page.route below.
const page = await (await browser.newContext({ viewport: { width: 375, height: 812 }, serviceWorkers: 'block' })).newPage();
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

try {
  await demoLogin(page, base);
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });

  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByText('Add manually').click();
  await page.locator('#txn-amount').fill('1,234.50');
  await page.getByRole('radio', { name: 'Groceries' }).click();
  await page.locator('#txn-merchant').fill('Smoke Market');
  await page.screenshot({ path: outDir + 'add-manual-375.png' });
  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByText('Added. Nice and tidy.').waitFor();
  await page.goto(`${base}/activity`, { waitUntil: 'networkidle' });
  check((await page.getByText('Smoke Market').count()) > 0 && (await page.getByText('1,234.50').count()) > 0, 'a transaction typed as “1,234.50” lands in Activity');

  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'Import a statement' }).waitFor();
  await page.screenshot({ path: outDir + 'profile-sheet-375.png' });
  await page.getByRole('button', { name: /Switch to light theme/ }).click();
  await page.reload({ waitUntil: 'networkidle' });
  check((await page.evaluate(() => document.documentElement.dataset.theme)) === 'light', 'the theme survives a reload');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Activity' }).click();
  await page.getByRole('navigation', { name: 'Activity' }).getByRole('link', { name: 'Budgets' }).click();
  await page.waitForURL(`${base}/budgets`);
  check(true, 'Budgets is a tab of Activity');

  await page.route('**/api/auth/me', (r) => r.fulfill({ status: 503, body: '{}' }));
  await page.reload();
  await page.getByText('Can’t reach Vireo').waitFor();
  await page.screenshot({ path: outDir + 'unreachable-375.png' });
  await page.unroute('**/api/auth/me');
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('button', { name: 'Open menu' }).waitFor();
  check(new URL(page.url()).pathname === '/budgets', 'a server hiccup keeps you signed in, on the same page');

  await page.route('**/api/finance/goals', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"Your session has expired. Please log in again."}' }));
  await page.goto(`${base}/goals`);
  await page.waitForURL(`${base}/welcome`);
  check((await page.evaluate(() => localStorage.getItem('vireo_token'))) === null, 'an expired session goes back to the landing page');
} catch (err) {
  problems.push(`stopped early: ${err.message.split('\n')[0]}`);
  await page.screenshot({ path: outDir + 'failed.png' });
}

await browser.close();
console.log(problems.length ? problems.join('\n') : 'OK: app shell');
process.exit(problems.length ? 1 : 0);

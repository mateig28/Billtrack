// Captures "before" screenshots of the original Billtrack (baseline-demo deployment).
// Usage: BASELINE_URL=https://... BASELINE_DEMO_PASSWORD=... node scripts/capture-before.mjs
// ONLY=en writes the English Before → After set (phone screen only, no admin) to docs/before/en/.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = process.env.BASELINE_URL;
const password = process.env.BASELINE_DEMO_PASSWORD;
if (!base || !password) throw new Error('BASELINE_URL and BASELINE_DEMO_PASSWORD are required');

const pairs = process.env.ONLY === 'en';
const outDir = new URL(pairs ? '../docs/before/en/' : '../docs/before/', import.meta.url);
mkdirSync(outDir, { recursive: true });

const viewports = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'desktop', width: 1280, height: 800 },
];

const browser = await chromium.launch();
const errors = [];

for (const vp of pairs ? viewports.slice(0, 1) : viewports) {
  const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(`${vp.name}: ${m.text()}`));
  const shot = async (name) => {
    await page.waitForTimeout(900);
    await page.screenshot({ path: fileURLToPath(new URL(`${name}-${vp.name}.png`, outDir)), fullPage: !pairs });
    console.log(`saved ${name}-${vp.name}.png`);
  };

  await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
  await shot('01-login');
  await page.locator('input').nth(0).fill('demo');
  await page.locator('input').nth(1).fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(`${base}/`);
  await page.waitForLoadState('networkidle');
  await shot('02-dashboard');

  await page.locator('.fab-main').click();
  await shot('03-add-menu');
  await page.locator('.fab-btn.expense').click();
  await shot('04-add-expense-form');
  await page.keyboard.press('Escape');
  await page.goto(`${base}/transactions`, { waitUntil: 'networkidle' });
  await shot('05-transactions');

  await page.locator('.txn-main').first().click();
  await shot('06-transaction-detail');
  await page.goto(`${base}/transactions`, { waitUntil: 'networkidle' });
  await page.getByText(/Planificate|Planned/).first().click();
  await page.waitForLoadState('networkidle');
  await shot('07-planned');

  await page.goto(`${base}/savings`, { waitUntil: 'networkidle' });
  await shot('08-savings-goals-budgets');
  await page.goto(`${base}/settings`, { waitUntil: 'networkidle' });
  await shot('09-settings');
  if (!pairs) {
    await page.goto(`${base}/admin`, { waitUntil: 'networkidle' });
    await shot('10-admin');
  }

  await context.close();
}

await browser.close();
if (errors.length) console.log('Console errors:\n' + errors.join('\n'));

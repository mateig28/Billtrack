// The long history, on a fresh demo: search and endless scroll in Activity, report ranges and comparisons,
// completed goals. The numbers on screen are checked against the API.
// Usage: BASE_URL=http://localhost:5173 node scripts/smoke-history.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const out = fileURLToPath(new URL('../docs/screenshots/history/', import.meta.url));
mkdirSync(out, { recursive: true });
const problems = [];
const check = (ok, name) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) problems.push(name);
};

const browser = await chromium.launch();
const { token } = await (await fetch(`${base}/api/demo/start`, { method: 'POST' })).json();
const get = async (path) => (await fetch(`${base}/api${path}`, { headers: { Authorization: `Bearer ${token}` } })).json();

async function run(width, theme) {
  const tag = `${width}-${theme}`;
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 812 : 900 }, locale: 'en-IE' });
  await context.addInitScript(([t, th]) => { localStorage.setItem('vireo_token', t); localStorage.setItem('vireo-theme', th); }, [token, theme]);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('console', (m) => m.type() === 'error' && problems.push(`[${tag}] console: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`[${tag}] pageerror: ${e.message}`));
  const shot = async (name) => {
    await page.waitForFunction(() => !document.querySelector('main [aria-busy="true"]'));
    await page.waitForTimeout(900); // charts draw in
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 0) problems.push(`[${tag}] ${name}: ${wide}px sideways scroll`);
    if (/NaN|undefined|Infinity/.test(await page.locator('body').innerText())) problems.push(`[${tag}] ${name}: broken value`);
    await page.screenshot({ path: `${out}${name}-${tag}.png`, fullPage: name !== 'activity-all' });
  };
  const count = async () => Number((await page.getByTestId('history-count').innerText()).replace(/\D/g, ''));
  const counted = () => page.waitForFunction(() => /\d/.test(document.querySelector('[data-testid="history-count"]')?.textContent ?? ''));
  try {
    await page.goto(`${base}/activity`);
    await page.getByRole('button', { name: 'All history' }).click();
    await counted();
    const everything = await get('/finance/transactions?limit=1');
    check((await count()) === everything.pagination.total && everything.pagination.total > 900, `[${tag}] all history: ${everything.pagination.total} transactions`);
    await shot('activity-all');
    const rows = () => page.locator('main section ul > li').count();
    const before = await rows();
    for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 20_000); await page.waitForTimeout(900); }
    check((await rows()) >= before + 50, `[${tag}] scrolling loads more (${before} → ${await rows()})`);

    await page.getByLabel('Search transactions').fill('flixbox');
    await page.waitForFunction((n) => { const c = document.querySelector('[data-testid="history-count"]')?.textContent ?? ''; return /found/.test(c) && Number(c.replace(/\D/g, '')) < n; }, everything.pagination.total);
    const found = await get('/finance/transactions?limit=1&q=flixbox');
    check((await count()) === found.pagination.total && found.pagination.total >= 10, `[${tag}] search reaches back: ${found.pagination.total} FlixBox charges`);
    await shot('activity-search');
    await page.getByLabel('Search transactions').fill('zzzz nothing');
    await page.getByText('No matches').waitFor();
    await page.getByRole('button', { name: 'By month' }).click();
    await page.getByRole('button', { name: 'Previous month' }).waitFor();

    await page.goto(`${base}/reports`);
    await page.getByTestId('range-summary').waitFor();
    check((await page.getByText('a year ago').count()) >= 3, `[${tag}] 6M compares with a year ago`);
    await page.getByText('Last year', { exact: true }).click();
    await page.getByTestId('biggest-changes').getByText('Food Delivery').waitFor();
    await shot('reports');
    for (const [label, range] of [['3M', '3'], ['12M', '12'], ['All', 'all']]) {
      const done = page.waitForResponse((r) => r.url().includes(`range=${range}`));
      await page.getByRole('radiogroup', { name: 'Trend range' }).getByText(label, { exact: true }).click();
      const o = await (await done).json();
      check(o.points.length === o.months && (range === 'all' ? o.months >= 17 : o.months === Number(range)), `[${tag}] ${label}: ${o.months} months`);
      const sum = (k) => o.points.reduce((s, p) => s + p[k], 0);
      check(Math.abs(sum('totalIncome') - o.totals.income) < 0.01, `[${tag}] ${label}: the months add up to the total`);
    }
    await shot('reports-all');

    await page.goto(`${base}/goals`);
    await page.getByRole('heading', { name: 'Completed' }).waitFor();
    for (const g of ['Move-in fund', 'Bike', 'Rail trip']) check(await page.getByText(g, { exact: false }).first().isVisible(), `[${tag}] completed goal: ${g}`);
    check((await page.getByText(/^Reached /).count()) === 3, `[${tag}] each with its date`);
    await shot('goals');
  } catch (err) {
    problems.push(`[${tag}] ${err.message.split('\n').slice(0, 3).join(' | ')}`);
    await page.screenshot({ path: `${out}fail-${tag}.png` });
  }
  await context.close();
}

await Promise.all([run(375, 'dark'), run(1280, 'light')]);
await fetch(`${base}/api/auth/me`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('\nHistory: all there, all findable.');

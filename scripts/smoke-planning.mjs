// Run 5 happy path on a fresh demo session: Home feed, Forecast + Can I afford it, Impulse Guard,
// subscription detector and Roast, at 375px and 1280px in both themes.
// Usage: BASE_URL=http://localhost:5173 node scripts/smoke-planning.mjs [label]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { demoLogin } from './demo-login.mjs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const outDir = fileURLToPath(new URL(`../docs/screenshots/${process.argv[2] ?? 'planning'}/`, import.meta.url));
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const problems = [];

// Every theme and width has its own demo, so they run side by side.
await Promise.all(
  [['dark', 375], ['dark', 1280], ['light', 375], ['light', 1280]].map(async ([theme, width]) => {
    const tag = `${theme}-${width}`;
    const context = await browser.newContext({ viewport: { width, height: width < 600 ? 812 : 900 }, acceptDownloads: true });
    await context.addInitScript((t) => localStorage.setItem('vireo-theme', t), theme);
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'error' && problems.push(`[${tag}] console: ${m.text()}`));
    page.on('pageerror', (e) => problems.push(`[${tag}] pageerror: ${e.message}`));
    const shot = (name) => page.screenshot({ path: `${outDir}${name}-${tag}.png` });
    const go = (path) => page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
    const sane = async (where) => {
      const text = await page.locator('body').innerText();
      if (/NaN|undefined|Infinity|\[object/.test(text)) problems.push(`[${tag}] ${where}: broken value on screen`);
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) problems.push(`[${tag}] ${where}: horizontal scroll`);
    };
    const step = async (name, fn) => {
      try {
        await fn();
        await sane(name);
      } catch (err) {
        problems.push(`[${tag}] ${name}: ${err.message.split('\n')[0]}`);
        await shot(`fail-${name}`);
      }
    };

    await demoLogin(page, base);

    await step('home', async () => {
      await go('/');
      const feed = page.getByRole('region', { name: 'Insights' });
      await feed.waitFor();
      const count = await feed.getByRole('button', { name: /^Dismiss:/ }).count();
      if (count < 4) throw new Error(`only ${count} insights`);
      await shot('home');
      await feed.getByRole('button', { name: /^Dismiss: Still want it/ }).click();
      await feed.getByText('Still want it?').waitFor({ state: 'detached' });
    });

    await step('afford', async () => {
      await go('/future?tab=forecast');
      for (const [price, title] of [['20', 'Yes, comfortably'], ['120', 'Yes, but tight'], ['900', 'Not yet']]) {
        await page.getByLabel('Price').fill(price);
        await page.getByRole('button', { name: 'Check it' }).click();
        await page.getByText(title, { exact: true }).waitFor();
      }
      await page.getByRole('button', { name: /Plan it/ }).click();
      await page.getByText(/Your forecast already counts it/).waitFor();
      await shot('afford');
    });

    await step('wishlist', async () => {
      await go('/wishlist');
      await page.getByRole('article', { name: 'Mechanical keyboard' }).getByRole('button', { name: 'Let it go' }).click();
      await page.getByText(/Future you just smiled/).first().waitFor();
      await page.getByText('€721.00').first().waitFor();
      await shot('wishlist');
    });

    await step('subscriptions', async () => {
      await go('/activity?tab=subscriptions');
      await page.getByText('FlixBox', { exact: true }).first().waitFor();
      await page.getByText('CloudNest', { exact: true }).first().waitFor();
      await page.getByRole('button', { name: 'Track it' }).first().click();
      await page.getByText(/Spotted 1 possible/).waitFor();
      await shot('subscriptions');
    });

    await step('roast', async () => {
      await go('/');
      // On phones the extras wait behind one tap.
      const more = page.getByRole('button', { name: 'More of your month' });
      if (await more.isVisible()) await more.click();
      await page.getByRole('button', { name: 'Roast me', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('button', { name: /Roast/ }).last().click();
      await dialog.getByRole('button', { name: /Save image/ }).waitFor({ timeout: 45_000 });
      const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /Save image/ }).click()]);
      await file.saveAs(`${outDir}roast-card-${tag}.png`);
      await shot('roast');
    });

    await context.close();
  }),
);

await browser.close();
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log('OK: planning flows × 2 themes × 2 widths');

// Playwright smoke test: logs in and visits the main pages at 375px and 1280px, in dark and light theme.
// Usage: BASE_URL=http://localhost:5173 [DEMO=1 | QA_USER=qa QA_PASSWORD=...] [PATHS=/,/activity] [WIDTHS=375,768,1280] node scripts/smoke.mjs [label]
// DEMO=1 starts a fresh demo session (Alex). Without DEMO/QA_USER the pages are visited logged out (e.g. PATHS=/welcome).
// Screenshots go to docs/screenshots/<label>/ (git-ignored). Exits 1 on console errors or failed pages.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { demoLogin } from './demo-login.mjs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const user = process.env.QA_USER;
const password = process.env.QA_PASSWORD;
const label = process.argv[2] ?? 'smoke';
const defaultPaths = ['/', '/activity', '/future', '/wishlist', '/import', '/snap', '/budgets', '/goals', '/reports', '/settings', '/admin'];
const paths = process.env.PATHS ? process.env.PATHS.split(',') : defaultPaths;
const widths = (process.env.WIDTHS ?? '375,1280').split(',').map(Number);
const demo = process.env.DEMO === '1';

const outDir = fileURLToPath(new URL(`../docs/screenshots/${label}/`, import.meta.url));
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const problems = [];

const views = widths.flatMap((w) => ['dark', 'light'].map((theme) => ({ theme, vp: { name: String(w), width: w, height: w < 600 ? 812 : 900 } })));
// Every theme and width runs in its own browser context, side by side.
await Promise.all(
  views.map(async ({ theme, vp }) => {
    const context = await browser.newContext({ viewport: vp });
    await context.addInitScript((t) => localStorage.setItem('vireo-theme', t), theme);
    const page = await context.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`[${theme} ${vp.name}] console: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`[${theme} ${vp.name}] pageerror: ${e.message}`));

    if (demo) {
      await demoLogin(page, base);
    } else if (user && password) {
      await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
      await page.locator('input').nth(0).fill(user);
      await page.locator('input[type="password"]').first().fill(password);
      await page.locator('button[type="submit"]').click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
    }

    for (const p of paths) {
      const res = await page.goto(`${base}${p}`, { waitUntil: 'networkidle' });
      if (!res || res.status() >= 400) problems.push(`[${theme} ${vp.name}] ${p} → HTTP ${res?.status()}`);
      await page.waitForTimeout(500);
      const name = `${p === '/' ? 'home' : p.slice(1).replace(/[/?=]+/g, '-')}-${theme}-${vp.name}.png`;
      await page.screenshot({ path: outDir + name, fullPage: true });
    }
    await context.close();
  }),
);

await browser.close();
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log(`OK: ${paths.length} pages × 2 themes × ${widths.length} widths → docs/screenshots/${label}/`);

// Playwright smoke test: logs in and visits the main pages at 375px and 1280px, in dark and light theme.
// Usage: BASE_URL=http://localhost:5173 QA_USER=qa QA_PASSWORD=... [PATHS=/,/activity] node scripts/smoke.mjs [label]
// Without QA_USER the pages are visited logged out (e.g. PATHS=/dev/ui).
// Screenshots go to docs/screenshots/<label>/ (git-ignored). Exits 1 on console errors or failed pages.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const user = process.env.QA_USER;
const password = process.env.QA_PASSWORD;
const label = process.argv[2] ?? 'smoke';
const defaultPaths = ['/', '/activity', '/future', '/wishlist', '/import', '/snap', '/budgets', '/goals', '/reports', '/settings', '/admin'];
const paths = process.env.PATHS ? process.env.PATHS.split(',') : defaultPaths;

const outDir = fileURLToPath(new URL(`../docs/screenshots/${label}/`, import.meta.url));
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const problems = [];

for (const theme of ['dark', 'light']) {
  for (const vp of [{ name: '375', width: 375, height: 812 }, { name: '1280', width: 1280, height: 800 }]) {
    const context = await browser.newContext({ viewport: vp });
    await context.addInitScript((t) => localStorage.setItem('vireo-theme', t), theme);
    const page = await context.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`[${theme} ${vp.name}] console: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`[${theme} ${vp.name}] pageerror: ${e.message}`));

    if (user && password) {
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
      const name = `${p === '/' ? 'home' : p.slice(1).replace(/\//g, '-')}-${theme}-${vp.name}.png`;
      await page.screenshot({ path: outDir + name, fullPage: true });
    }
    await context.close();
  }
}

await browser.close();
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log(`OK: ${paths.length} pages × 2 themes × 2 widths → docs/screenshots/${label}/`);

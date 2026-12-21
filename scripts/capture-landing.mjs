// Captures the Home screen of a fresh demo session for the landing page phone mockup.
// Usage: BASE_URL=http://localhost:5173 node scripts/capture-landing.mjs → client/public/landing/home-{dark,light}.png
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { demoLogin } from './demo-login.mjs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const browser = await chromium.launch();
for (const theme of ['dark', 'light']) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await context.addInitScript((t) => localStorage.setItem('vireo-theme', t), theme);
  const page = await context.newPage();
  await demoLogin(page, base);
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  // Marketing shot: leave out the demo banner
  await page.evaluate(() => document.querySelector('[data-demo-banner]')?.remove());
  await page.screenshot({ path: fileURLToPath(new URL(`../client/public/landing/home-${theme}.png`, import.meta.url)) });
  await context.close();
}
await browser.close();
console.log('ok');

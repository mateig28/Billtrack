// Captures the Home screen of a fresh demo session for the landing page phone mockup.
// Usage: BASE_URL=http://localhost:5173 node scripts/capture-landing.mjs → client/public/landing/home-{dark,light}.webp
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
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
  // Twice the size the phone frame is shown at, as WebP, so the landing page stays quick.
  await sharp(await page.screenshot()).resize(560).webp({ quality: 82 }).toFile(fileURLToPath(new URL(`../client/public/landing/home-${theme}.webp`, import.meta.url)));
  await context.close();
}
await browser.close();
console.log('ok');

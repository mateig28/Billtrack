// Devpost gallery and README screenshots, taken from a fresh demo session.
// Usage: BASE_URL=https://billtrack-ten.vercel.app node scripts/capture-submission.mjs
// Writes docs/submission/screenshots/*.png (phone shots in a simple frame, two desktop shots).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { demoLogin } from './demo-login.mjs';

const base = (process.env.BASE_URL ?? 'https://billtrack-ten.vercel.app').replace(/\/$/, '');
const out = fileURLToPath(new URL('../docs/submission/screenshots/', import.meta.url));
mkdirSync(out, { recursive: true });

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const browser = await chromium.launch();

async function session(viewport, theme, signedIn = true) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport === PHONE ? 2 : 1, reducedMotion: 'reduce' });
  await context.addInitScript((t) => {
    localStorage.setItem('vireo-theme', t);
    // Screenshots show the product, not the demo notice.
    addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>[data-demo-banner]{display:none!important}</style>'));
  }, theme);
  const page = await context.newPage();
  if (signedIn) await demoLogin(page, base);
  return page;
}

const go = async (page, path) => {
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600); // charts and count-ups settle
};

/** Phone screenshot inside a plain rounded frame with a transparent surround. */
async function framed(page, name) {
  const shot = (await page.screenshot()).toString('base64');
  const frame = await browser.newPage({ viewport: { width: PHONE.width + 24, height: PHONE.height + 24 }, deviceScaleFactor: 2 });
  await frame.setContent(
    `<style>html,body{margin:0;background:transparent}div{margin:2px;padding:10px;width:390px;height:844px;background:rgb(24,28,26);border-radius:52px;box-shadow:0 0 0 2px rgb(92,104,98)}img{display:block;width:390px;height:844px;border-radius:42px}</style><div><img src="data:image/png;base64,${shot}"></div>`,
  );
  await frame.screenshot({ path: out + name, omitBackground: true });
  await frame.close();
  console.log(name);
}

const desktopShot = async (page, name) => {
  await page.screenshot({ path: out + name });
  console.log(name);
};

{
  const page = await session(PHONE, 'dark', false);
  await go(page, '/welcome');
  await framed(page, '01-landing.png');
}
{
  const page = await session(DESKTOP, 'dark');
  await go(page, '/');
  await desktopShot(page, '02-home.png');
  await go(page, '/future');
  await desktopShot(page, '05-future-you.png');
}
{
  const page = await session(PHONE, 'dark');
  // README Before → After pairs (not part of the gallery).
  await go(page, '/');
  await framed(page, 'after-home.png');
  await page.getByRole('button', { name: /^add/i }).first().click();
  await page.getByRole('button', { name: /add manually/i }).click();
  await page.waitForTimeout(800);
  await framed(page, 'after-add.png');

  await go(page, '/snap');
  await page.getByTestId('snap-sample').click();
  await page.getByTestId('snap-receipt-review').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(800);
  await framed(page, '03-snap.png');

  await go(page, '/import');
  await page.getByRole('button', { name: /sample statement/i }).click();
  await page.getByRole('button', { name: /looks right/i }).click({ timeout: 45_000 });
  await page.getByRole('button', { name: /^Import \d+/ }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(800);
  await framed(page, '04-import.png');

  await go(page, '/future?tab=forecast');
  await framed(page, '06-forecast.png');
  await go(page, '/wishlist');
  await framed(page, '07-wishlist.png');
  await go(page, '/activity?tab=subscriptions');
  await framed(page, '08-subscriptions.png');

  await go(page, '/');
  await page.getByRole('button', { name: 'Roast me', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Roast/ }).last().click();
  const save = dialog.getByRole('button', { name: /Save image/ });
  await save.waitFor({ timeout: 45_000 });
  const [file] = await Promise.all([page.waitForEvent('download'), save.click()]);
  await file.saveAs(`${out}09-roast.png`);
  console.log('09-roast.png');
}
{
  const page = await session(PHONE, 'light');
  await go(page, '/');
  await framed(page, '10-home-light.png');
}

await browser.close();

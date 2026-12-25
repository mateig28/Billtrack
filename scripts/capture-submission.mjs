// Devpost gallery and README screenshots, taken from a fresh demo session.
// Usage: BASE_URL=https://billtrack-ten.vercel.app node scripts/capture-submission.mjs
// Retake the landing page phone first (capture-landing.mjs) and deploy it.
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

// Every block has its own demo, so they run side by side.
await Promise.all([
  (async () => {
    const page = await session(PHONE, 'dark', false);
    await go(page, '/welcome');
    await framed(page, '01-landing.png');
  })(),
  (async () => {
    const page = await session(DESKTOP, 'dark');
    await go(page, '/');
    await desktopShot(page, '02-home.png');
    await go(page, '/future?tab=you');
    await desktopShot(page, '05-future-you.png');
  })(),
  (async () => {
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

    await go(page, '/future');
    await framed(page, '06-forecast.png');
    await go(page, '/future?tab=wishlist');
    await framed(page, '07-wishlist.png');
    await go(page, '/activity?tab=subscriptions');
    await framed(page, '08-subscriptions.png');

    await go(page, '/');
    await page.getByRole('button', { name: 'More of your month' }).click();
    await page.getByRole('button', { name: 'Roast me', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Roast/ }).last().click();
    const save = dialog.getByRole('button', { name: /Save image/ });
    await save.waitFor({ timeout: 45_000 });
    const [file] = await Promise.all([page.waitForEvent('download'), save.click()]);
    await file.saveAs(`${out}09-roast.png`);
    console.log('09-roast.png');
  })(),
  (async () => {
    const page = await session(PHONE, 'light');
    await go(page, '/');
    await framed(page, '10-home-light.png');
  })(),
  (async () => {
    // Asking from Home, with the answer in the side panel.
    const page = await session(DESKTOP, 'dark');
    await go(page, '/');
    await page.getByRole('button', { name: "What's my biggest money leak?" }).click();
    await page.getByText(/Still food delivery/).last().waitFor({ timeout: 45_000 });
    await page.waitForTimeout(1200);
    await desktopShot(page, '11-chat.png');
    await go(page, '/reports');
    await page.getByRole('radiogroup', { name: 'Trend range' }).getByText('All', { exact: true }).click();
    await page.getByText('Last year', { exact: true }).click();
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await desktopShot(page, '14-reports.png');
  })(),
  (async () => {
    // The setup needs a real account; it is deleted at the end.
    const page = await session(PHONE, 'dark', false);
    const username = `qa_shots_${Date.now().toString(36)}`;
    const res = await page.request.post(`${base}/api/auth/signup`, { data: { username, password: 'qa-password-123', adult: true } });
    const { token } = await res.json();
    await page.goto(`${base}/welcome`);
    await page.evaluate((t) => localStorage.setItem('vireo_token', t), token);
    try {
      const next = () => page.locator('button[type="submit"]').click();
      const at = (step) => page.locator(`[data-step="${step}"]`).waitFor();
      await page.goto(`${base}/onboarding`);
      await page.locator('#onb-name').fill('Sam');
      await page.locator('#onb-birth').fill(String(new Date().getFullYear() - 20));
      await next();
      await at('handle');
      await page.getByRole('button', { name: 'Skip', exact: true }).click();
      await at('situation');
      await page.getByRole('checkbox', { name: 'Student' }).click();
      await page.getByRole('checkbox', { name: 'Part-time job' }).click();
      await next();
      await at('living');
      await page.getByRole('radio', { name: 'In a shared flat' }).click();
      await next();
      await at('income');
      await page.getByRole('button', { name: 'Part-time job' }).click();
      await page.locator('#income-part_time-amount').fill('650');
      await next();
      await at('costs');
      await page.getByRole('button', { name: 'Rent', exact: true }).click();
      await page.locator('#costs-rent-amount').fill('300');
      await page.getByRole('button', { name: 'Music streaming' }).click();
      await page.locator('#costs-music-amount').fill('5.99');
      await next();
      await at('goals');
      await page.getByRole('button', { name: 'Emergency fund' }).click();
      await page.locator('#goal-emergency-target').fill('500');
      await next();
      await at('struggles');
      await page.getByRole('checkbox', { name: /Impulse buys/ }).click();
      await page.getByRole('checkbox', { name: /Running out/ }).click();
      await page.waitForTimeout(800);
      await page.evaluate(() => window.scrollTo(0, 0));
      await framed(page, '12-setup.png');
      await page.getByRole('button', { name: 'Set these budgets' }).click();
      await next();
      await at('logging');
      await page.getByRole('radio', { name: /Snap receipts/ }).click();
      await next();
      await at('tone');
      await page.getByRole('radio', { name: /Brutally honest/ }).click();
      await next();
      await at('look');
      await next();
      await page.getByTestId('setup-summary').waitFor();
      await page.waitForTimeout(800);
      await page.evaluate(() => window.scrollTo(0, 0));
      await framed(page, '13-setup-ready.png');
    } finally {
      await page.request.delete(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    }
  })(),
  (async () => {
    const page = await session(PHONE, 'dark');
    await go(page, '/friends');
    await framed(page, '15-friends.png');
    await go(page, '/goals?tab=challenges');
    await framed(page, '17-challenges.png');
    await go(page, '/future?tab=calendar');
    await framed(page, '18-calendar.png');
    await go(page, '/');
    await page.getByRole('button', { name: /^add/i }).first().click();
    await page.getByRole('button', { name: /^Speak it/ }).click();
    await page.getByRole('button', { name: /try a sample/i }).click();
    await page.getByRole('button', { name: /^save/i }).first().waitFor();
    await page.waitForTimeout(800);
    await framed(page, '16-voice.png');
  })(),
]);

await browser.close();

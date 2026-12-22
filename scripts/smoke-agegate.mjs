// Accounts from before the age check: asked once at the next login, under 18 blocked, then never again.
// Local only: it writes such accounts straight into the dev database, and removes them afterwards.
// Usage (dev server running): DATABASE_URL=$DEV_DATABASE_URL node scripts/smoke-agegate.mjs
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
if (!/\/\/localhost[:/]/.test(`${base}/`) || !/schema=dev\b/.test(process.env.DATABASE_URL ?? '')) {
  throw new Error('Run against localhost with DATABASE_URL pointing at the dev schema.');
}
const require = createRequire(new URL('../server/package.json', import.meta.url));
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const prisma = new PrismaClient();
const out = fileURLToPath(new URL('../docs/screenshots/agegate/', import.meta.url));
mkdirSync(out, { recursive: true });

const PASSWORD = 'qa-password-123';
const thisYear = new Date().getFullYear();
const made = [];
const problems = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) problems.push(what);
};

async function account(tag, data) {
  const user = await prisma.user.create({
    data: { username: `qa_${tag}_${Date.now().toString(36)}`.slice(0, 20), passwordHash: await bcrypt.hash(PASSWORD, 10), role: 'user', ...data },
  });
  made.push(user.id);
  return user;
}

const browser = await chromium.launch();
async function logIn(username, theme = 'dark') {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addInitScript((t) => localStorage.setItem('vireo-theme', t), theme);
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[autocomplete="username"]').fill(username);
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  // Wait for the screen itself (age check, onboarding or the app), not just a URL mid-redirect.
  await page.locator('#age-year, #onb-name, nav').filter({ visible: true }).first().waitFor({ timeout: 20_000 });
  return { context, page };
}
const path = (page) => new URL(page.url()).pathname;

try {
  // Finished setup long ago: no confirmation, no birth year.
  const old = await account('old', { onboardingCompleted: true });
  {
    const { context, page } = await logIn(old.username, 'light');
    check(path(page) === '/confirm-age', 'an existing account is asked at login');
    await page.goto(`${base}/activity`, { waitUntil: 'networkidle' });
    check(path(page) === '/confirm-age', 'other pages stay closed until then');
    await page.getByRole('button', { name: 'Continue' }).click();
    check(await page.getByText('Add your birth year to carry on').isVisible(), 'the birth year is required');
    await page.screenshot({ path: `${out}asked-light.png` });
    await page.locator('#age-year').fill(String(thisYear - 16));
    check(await page.getByRole('button', { name: 'Continue' }).isDisabled(), 'an under-18 year is blocked');
    await page.getByRole('button', { name: 'Delete my account' }).click();
    check((await prisma.user.count({ where: { id: old.id } })) === 1, 'one tap does not delete');
    const token = await page.evaluate(() => localStorage.getItem('vireo_token'));
    const headers = { Authorization: `Bearer ${token}` };
    for (const data of [{ adult: true, birthYear: thisYear - 16 }, { adult: true }, { birthYear: thisYear - 21 }]) {
      const res = await page.request.post(`${base}/api/auth/confirm-age`, { headers, data });
      check(res.status() === 400, `the server refuses ${JSON.stringify(data)}`);
    }
    await page.locator('#age-year').fill(String(thisYear - 21));
    await page.locator('#age-adult').check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL((u) => u.pathname === '/', { timeout: 20_000 });
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: old.id } });
    check(saved.ageConfirmedAt !== null && saved.birthYear === thisYear - 21, 'the confirmation and year are saved');
    await context.close();
  }
  {
    const { context, page } = await logIn(old.username);
    check(path(page) === '/', 'asked once: the next login goes Home');
    await page.goto(`${base}/settings`, { waitUntil: 'networkidle' });
    await page.locator('#pf-birth').fill('');
    await page.locator('#pf-birth').press('Enter');
    check(await page.getByText('Add your birth year').first().isVisible(), 'Settings will not clear the birth year');
    await context.close();
  }

  // Never finished setup (for example, created by an admin): age check first, then onboarding.
  const fresh = await account('new', {});
  {
    const { context, page } = await logIn(fresh.username);
    check(path(page) === '/confirm-age', 'an unfinished account is asked too');
    await page.screenshot({ path: `${out}asked-dark.png` });
    await page.locator('#age-year').fill(String(thisYear - 22));
    await page.locator('#age-adult').check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL((u) => u.pathname === '/onboarding', { timeout: 20_000 });
    check(true, 'then goes to onboarding');
    await context.close();
  }

  // Confirmed at sign-up but finished setup without a year.
  const noYear = await account('noyear', { onboardingCompleted: true, ageConfirmedAt: new Date() });
  {
    const { context, page } = await logIn(noYear.username);
    check(path(page) === '/confirm-age', 'a finished account without a birth year is asked');
    await context.close();
  }
} catch (err) {
  problems.push(err.message.split('\n')[0]);
} finally {
  await prisma.user.deleteMany({ where: { id: { in: made } } });
  await prisma.$disconnect();
  await browser.close();
}

if (problems.length) {
  console.log(`\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('OK: the age check works');

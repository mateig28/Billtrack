// Playwright end-to-end test for Future You, on fresh demo sessions:
// paths react to the sliders, What-if presets apply to a goal, the chat answers, a new account doesn't break.
// Usage: BASE_URL=http://localhost:5173 [ASK=1] node scripts/smoke-future.mjs [label]
// ASK=1 also sends all five suggested questions to the live model (slow, uses the free-tier quota).
// The new-account check runs against localhost only.
// Screenshots go to docs/screenshots/<label>/ (git-ignored). Exits 1 on failures or console errors.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { demoLogin } from './demo-login.mjs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const label = process.argv[2] ?? 'future';
const outDir = fileURLToPath(new URL(`../docs/screenshots/${label}/`, import.meta.url));
mkdirSync(outDir, { recursive: true });

const QUESTIONS = [
  'Was the sneaker splurge worth it?',
  "What's my biggest money leak?",
  'How do I get the laptop by summer?',
  'What do you wish I knew at 20?',
  'Can I afford a €120 concert ticket?',
];

const browser = await chromium.launch();
const problems = [];
const check = (ok, message) => {
  console.log(`${ok ? '  ok ' : 'FAIL '} ${message}`);
  if (!ok) problems.push(message);
};

async function open(theme, width) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 812 : 900 } });
  await context.addInitScript((t) => localStorage.setItem('vireo-theme', t), theme);
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && problems.push(`[${theme} ${width}] console: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`[${theme} ${width}] pageerror: ${e.message}`));
  const shot = async (name) => {
    await page.waitForTimeout(500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 0, `${name} ${theme} ${width}: no horizontal scroll`);
    await page.screenshot({ path: `${outDir}${name}-${theme}-${width}.png`, fullPage: true });
  };
  return { context, page, shot };
}

// Every theme and width has its own demo, so they run side by side.
await Promise.all([['dark', 375], ['light', 1280], ['light', 375], ['dark', 1280]].map(async ([theme, width]) => {
  const { context, page, shot } = await open(theme, width);
  try {
    await demoLogin(page, base);
    await page.goto(`${base}/future?tab=you`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: /meet you at 30/i }).waitFor();
    await shot('you');
    await page.getByRole('slider').first().press('ArrowRight');
    check(await page.getByRole('heading', { name: /meet you at 31/i }).isVisible(), `${theme} ${width}: the age slider moves the headline`);

    await page.goto(`${base}/future?tab=what-if`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /skip one delivery/i }).click();
    await shot('what-if');
    const eta = await page.getByText(/^There by \w+ \d{4}/).first().innerText();
    const [, month, year] = eta.match(/There by (\w+) (\d{4})/);
    await page.getByRole('button', { name: /^apply to goal/i }).first().click();
    await page.waitForTimeout(1500);
    await page.goto(`${base}/goals`, { waitUntil: 'networkidle' });
    check(await page.getByText(`By ${month.slice(0, 3)} 1, ${year}`).first().isVisible(), `${theme} ${width}: the goal target moved to ${month} ${year}`);
    await shot('goals-planned');
  } catch (err) {
    check(false, `[${theme} ${width}] ${err.message.split('\n')[0]}`);
    await page.screenshot({ path: `${outDir}failed-${theme}-${width}.png`, fullPage: true });
  }
  await context.close();
}));

// Local only: signing up creates a real account, and tests don't write accounts to production.
if (/\/\/localhost[:/]/.test(`${base}/`)) {
  console.log('\n== new account');
  const { context, page, shot } = await open('dark', 375);
  try {
    const name = `qa_${Date.now().toString(36)}`;
    const signup = await page.request.post(`${base}/api/auth/signup`, { data: { username: name, password: 'qa-password-123', adult: true } });
    const { token } = await signup.json();
    const headers = { Authorization: `Bearer ${token}` };
    const overview = await (await page.request.get(`${base}/api/future/overview`, { headers })).json();
    check(overview.age === null && overview.monthlyIncome === 0 && overview.startBalance === 0, 'an empty account gets an empty overview');
    await page.request.patch(`${base}/api/auth/me`, { headers, data: { onboardingCompleted: true, birthYear: 2004 } });
    await page.goto(`${base}/welcome`);
    await page.evaluate((t) => localStorage.setItem('vireo_token', t), token);
    await page.goto(`${base}/future?tab=you`, { waitUntil: 'networkidle' });
    await shot('new-account');
    await page.goto(`${base}/future?tab=what-if`, { waitUntil: 'networkidle' });
    await shot('new-account-what-if');
    await page.request.delete(`${base}/api/auth/me`, { headers });
  } catch (err) {
    check(false, `new account: ${err.message.split('\n')[0]}`);
  }
  await context.close();
}

if (process.env.ASK === '1') {
  console.log('\n== suggested questions (live model)');
  const context = await browser.newContext();
  const page = await context.newPage();
  const token = await demoLogin(page, base);
  const headers = { Authorization: `Bearer ${token}` };
  for (const message of QUESTIONS) {
    const started = Date.now();
    const res = await page.request.post(`${base}/api/chat`, { headers, data: { message, age: 30 }, timeout: 70_000 });
    const body = await res.json();
    const answer = body.messages?.[1]?.content ?? JSON.stringify(body);
    check(res.ok(), `${message} (${Math.round((Date.now() - started) / 1000)} s)`);
    console.log(`     ${answer.replace(/\n+/g, ' ')}`);
    await page.waitForTimeout(8_000); // stay under the free-tier requests per minute
  }
  const saved = await (await page.request.get(`${base}/api/chat`, { headers })).json();
  check(saved.messages.length >= 2, 'the conversation is saved');
  await page.request.delete(`${base}/api/chat`, { headers });
  const cleared = await (await page.request.get(`${base}/api/chat`, { headers })).json();
  check(cleared.messages.length === 0, 'a new conversation starts empty');
  await context.close();
}

await browser.close();
if (problems.length) {
  console.log(`\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`\nOK → docs/screenshots/${label}/`);

// The judge's path on a live build: landing → Try the demo, then a brand-new account from sign-up through
// onboarding, import, Snap, Future You and the wishlist. The test account is deleted at the end.
// Usage: BASE_URL=https://billtrack-ten.vercel.app node scripts/smoke-final.mjs [label]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const out = fileURLToPath(new URL(`../docs/screenshots/${process.argv[2] ?? 'final'}/`, import.meta.url));
mkdirSync(out, { recursive: true });
const PASSWORD = 'qa-password-123';
const problems = [];

const browser = await chromium.launch();
async function open(label) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } }); // fresh, like a private window
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && problems.push(`[${label}] console: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`[${label}] pageerror: ${e.message}`));
  return { context, page };
}
async function step(page, name, fn) {
  const started = Date.now();
  try {
    await fn();
    if (/NaN|undefined|Infinity/.test(await page.locator('body').innerText())) problems.push(`${name}: broken value on screen`);
    console.log(`ok   ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  } catch (err) {
    problems.push(`${name}: ${err.message.split('\n')[0]}`);
    console.log(`FAIL ${name}`);
    await page.screenshot({ path: `${out}fail-${name.replace(/\W+/g, '-')}.png` });
  }
}

{
  const { context, page } = await open('demo');
  await step(page, 'landing', async () => {
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /try the demo/i }).first().waitFor();
  });
  await step(page, 'try the demo', async () => {
    await page.getByRole('button', { name: /try the demo/i }).first().click();
    await page.getByRole('region', { name: 'Insights' }).waitFor({ timeout: 15_000 });
  });
  await step(page, 'not found page', async () => {
    await page.goto(`${base}/nope`, { waitUntil: 'networkidle' });
    await page.getByRole('heading').first().waitFor();
    if (new URL(page.url()).pathname !== '/nope') throw new Error('redirected away');
  });
  await context.close();
}

const { context, page } = await open('new account');
const username = `qa_${Date.now().toString(36)}`;
await step(page, 'sign up', async () => {
  await page.goto(`${base}/signup`, { waitUntil: 'networkidle' });
  await page.locator('input[name="username"]').fill(username);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('input[name="confirm"]').fill(PASSWORD);
  // The age gate: no tick, no account (screen and API).
  await page.locator('button[type="submit"]').click();
  await page.getByText('Tick the box to confirm').waitFor();
  const refused = await page.request.post(`${base}/api/auth/signup`, { data: { username: `${username}x`, password: PASSWORD } });
  if (refused.status() !== 400) throw new Error(`sign-up without the age box returned ${refused.status()}`);
  await page.locator('input[name="adult"]').check();
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/onboarding/, { timeout: 20_000 });
});
await step(page, 'birth year is required', async () => {
  const token = await page.evaluate(() => localStorage.getItem('vireo_token'));
  const headers = { Authorization: `Bearer ${token}` };
  const me = await (await page.request.get(`${base}/api/auth/me`, { headers })).json();
  if (!me.ageConfirmedAt) throw new Error('sign-up did not save the 18+ confirmation');
  for (const [method, path, data] of [['post', '/api/onboarding', {}], ['patch', '/api/auth/me', { onboardingCompleted: true }], ['patch', '/api/auth/me', { birthYear: null }]]) {
    const res = await page.request[method](`${base}${path}`, { headers, data });
    if (res.status() !== 400) throw new Error(`${path} ${JSON.stringify(data)} returned ${res.status()}`);
  }
  await page.getByRole('button', { name: 'Skip all' }).click();
  await page.getByText('Add your birth year first').waitFor();
  if (await page.getByRole('button', { name: 'Skip', exact: true }).count()) throw new Error('the birth year step can be skipped');
  await page.getByRole('button', { name: /continue/i }).click();
  await page.getByText('Add your birth year to carry on').waitFor();
});
await step(page, 'under 18 is blocked', async () => {
  const minor = String(new Date().getFullYear() - 16);
  await page.locator('#onb-birth').fill(minor);
  await page.getByRole('button', { name: 'Delete this account' }).waitFor();
  for (const name of ['Skip all', /continue/i]) {
    if (!(await page.getByRole('button', { name, exact: typeof name === 'string' }).isDisabled())) throw new Error(`"${name}" still works`);
  }
  await page.screenshot({ path: `${out}underage.png` });
  const token = await page.evaluate(() => localStorage.getItem('vireo_token'));
  const headers = { Authorization: `Bearer ${token}` };
  for (const [method, path] of [['patch', '/api/auth/me'], ['post', '/api/onboarding']]) {
    const res = await page.request[method](`${base}${path}`, { headers, data: { birthYear: Number(minor) } });
    if (res.status() !== 400) throw new Error(`${path} accepted an under-18 birth year (${res.status()})`);
  }
  await page.locator('#onb-birth').fill(String(new Date().getFullYear() - 21));
});
await step(page, 'onboarding', async () => {
  // A quick run: a few answers, the rest skipped. smoke-onboarding.mjs checks every answer.
  const at = (name) => page.locator(`[data-step="${name}"]`).waitFor();
  const next = () => page.locator('button[type="submit"]').click();
  const skip = () => page.getByRole('button', { name: 'Skip', exact: true }).click();
  await page.locator('#onb-name').fill('Sam');
  await next();
  await at('handle');
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await at('situation');
  await page.getByRole('checkbox', { name: 'Student' }).click();
  await next();
  await at('living');
  await skip();
  await at('income');
  await page.getByRole('button', { name: 'Family support' }).click();
  await page.locator('#income-family-amount').fill('300');
  await next();
  await at('costs');
  await skip();
  await at('goals');
  await page.getByRole('button', { name: 'My own' }).click();
  await page.locator('#goal-custom-name').fill('Headphones');
  await page.locator('#goal-custom-target').fill('120');
  await next();
  await at('struggles');
  await page.getByRole('checkbox', { name: /Running out/ }).click();
  await next();
  for (const name of ['logging', 'tone', 'look']) { await at(name); await skip(); }
  await page.getByTestId('setup-summary').waitFor({ timeout: 20_000 });
  await page.getByRole('link', { name: 'Go to Home' }).click();
  await page.locator('[data-home-card="safe"]').waitFor();
});
await step(page, 'import the sample statement', async () => {
  await page.goto(`${base}/import`, { waitUntil: 'networkidle' });
  // A real account has no sample button: upload a bank CSV like anyone would.
  const csv = await (await page.request.get(`${base}/api/demo/sample-statement.csv`)).body();
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'statement.csv', mimeType: 'text/csv', buffer: csv });
  await page.getByRole('button', { name: /looks right/i }).click({ timeout: 45_000 });
  await page.getByRole('button', { name: /^Import \d+/ }).click({ timeout: 90_000 });
  await page.getByRole('button', { name: /undo import/i }).waitFor({ timeout: 45_000 });
});
await step(page, 'snap a receipt photo', async () => {
  await page.goto(`${base}/snap`, { waitUntil: 'networkidle' });
  const photo = await (await page.request.get(`${base}/demo/sample-receipt.jpg`)).body();
  await page.locator('input[type="file"]').last().setInputFiles({ name: 'receipt.jpg', mimeType: 'image/jpeg', buffer: photo });
  await page.getByTestId('snap-receipt-review').waitFor({ timeout: 80_000 });
  await page.getByTestId('snap-save').click();
  await page.getByTestId('snap-success').waitFor({ timeout: 30_000 });
});
await step(page, 'future you', async () => {
  await page.goto(`${base}/future`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Future you' }).click();
  await page.getByRole('radio', { name: 'What if…' }).waitFor({ state: 'attached' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}new-future.png` });
});
await step(page, 'forecast', async () => {
  await page.goto(`${base}/future?tab=forecast`, { waitUntil: 'networkidle' });
  await page.getByLabel('Price').fill('25');
  await page.getByRole('button', { name: 'Check it' }).click();
  await page.getByText(/^(Yes, comfortably|Yes, but tight|Not yet)$/).waitFor();
});
await step(page, 'wishlist', async () => {
  await page.goto(`${base}/wishlist`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /add your first want/i }).click();
  await page.locator('#wish-name').fill('Concert hoodie');
  await page.locator('#wish-price').fill('35');
  await page.getByRole('dialog').locator('button[type="submit"]').click();
  await page.getByRole('article', { name: 'Concert hoodie' }).waitFor();
  await page.screenshot({ path: `${out}new-wishlist.png` });
});
await step(page, 'delete the account', async () => {
  const token = await page.evaluate(() => localStorage.getItem('vireo_token'));
  const res = await page.request.delete(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` }, data: { password: PASSWORD } });
  if (res.status() !== 204) throw new Error(`delete returned ${res.status()}, remove ${username} by hand`);
});
await context.close();
await browser.close();

if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log('OK: the whole judge path works');

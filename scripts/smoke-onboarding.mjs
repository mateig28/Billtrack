// Signs up a new account, answers the whole setup by tapping, and checks that every answer changed something:
// repeating payments, goals, budgets, Home order, the Add sheet, the roast mode. Then runs it again from Settings
// (nothing may double), and checks skip-everything. The accounts are deleted at the end.
// Usage: BASE_URL=http://localhost:5173 node scripts/smoke-onboarding.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const out = fileURLToPath(new URL('../docs/screenshots/onboarding/', import.meta.url));
mkdirSync(out, { recursive: true });
const PASSWORD = 'qa-password-123';
const problems = [];
const same = (name, got, want) => {
  const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
  console.log(`${g === w ? 'ok  ' : 'FAIL'} ${name}`);
  if (g !== w) problems.push(`${name}: got ${g}, wanted ${w}`);
};

const browser = await chromium.launch();

async function account(label, { width, theme }) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 812 : 900 }, locale: 'en-IE' });
  await context.addInitScript((t) => localStorage.getItem('vireo-theme') ?? localStorage.setItem('vireo-theme', t), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('console', (m) => m.type() === 'error' && !/status of 400/.test(m.text()) && problems.push(`[${label}] console: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`[${label}] pageerror: ${e.message}`));
  const username = `qa_${label}_${Date.now().toString(36)}`;
  const res = await page.request.post(`${base}/api/auth/signup`, { data: { username, password: PASSWORD, adult: true } });
  const { token } = await res.json();
  if (!token) throw new Error(`sign-up returned ${res.status()}`);
  const headers = { Authorization: `Bearer ${token}` };
  await page.goto(`${base}/welcome`);
  await page.evaluate((t) => localStorage.setItem('vireo_token', t), token);
  await page.goto(`${base}/`);
  await page.waitForURL(/\/onboarding/);
  const get = async (path) => (await page.request.get(`${base}/api${path}`, { headers })).json();
  const shot = async (name) => {
    await page.waitForTimeout(450); // let the slide finish
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) problems.push(`[${label}] ${name}: ${overflow}px sideways scroll`);
    if (/NaN|undefined|Infinity/.test(await page.locator('body').innerText())) problems.push(`[${label}] ${name}: broken value`);
    await page.screenshot({ path: `${out}${name}-${width}-${theme}.png`, fullPage: true });
  };
  const next = () => page.getByRole('button', { name: /continue|finish/i }).click();
  const at = (step) => page.locator(`[data-step="${step}"]`).waitFor();
  const done = async () => {
    const res = await page.request.delete(`${base}/api/auth/me`, { headers, data: { password: PASSWORD } });
    if (res.status() !== 204) problems.push(`[${label}] delete returned ${res.status()}, remove ${username} by hand`);
    await context.close();
  };
  return { page, get, shot, next, at, done };
}

const homeOrder = async (page) => {
  await page.locator('[data-home-card="goals"]').waitFor();
  return page.locator('[data-home-card]').evaluateAll((els) => els.map((e) => e.dataset.homeCard));
};

async function full(width, theme) {
  const { page, get, shot, next, at, done } = await account(`full${width}`, { width, theme });
  try {
    await page.locator('#onb-name').fill('Robin');
    await page.locator('#onb-birth').fill('2004');
    await shot('01-name');
    await next();
    await at('handle');
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await at('situation');
    await page.getByRole('checkbox', { name: 'Student' }).click();
    await page.getByRole('checkbox', { name: 'Part-time job' }).click();
    await shot('02-situation');
    await next();
    await at('living');
    await page.getByRole('radio', { name: 'In a shared flat' }).click();
    await shot('03-living');
    await next();
    await at('income');
    await page.getByRole('button', { name: 'Part-time job' }).click();
    await next();
    await page.getByText('Add an amount, or untap this one.').waitFor(); // an empty amount can't slip through
    await page.locator('#income-part_time-amount').fill('150');
    await page.getByRole('radiogroup', { name: /How often: Part-time job/ }).getByText('Weekly', { exact: true }).click();
    await page.getByRole('button', { name: 'Family support' }).click();
    await page.locator('#income-family-amount').fill('200');
    await shot('04-income');
    await next();
    await at('costs');
    await page.getByRole('button', { name: 'Rent', exact: true }).click();
    await page.locator('#costs-rent-amount').fill('320');
    await page.getByRole('button', { name: 'Music streaming' }).click();
    await page.locator('#costs-music-amount').fill('5.99');
    await page.getByRole('button', { name: 'Gym' }).click();
    await page.locator('#costs-gym-amount').fill('25');
    await shot('05-costs');
    await next();
    await at('goals');
    await page.getByRole('button', { name: 'Emergency fund' }).click();
    await page.locator('#goal-emergency-target').fill('500');
    await page.getByRole('button', { name: 'Trip or Erasmus' }).click();
    await page.locator('#goal-trip-target').fill('800');
    await shot('06-goals');
    await next();
    await at('struggles');
    await page.getByRole('checkbox', { name: /Impulse buys/ }).click();
    await page.getByRole('checkbox', { name: /Eating out/ }).click();
    if (await page.getByRole('checkbox', { name: /Running out/ }).isEnabled()) problems.push('a third struggle can be picked');
    await page.getByRole('button', { name: 'Set these budgets' }).click();
    await shot('07-struggles');
    await next();
    await at('logging');
    await page.getByRole('radio', { name: /Snap receipts/ }).click();
    await shot('08-logging');
    await next();
    await at('tone');
    await page.getByRole('radio', { name: /Brutally honest/ }).click();
    await shot('09-tone');
    await next();
    await at('look');
    await shot('10-look');
    await next();
    await page.getByTestId('setup-summary').waitFor();
    await shot('11-summary');
    const summary = await page.getByTestId('setup-summary').innerText();
    for (const text of ['5 repeating payments', '2 goals', '4 budgets', 'Impulse Guard and Budgets pinned', 'Snap your first receipt']) same(`[${width}] summary says "${text}"`, summary.includes(text), true);

    const setup = await get('/onboarding');
    const rules = (list) => list.map((r) => `${r.type}:${r.name}:${r.amount}:${r.frequency}`).sort();
    const wanted = ['expense:Gym:25:monthly', 'expense:Music streaming:5.99:monthly', 'expense:Rent:320:monthly', 'income:Family support:200:monthly', 'income:Part-time job:150:weekly'];
    same(`[${width}] repeating payments`, rules(setup.rules), wanted);
    same(`[${width}] goals`, setup.goals.map((g) => `${g.name}:${g.targetAmount}`).sort(), ['Emergency fund:500', 'Erasmus trip:800']);
    same(`[${width}] budgets`, setup.budgets.map((b) => `${b.category}:${b.amount}`).sort(), ['Clothes & Sneakers:50', 'Eating Out:70', 'Food Delivery:45', 'Shopping:60']);
    const list = await get('/recurring');
    same(`[${width}] music and gym are subscriptions`, list.rules.filter((r) => r.isSubscription).map((r) => r.name).sort(), ['Gym', 'Music streaming']);

    await page.getByRole('link', { name: 'Go to Home' }).click();
    const order = await homeOrder(page);
    same(`[${width}] Home order`, order.slice(0, 6), ['upcoming', 'guard', 'budgets', 'ask', 'log', 'insights']);
    await page.getByText('Eating Out').first().waitFor();
    await page.waitForFunction(() => !document.querySelector('main [aria-busy="true"]'));
    await shot('12-home');
    same(`[${width}] no setup offer after finishing`, await page.getByRole('region', { name: 'Personalize Vireo' }).count(), 0);

    await page.getByRole('button', { name: /^add/i }).locator('visible=true').first().click();
    await page.getByRole('dialog').getByRole('button', { name: /manually/ }).waitFor();
    const options = await page.getByRole('dialog').getByRole('button').allInnerTexts();
    same(`[${width}] Add sheet starts with Snap`, options.find((t) => /receipt|manually|statement/.test(t))?.includes('Snap a receipt'), true);

    // Again, from Settings: change one amount, drop the gym, keep the rest.
    await page.goto(`${base}/settings`);
    await page.getByRole('link', { name: 'Change my answers' }).click();
    await at('name');
    const skip = () => page.getByRole('button', { name: 'Skip', exact: true }).click();
    await next();
    await at('handle');
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await at('situation'); await skip();
    await at('living'); await skip();
    await at('income'); await skip();
    await at('costs');
    same(`[${width}] the rent is filled in`, await page.locator('#costs-rent-amount').inputValue(), '320');
    await page.locator('#costs-rent-amount').fill('340');
    await page.getByRole('button', { name: 'Gym' }).click();
    await next();
    for (const s of ['goals', 'struggles', 'logging']) { await at(s); await skip(); }
    await at('tone');
    await page.getByRole('radio', { name: /Gentle/ }).click();
    await next();
    await at('look'); await skip();
    await page.getByTestId('setup-summary').waitFor();
    const after = await get('/onboarding');
    same(`[${width}] running it again changes, never doubles`, rules(after.rules), wanted.filter((r) => !r.includes('Gym')).map((r) => r.replace('Rent:320', 'Rent:340')));
    same(`[${width}] goals and budgets untouched`, [after.goals.length, after.budgets.length], [2, 4]);
    const me = await get('/auth/me');
    same(`[${width}] tone changed, struggles kept`, [me.preferences.tone, me.preferences.struggles], ['gentle', ['impulse', 'food']]);
  } catch (err) {
    problems.push(`[${width}] ${err.message.split('\n').slice(0, 3).join(' | ')}`);
    await page.screenshot({ path: `${out}fail-${width}.png` });
  } finally {
    await done();
  }
}

async function skipped() {
  const { page, get, next, at, shot, done } = await account('skip', { width: 375, theme: 'light' });
  try {
    await page.getByRole('button', { name: 'Skip all' }).click();
    await page.getByText('Add your birth year first').waitFor();
    await page.locator('#onb-birth').fill('2004');
    await next();
    await at('handle');
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await at('situation');
    await page.getByRole('button', { name: 'Skip all' }).click();
    await page.getByTestId('setup-summary').waitFor();
    await shot('13-skipped-summary');
    await page.getByRole('link', { name: 'Go to Home' }).click();
    await page.getByText(/^Fresh start/).waitFor(); // Home knows the account is empty
    const order = await homeOrder(page);
    same('skipped: Home keeps the usual order', order, ['upcoming', 'ask', 'insights', 'goals']);
    await shot('14-skipped-home');
    const setup = await get('/onboarding');
    same('skipped: nothing was set up', [setup.rules.length, setup.goals.length, setup.budgets.length], [0, 0, 0]);
  } catch (err) {
    problems.push(`[skip] ${err.message.split('\n').slice(0, 3).join(' | ')}`);
    await page.screenshot({ path: `${out}fail-skip.png` });
  } finally {
    await done();
  }
}

await Promise.all([full(375, 'dark'), full(1280, 'light'), skipped()]);
await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('\nOnboarding: every answer does something.');

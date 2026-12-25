// The patch-note lines no other script proves, checked on a live build: one demo and one fresh account, both deleted at the end.
// Which script covers which line: docs/submission/claims-check.md
// Usage: [BASE_URL=https://usevireo.vercel.app] [LIVE=1] node scripts/smoke-claims.mjs
import { chromium } from 'playwright';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const problems = [];
const check = (ok, what, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || detail === undefined ? '' : ` → ${JSON.stringify(detail)?.slice(0, 300)}`}`);
  if (!ok) problems.push(what);
};
const part = async (name, fn) => {
  try {
    await fn();
  } catch (err) {
    check(false, `${name}: ran to the end`, String(err).split('\n').slice(0, 3).join(' | '));
  }
};

const client = (token) => async (method, path, body) => {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
};

const now = new Date();
const iso = (d) => d.toISOString().slice(0, 10);
const today = iso(now);

async function signUp(tag) {
  const { data } = await client()('POST', '/auth/signup', { username: `qa_${tag}_${Date.now().toString(36)}`, password: 'qa-password-123', adult: true });
  return { token: data.token, id: data.user.id, api: client(data.token) };
}

/** Rows as the import page sends them: the server hands back the hash and the shop key. */
async function importRow(api, row) {
  const mapping = { date: 0, description: 1, amount: 2 };
  const preview = await api('POST', '/import/preview', { rows: [row], mapping, dateFormat: 'YMD' });
  return preview.data?.rows?.[0] ?? preview.data;
}

async function freshAccount() {
  const { api } = fresh;
  const cats = (await api('GET', '/finance/categories')).data;
  const cat = (name) => cats.find((c) => c.name === name);
  check(['Rent & Bills', 'Food Delivery', 'Part-time Job', 'Scholarship'].every(cat), 'categories: Rent & Bills, Food Delivery, Part-time Job, Scholarship', cats.map((c) => c.name));

  const goals = [];
  for (const [name, deadline] of [['Bike', '2027-09-01'], ['Trip', null]]) goals.push((await api('POST', '/finance/goals', { name, targetAmount: 300, deadline })).data);
  await api('PUT', '/finance/goals/reorder', { orderedIds: [goals[1].id, goals[0].id] });
  const saved = (await api('GET', '/finance/goals')).data;
  check(saved.find((g) => g.name === 'Bike')?.deadline?.startsWith('2027-09-01'), 'a goal keeps its target date', saved);
  check(saved.map((g) => g.name).join() === 'Trip,Bike', 'goals keep the order you give them', saved.map((g) => g.name));

  const month = now.getUTCMonth() + 1;
  const year = now.getUTCFullYear();
  const budget = await api('POST', '/finance/budgets', { categoryId: cat('Eating Out').id, amount: 100, month, year });
  check(budget.status === 201, 'a normal account sets its own budget', budget);
  check((await api('GET', '/admin/users')).status === 403, 'without being an admin');

  const tx = await api('POST', '/finance/transactions', { type: 'expense', amount: 7.5, categoryId: cat('Eating Out').id, date: today, paymentMethod: 'card', merchant: 'Corner Bakery' });
  const found = (await api('GET', '/finance/transactions?limit=5&q=corner')).data;
  check(tx.status === 201 && found.data?.[0]?.merchant === 'Corner Bakery', 'a payment keeps the shop name and search finds it', found);

  // A bought goal lands in Other, and the money leaves once.
  const before = (await api('GET', '/finance/balance')).data.available;
  await api('POST', '/finance/goals/' + goals[1].id + '/complete', { paymentMethod: 'card' });
  const bought = (await api('GET', '/finance/transactions?limit=20')).data.data.find((t) => t.amount === 300);
  check(bought?.category?.name === 'Other', 'a bought goal is filed under Other', bought);
  check(Math.abs(before - (await api('GET', '/finance/balance')).data.available - 300) < 0.01, 'and its price is taken once');

  // The 31st, over the last February: Jan 31 → Feb 28/29 → Mar 31.
  const start = `${month > 3 ? year : year - 1}-01-31`;
  for (const frequency of ['weekly', 'monthly', 'yearly']) {
    const r = await api('POST', '/recurring', { type: 'expense', name: `QA ${frequency}`, amount: 1.23, categoryId: cat('Other').id, frequency, nextDate: frequency === 'monthly' ? start : today });
    check(r.status === 201, `a ${frequency} payment can be set`, r);
  }
  const posted = [];
  for (const m of [2, 3]) {
    const list = (await api('GET', `/finance/transactions?month=${m}&year=${start.slice(0, 4)}&limit=100`)).data.data;
    posted.push(...list.filter((t) => t.amount === 1.23).map((t) => t.date.slice(5, 10)));
  }
  check(/^02-2[89],03-31$/.test(posted.join()), 'a payment on the 31st goes back to the 31st after February', posted);

  // Categories that learn, and duplicates.
  const first = await importRow(api, [today, 'QA ZORBLAT KIOSK', '-4.20']);
  const key = first.merchantKey;
  const pick = cat('Clothes & Sneakers') ?? cat('Health');
  const commit = await api('POST', '/import/commit', {
    source: 'csv', label: 'QA', rowCount: 1, duplicateCount: 0,
    rows: [{ date: today, description: 'QA ZORBLAT KIOSK', merchantKey: key, amount: 4.2, type: 'expense', categoryId: pick.id, importHash: first.importHash }],
    remember: [{ merchantKey: key, categoryId: pick.id }],
  });
  check(commit.status === 201 && Math.round((Date.parse(commit.data.undoUntil) - Date.now()) / 3_600_000) === 24, 'an import can be undone for 24 hours', commit);
  const next = await api('POST', '/import/categorize', { items: [{ merchantKey: key, type: 'expense', samples: ['QA ZORBLAT KIOSK'] }] });
  check(JSON.stringify(next.data?.suggestions).includes(pick.id), 'the next import remembers a corrected shop', next.data);
  const again = await importRow(api, [today, 'QA ZORBLAT KIOSK', '-4.20']);
  check(Object.entries(again).some(([k, v]) => /dup/i.test(k) && v), 'the same row is marked as a duplicate', again);

  // Money with someone in another currency.
  await api('PATCH', '/auth/me', { currency: 'JPY' });
  const mine = (await api('GET', '/finance/transactions?limit=5')).data.data;
  check(mine.every((t) => t.currency === 'JPY'), 'changing currency carries over to every amount', mine.map((t) => t.currency));
  const code = (await api('GET', '/social/me')).data.code;
  await other.api('POST', '/social/requests', { code });
  const incoming = (await api('GET', '/social/friends')).data.incoming[0];
  await api('POST', `/social/requests/${incoming.id}/accept`);
  const split = await other.api('POST', '/social/expenses', { payer: other.id, amount: 10, description: 'QA', categoryId: cat('Eating Out').id, date: today, method: 'equal', parties: [other.id, fresh.id] });
  check(split.status === 400 && /currenc/i.test(split.data.error), 'a split across currencies is refused with a reason', split);

  // Impulse Guard's four waits.
  for (const hours of [24, 48, 72, 168]) check((await api('PATCH', '/auth/me', { cooldownHours: hours })).status === 200, `Impulse Guard can wait ${hours / 24} day(s)`);
  const offers = (await api('GET', '/challenges')).data;
  const keys = new Set(JSON.stringify(offers).match(/"key":"[a-z_0-9]+"/g));
  check(['no_spend_weekend', 'delivery_detox', 'cook_at_home', 'coffee_cap', 'save_30', 'subs_clean', 'log_week', 'impulse_hero', 'custom'].every((k) => keys.has(`"key":"${k}"`)), 'eight ready-made challenges plus your own', [...keys]);

  // Pay buttons: two people, one debt, links shared.
  await api('PATCH', '/auth/me', { currency: 'EUR' });
  await other.api('PUT', '/social/payment-links', { revolut: 'qatester', paypal: 'qatester' });
  const lent = await other.api('POST', '/social/debts', { direction: 'owes_me', other: fresh.id, amount: 12.5, reason: 'QA lunch' });
  const person = (await api('GET', `/social/people/${other.id}`)).data;
  check(lent.status < 300 && !JSON.stringify(person).match(/available|balance|income/i), 'a friend’s page says nothing about their balance', person);
  // A corrected IOU moves both balances; two settle-ups at the same second count once.
  const owes = async () => [(await api('GET', '/social/friends')).data.youOwe, (await other.api('GET', '/social/friends')).data.owedToYou].join();
  const fix = await other.api('PATCH', `/social/debts/${lent.data.id}`, { amount: 20 });
  check((await owes()) === '20,20', 'correcting an IOU updates both people', [fix, await owes()]);
  await other.api('PATCH', `/social/debts/${lent.data.id}`, { amount: 12.5 });
  await freshScreens();
  await Promise.all([1, 2].map(() => other.api('POST', '/social/payments', { with: fresh.id, direction: 'they_paid', amount: 12.5, debtId: lent.data.id })));
  check((await owes()) === '0,0', 'two settle-ups at the same second count once', await owes());

  const revolut = await api('POST', '/import/detect', { headers: ['Type', 'Product', 'Started Date', 'Completed Date', 'Description', 'Amount', 'Fee', 'Currency', 'State', 'Balance'], rows: [['CARD_PAYMENT', 'Current', `${today} 10:00:00`, `${today} 10:00:00`, 'QA Cafe', '-3.50', '0.00', 'EUR', 'COMPLETED', '96.50']] });
  check(revolut.data?.mapping && revolut.data.aiUsed === false, 'a Revolut file is recognised on sight', revolut);
  if (process.env.LIVE) await liveAi();
}

/** A real AI call: a drawn (fictional) banking screenshot. For typed chat questions: ASK=1 with smoke-future. */
async function liveAi() {
  const page = await open(null, 'screenshot', 390);
  const rows = [['QA Bakery', '4.20'], ['QA Tram', '2.00'], ['QA Bookshop', '18.90']];
  await page.setContent(`<body style="font:18px sans-serif;margin:24px"><h2>Transactions</h2><p>Today</p>${rows.map(([n, a]) => `<p style="display:flex;justify-content:space-between"><span>${n}</span><b>-€${a}</b></p>`).join('')}`);
  const image = `data:image/jpeg;base64,${(await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64')}`;
  await page.context().close();
  const snap = await fresh.api('POST', '/snap', { image, today });
  check(rows.every(([, a]) => JSON.stringify(snap.data).includes(String(Number(a)))), 'a banking screenshot becomes three transactions', snap);
}

async function freshScreens() {
  const page = await open(fresh.token, 'fresh');
  await page.goto(`${base}/friends?tab=debts`, { waitUntil: 'networkidle' });
  if (page.url().includes('onboarding')) {
    check(/of 11/.test(await text(page)), 'setup has 11 steps', (await text(page)).slice(0, 120));
    await fresh.api('PATCH', '/auth/me', { birthYear: now.getFullYear() - 21, onboardingCompleted: true });
    await page.goto(`${base}/friends?tab=debts`, { waitUntil: 'networkidle' });
    if (page.url().includes('onboarding')) throw new Error('still in setup');
  }
  const later = page.getByRole('button', { name: 'Later' });
  await later.or(page.getByText('QA lunch')).first().waitFor();
  if (await later.isVisible()) await later.click();
  await page.getByText('QA lunch').first().click();
  await page.getByRole('button', { name: /Pay \/ settle/ }).click();
  const href = (name) => page.getByRole('link', { name }).getAttribute('href');
  const [revolut, paypal] = [await href(/on Revolut/), await href(/on PayPal/)];
  check(revolut === 'https://revolut.me/qatester' && /\/12\.50EUR$/.test(paypal), 'PayPal fills in the amount, Revolut doesn’t', { revolut, paypal });
  await page.context().close();
}

const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const text = (page) => page.locator('body').innerText();
async function open(token, tag, width = 375) {
  const context = await browser.newContext({ viewport: { width, height: 812 }, locale: 'en-IE', permissions: ['microphone'] });
  if (token) await context.addInitScript((t) => localStorage.setItem('vireo_token', t), token);
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (e) => problems.push(`[${tag}] pageerror: ${e.message}`));
  return page;
}

async function demoScreens() {
  const page = await open(demo.token, 'demo');
  const go = async (path) => {
    await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
    return text(page);
  };
  const has = (body, words, what) => check(words.every((w) => (w instanceof RegExp ? w.test(body) : body.toLowerCase().includes(w.toLowerCase()))), what, words.filter((w) => !(w instanceof RegExp ? w.test(body) : body.toLowerCase().includes(w.toLowerCase()))).map(String));

  has(await go('/'), ['Safe to spend', 'Next 7 days'], 'Home leads with balance, safe to spend and the next 7 days');
  const order = await page.evaluate(() => ['available balance', 'next 7 days', 'worth knowing'].map((w) => document.body.innerText.toLowerCase().indexOf(w)));
  check(order[0] >= 0 && order[0] < order[1] && order[1] < order[2], 'in that order', order);

  await go('/friends?split=new');
  const how = page.getByRole('radiogroup', { name: 'How to split' });
  check((await how.innerText()).split(/\s+/).join() === 'Equal,Amounts,%,Shares,Items', 'five ways to split a bill', await how.innerText());

  await go('/friends?add=1');
  check((await page.getByLabel('Handle, friend code or invite link').count()) === 1, 'add by handle, code or link');
  const code = page.getByRole('dialog').getByRole('radio').nth(1).or(page.getByRole('dialog').getByText(/my code/i)).first();
  await code.click();
  await page.waitForTimeout(700);
  check((await page.getByRole('dialog').locator('svg, canvas, img').count()) > 1 && /VR-/.test(await page.getByRole('dialog').innerText()), 'your own QR and friend code');

  const { data: debts } = await demo.api('GET', '/social/debts');
  check(/overdue/.test(JSON.stringify(debts)), 'the demo has an overdue debt');
  await go('/friends?tab=debts');
  await page.getByText('Concert tickets').first().click();
  await page.getByRole('button', { name: /nudge/i }).first().click();
  check((await page.getByRole('group', { name: 'Tone' }).innerText()).toLowerCase().split(/\s+/).join() === 'friendly,funny,firm', 'nudges are friendly, funny or firm');

  has(await go('/future'), [/90 days/i, /lowest/i], 'the forecast covers 90 days and marks the lowest point');
  has(await go('/future?tab=wishlist'), [/\dh? ?(hours|h)? of (your )?work|hours/i], 'the wishlist shows prices in hours of work');
  has(await go('/activity?tab=subscriptions'), [/year/i, /went up|price rise|up from|was €/i], 'subscriptions: yearly cost and a price rise');
  has(await go('/goals?tab=autosave'), ['paper'], 'auto-save says it is on paper');
  await page.getByRole('button', { name: /new rule|add (a )?rule/i }).first().click();
  has(await page.getByRole('dialog').innerText(), ['Payday %', 'Fixed on payday', 'Round-ups', 'Guilty-pleasure tax', 'Month-end sweep'], 'five kinds of auto-save rule');

  await go('/future?tab=you');
  const age = page.getByRole('slider').first();
  check((await age.getAttribute('min')) === '25' || (await age.getAttribute('aria-valuemin')) === '25', 'Future You: pick an age');
  await go('/');
  const extra = page.getByRole('button', { name: 'More of your month' });
  if (await extra.isVisible()) await extra.click();
  await page.getByRole('button', { name: 'Roast me', exact: true }).click();
  has(await page.getByRole('dialog').innerText(), ['Gentle', 'Brutal'], 'roasts are gentle or brutal');

  await go('/');
  await page.getByRole('button', { name: /^add/i }).first().click();
  await page.getByRole('button', { name: /^Speak it/ }).click();
  await page.getByRole('button', { name: 'Start recording' }).click();
  await page.getByRole('timer').waitFor();
  has(await page.getByRole('timer').innerText(), ['/ 0:30'], 'Speak it records for up to 30 seconds');
  has(await go('/settings'), ['Delete', 'Currency', 'Theme'], 'settings: theme, currency and delete account');
  const badges = (await demo.api('GET', '/challenges')).data;
  const list = Object.values(badges).find((v) => Array.isArray(v) && v.some((b) => b?.key === 'first_split'));
  check(list?.length === 10, 'ten badges to collect', list?.length ?? Object.keys(badges));
  const demoStatus = (await demo.api('GET', '/auth/me')).data;
  const expires = JSON.stringify(demoStatus).match(/"demoExpiresAt":"([^"]+)"/)?.[1];
  check(!expires || Math.abs((Date.parse(expires) - Date.now()) / 3_600_000 - 24) < 1, 'the demo lasts 24 hours', expires);
  const spans = (await demo.api('GET', '/finance/transactions?limit=2000')).data;
  const oldest = spans.data.map((t) => t.date).sort()[0];
  check(spans.pagination.total > 900, `the demo holds a long history (${spans.pagination.total} transactions, back to ${oldest.slice(0, 7)} on the first page)`);
  await page.context().close();
}

async function visitor() {
  const page = await open(null, 'visitor');
  await page.goto(base, { waitUntil: 'networkidle' });
  const html = await page.content();
  check(/<html lang="en"/.test(html) && !/user-scalable=no|maximum-scale/.test(html), 'English, and zoom is allowed');
  check(!/billtrack/i.test(await text(page)), 'the old name is gone from the front page');
  const manifest = await (await fetch(`${base}/manifest.webmanifest`)).json();
  check(manifest.display === 'standalone' && manifest.icons.length >= 2, 'it can be installed', manifest);
  check(await page.evaluate(() => navigator.serviceWorker.ready.then(() => true)), 'and has a working service worker');
  await page.goto(`${base}/no-such-page`, { waitUntil: 'networkidle' });
  check(/404|not found/i.test(await text(page)) && new URL(page.url()).pathname === '/no-such-page', 'a wrong link gets a “not found” page');
  await page.context().close();
}

const started = Date.now();
const demoData = (await client()('POST', '/demo/start')).data;
const demo = { token: demoData.token, api: client(demoData.token) };
const [fresh, other] = [await signUp('claims'), await signUp('claims2')];
await Promise.all([part('fresh account', freshAccount), part('demo', async () => { await visitor(); await demoScreens(); })]);
for (const who of [fresh, other, demo]) check((await who.api('DELETE', '/auth/me')).status === 204, 'throwaway account deleted');
await browser.close();
console.log(`${Math.round((Date.now() - started) / 1000)} s${problems.length ? `\n${problems.length} problem(s):\n- ${problems.join('\n- ')}` : '\nEvery line holds.'}`);
process.exit(problems.length ? 1 : 0);

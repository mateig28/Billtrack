// API check, no browser: who may see what, bad input, and the money maths behind recurring payments, budgets and goals.
// Makes two throwaway accounts through the normal sign-up and deletes them at the end, so it is safe on any environment.
// Usage: [BASE_URL=https://billtrack-ten.vercel.app] node scripts/smoke-api.mjs
const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const problems = [];
const check = (ok, what, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || detail === undefined ? '' : ` → ${JSON.stringify(detail).slice(0, 200)}`}`);
  if (!ok) problems.push(what);
};

async function call(method, path, { token, body, raw } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...((body || raw) && { 'Content-Type': 'application/json' }) },
    body: raw ?? (body && JSON.stringify(body)),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { notJson: text.slice(0, 80) };
  }
  return { status: res.status, data };
}
const as = (token) => (method, path, body) => call(method, path, { token, body });

async function account(tag) {
  const username = `qa_${tag}_${Date.now().toString(36)}`;
  const { status, data } = await call('POST', '/auth/signup', { body: { username, password: 'qa-password-123', adult: true } });
  if (status !== 201 && status !== 200) throw new Error(`sign-up failed: ${status} ${JSON.stringify(data)}`);
  return as(data.token);
}

const now = new Date();
const month = now.getUTCMonth() + 1;
const year = now.getUTCFullYear();
const today = now.toISOString().slice(0, 10);
const period = `month=${month}&year=${year}`;

const accounts = [];
try {
  // --- Signed out -----------------------------------------------------------
  const closed = ['/auth/me', '/finance/transactions', '/finance/balance', '/finance/goals', '/finance/budgets', '/recurring', '/import/batches', '/chat', '/forecast', '/future/overview', '/wishlist', '/subscriptions', '/insights', '/admin/users', '/cron/recurring'];
  const open = (await Promise.all(closed.map(async (p) => ((await call('GET', p)).status === 401 ? null : p)))).filter(Boolean);
  check(open.length === 0, `${closed.length} private endpoints refuse visitors`, open);
  check((await call('POST', '/auth/signup', { body: { username: `qa_minor_${Date.now().toString(36)}`, password: 'qa-password-123', adult: false } })).status === 400, 'sign-up needs the 18+ confirmation');
  check((await call('POST', '/auth/login', { raw: '{"username":' })).status === 400, 'broken JSON is a 400, not a crash');
  const lost = await call('GET', '/nope');
  check(lost.status === 404 && !!lost.data?.error, 'an unknown address is a JSON 404', lost);

  const a = await account('a');
  accounts.push(a);
  const b = await account('b');
  accounts.push(b);
  check((await a('PATCH', '/auth/me', { birthYear: year - 15 })).status === 400, 'an under-18 birth year is refused');
  check((await a('PATCH', '/auth/me', { birthYear: year - 21 })).status === 200, 'an adult birth year is saved');
  check((await a('GET', '/admin/users')).status === 403, 'admin pages refuse normal users');

  // --- A brand-new account --------------------------------------------------
  const empty = ['/finance/balance', `/finance/summary?${period}`, `/finance/daily?${period}`, '/finance/trends?months=6', '/finance/goals', `/finance/budgets?${period}`, '/forecast', '/future/overview', '/insights', '/subscriptions', '/wishlist', '/wishlist/summary', '/recurring', '/recurring/upcoming', '/chat', '/import/batches'];
  const broken = (await Promise.all(empty.map(async (p) => {
    const r = await b('GET', p);
    return r.status === 200 && !/NaN|Infinity/.test(JSON.stringify(r.data)) ? null : `${p} ${r.status}`;
  }))).filter(Boolean);
  check(broken.length === 0, `${empty.length} reads work with no data at all`, broken);

  // --- Validation -----------------------------------------------------------
  const cats = (await a('GET', '/finance/categories')).data;
  const food = cats.find((c) => c.name === 'Groceries');
  const fun = cats.find((c) => c.name === 'Entertainment');
  const pay = cats.find((c) => c.type === 'income');
  const spend = (over) => ({ type: 'expense', amount: 10, categoryId: food.id, date: today, paymentMethod: 'card', ...over });
  const bad = { 'negative amount': { amount: -5 }, 'text amount': { amount: '10' }, 'huge amount': { amount: 1e15 }, '31 February': { date: '2026-02-31' }, 'income category on an expense': { categoryId: pay.id }, 'unknown category': { categoryId: 'nope' }, 'unknown type': { type: 'savings' }, 'long note': { note: 'x'.repeat(500) } };
  const accepted = (await Promise.all(Object.entries(bad).map(async ([name, over]) => ((await a('POST', '/finance/transactions', spend(over))).status === 400 ? null : name)))).filter(Boolean);
  check(accepted.length === 0, `${Object.keys(bad).length} kinds of bad transaction are refused`, accepted);
  check((await a('GET', '/finance/summary?month=13&year=2026')).status === 400, 'month 13 is refused');

  // --- Money: balance, budgets, goals ----------------------------------------
  await a('POST', '/finance/transactions', { type: 'income', amount: 1000, categoryId: pay.id, date: today });
  const txn = (await a('POST', '/finance/transactions', spend({ amount: 40.1 }))).data;
  await a('POST', '/finance/transactions', spend({ amount: 500, isPending: true }));
  const budget = (await a('POST', '/finance/budgets', { categoryId: food.id, amount: 100, month, year })).data;
  const spent = (await a('GET', `/finance/budgets?${period}`)).data[0]?.spent;
  check(spent === 40.1, 'planned spending does not eat the budget', spent);

  const goal = (await a('POST', '/finance/goals', { name: 'QA bike', targetAmount: 300 })).data;
  const deposit = (await a('POST', '/finance/savings-deposits', { amount: 200, paymentMethod: 'card', goalId: goal.id })).data;
  const available = async () => (await a('GET', '/finance/balance')).data.available;
  check((await available()) === 759.9, 'available = in − out − saved', await available());
  check((await a('POST', `/finance/goals/${goal.id}/complete`, { paymentMethod: 'card' })).status < 300, 'a goal can be marked as bought');
  check((await available()) === 659.9, 'buying a goal uses savings first, then everyday money', await available());
  check((await a('POST', `/finance/goals/${goal.id}/complete`, { paymentMethod: 'card' })).status >= 400, 'a goal cannot be bought twice');

  // --- Recurring --------------------------------------------------------------
  const start = new Date(Date.UTC(year, month - 3, 1));
  const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  const made = await a('POST', '/recurring', { type: 'expense', name: 'QA rent', amount: 12, categoryId: food.id, frequency: 'monthly', interval: 2, nextDate: `${start.toISOString().slice(0, 7)}-${lastDay}` });
  const rule = made.data.rule ?? made.data;
  check(made.status < 300, 'a repeating payment with a past start is saved', made);
  await Promise.all([1, 2, 3, 4].map(() => a('GET', '/recurring')));
  const added = async () => (await a('GET', '/finance/transactions?limit=200')).data.data.filter((t) => t.recurringRuleId === rule.id);
  const dates = (await added()).map((t) => t.date.slice(0, 10));
  check(dates.length === made.data.backfilled && new Set(dates).size === dates.length, 'opening the app many times at once never doubles a payment', dates);
  await a('PUT', `/recurring/${rule.id}`, { active: false });
  await a('PUT', `/recurring/${rule.id}`, { active: true });
  const after = (await a('GET', '/recurring')).data.rules.find((r) => r.id === rule.id);
  check(after?.interval === 2 && after.active, 'pause and resume keep “every 2 months”', after?.interval);

  // --- Someone else's data -----------------------------------------------------
  const wish = (await a('POST', '/wishlist', { name: 'QA lamp', price: 30 })).data;
  const wishId = wish.item?.id ?? wish.id;
  const sub = (await a('POST', '/finance/subcategories', { name: 'QA sub', categoryId: fun.id })).data;
  const attempts = [
    ['PUT', `/finance/transactions/${txn.id}`, { amount: 1 }],
    ['DELETE', `/finance/transactions/${txn.id}`],
    ['POST', `/finance/transactions/${txn.id}/complete`],
    ['POST', `/recurring/from-transaction/${txn.id}`, { frequency: 'monthly' }],
    ['PUT', `/finance/budgets/${budget.id}`, { amount: 1 }],
    ['DELETE', `/finance/budgets/${budget.id}`],
    ['PUT', `/finance/goals/${goal.id}`, { name: 'stolen' }],
    ['DELETE', `/finance/goals/${goal.id}`],
    ['DELETE', `/finance/savings-deposits/${deposit.id}`],
    ['PUT', `/recurring/${rule.id}`, { amount: 1 }],
    ['DELETE', `/recurring/${rule.id}`],
    ['PUT', `/finance/subcategories/${sub.id}`, { name: 'stolen' }],
    ['DELETE', `/finance/subcategories/${sub.id}`],
    ['POST', `/wishlist/${wishId}/decide`, { decision: 'skipped' }],
    ['DELETE', `/wishlist/${wishId}`],
  ];
  const leaked = (await Promise.all(attempts.map(async ([m, p, body]) => ((await b(m, p, body)).status === 404 ? null : `${m} ${p.split('/').slice(0, 3).join('/')}`)))).filter(Boolean);
  check(leaked.length === 0, `${attempts.length} ways to touch another account's data all fail`, leaked);
  check((await b('POST', '/finance/transactions', spend({ categoryId: fun.id, subcategoryId: sub.id }))).status === 400, "another account's subcategory cannot be used");
  check((await b('POST', '/finance/savings-deposits', { amount: 5, paymentMethod: 'card', goalId: goal.id })).status >= 400, "another account's goal cannot receive money");
  check((await b('GET', '/finance/transactions')).data.pagination.total === 0, 'lists only show your own rows');

  // --- Undo ---------------------------------------------------------------------
  const extra = (await a('POST', '/finance/transactions', spend({ categoryId: fun.id }))).data;
  const removals = [`/finance/transactions/${extra.id}`, `/finance/budgets/${budget.id}`, `/finance/savings-deposits/${deposit.id}`, `/wishlist/${wishId}`];
  for (const path of removals) {
    const before = (await a('GET', '/finance/balance')).data.available;
    const undo = (await a('DELETE', path)).data?.undo;
    const stolen = await b('POST', '/undo', { token: undo });
    const back = await a('POST', '/undo', { token: undo });
    const again = await a('POST', '/undo', { token: undo });
    const after = (await a('GET', '/finance/balance')).data.available;
    check(stolen.status >= 400 && back.status === 201 && again.status === 409 && before === after, `undo restores ${path.split('/').slice(0, -1).join('/')} once, for its owner only`, [stolen.status, back.status, again.status, before, after]);
  }
  check((await a('POST', '/undo', { token: 'made-up' })).status >= 400, 'a made-up undo token is refused');
} catch (err) {
  check(false, `stopped early: ${err.message}`);
} finally {
  for (const user of accounts) {
    await user('DELETE', '/auth/me').catch(() => {});
    check((await user('GET', '/auth/me').catch(() => ({}))).status === 401, 'account deleted, its session no longer works');
  }
}

console.log(problems.length ? `\n${problems.length} problem(s)` : '\nOK: permissions, validation and money maths');
process.exit(problems.length ? 1 : 0);

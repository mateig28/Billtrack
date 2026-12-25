// API check for auto-save rules: validation, ownership, no duplicates, the safety buffer, caps, pause and undo.
// Makes two throwaway accounts through the normal sign-up and deletes them at the end.
// Usage: [BASE_URL=https://billtrack-ten.vercel.app] node scripts/smoke-autosave.mjs
const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const problems = [];
const check = (ok, what, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || detail === undefined ? '' : ` → ${JSON.stringify(detail).slice(0, 300)}`}`);
  if (!ok) problems.push(what);
};

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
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

const accounts = [];
async function account(tag) {
  const username = `qa_${tag}_${Date.now().toString(36)}`;
  const { status, data } = await call('POST', '/auth/signup', { body: { username, password: 'qa-password-123', adult: true } });
  if (status !== 201 && status !== 200) throw new Error(`sign-up failed: ${status} ${JSON.stringify(data)}`);
  const as = (method, path, body) => call(method, path, { token: data.token, body });
  accounts.push(as);
  return as;
}

const today = new Date().toISOString().slice(0, 10);

try {
  check((await call('GET', '/autosave')).status === 401 && (await call('GET', '/autosave/summary')).status === 401, 'signed-out visitors are refused');

  const a = await account('as');
  const b = await account('bs');
  const cats = (await a('GET', '/finance/categories')).data;
  const delivery = cats.find((c) => c.name === 'Food Delivery').id;
  const pay = cats.find((c) => c.name === 'Part-time Job').id;
  const goal = (await a('POST', '/finance/goals', { name: 'Laptop', targetAmount: 900 })).data;
  const addTx = (type, amount, categoryId) => a('POST', '/finance/transactions', { type, amount, categoryId, date: today, paymentMethod: 'card' });

  const empty = await a('GET', '/autosave');
  check(empty.status === 200 && empty.data.rules.length === 0 && empty.data.monthTotal === 0, 'an account with no rules reads fine', empty);
  check((await a('GET', '/autosave/summary')).data.rules === 0, 'the Home summary says there are no rules');

  const make = (who, over) => who('POST', '/autosave/rules', { type: 'payday_percent', goalId: goal.id, config: { percent: 10, minIncome: 100 }, ...over });
  check((await make(a, { config: { percent: 150 } })).status === 400, 'a silly percentage is refused');
  check((await make(a, { type: 'magic' })).status === 400, 'an unknown rule type is refused');
  check((await make(a, { capMonthly: -5 })).status === 400, 'a negative cap is refused');
  check((await make(b, {})).status === 404, 'another person’s goal can’t be targeted');

  const payday = await make(a, {});
  check(payday.status === 201, 'a payday rule is created', payday);
  await addTx('income', 1000, pay);

  const reads = await Promise.all([a('GET', '/autosave'), a('GET', '/autosave'), a('GET', '/autosave/summary')]);
  check(reads.every((r) => r.status === 200), 'reads at the same moment work', reads.map((r) => r.status));
  let view = (await a('GET', '/autosave')).data;
  const applied = view.runs.filter((r) => r.status === 'applied');
  check(applied.length === 1 && applied[0].amount === 100 && view.monthTotal === 100, 'payday sets aside 10% exactly once', view.runs);
  const deposits = (await a('GET', '/finance/savings-deposits?limit=50')).data.data;
  check(deposits.length === 1 && deposits[0].goalId === goal.id, 'one deposit, on the goal', deposits);

  check((await b('POST', `/autosave/runs/${applied[0].id}/undo`)).status === 404, 'another person can’t undo it');
  check((await b('PATCH', `/autosave/rules/${payday.data.id}`, { active: false })).status === 404, 'another person can’t pause it');
  check((await b('DELETE', `/autosave/rules/${payday.data.id}`)).status === 404, 'another person can’t delete it');

  check((await a('POST', '/autosave/remind')).status === 200, 'a bank-app reminder can be requested');
  check((await a('POST', `/autosave/runs/${applied[0].id}/undo`)).status === 200, 'undo works');
  check((await a('POST', `/autosave/runs/${applied[0].id}/undo`)).status === 400, 'undo only once');
  view = (await a('GET', '/autosave')).data;
  check(view.monthTotal === 0 && view.runs.length === 1 && view.runs[0].status === 'undone', 'an undone run is not applied again', view.runs);

  // Guilty-pleasure tax with a cap
  const tax = await make(a, { type: 'guilty_tax', config: { categoryIds: [delivery], mode: 'fixed', value: 2 }, capMonthly: 3 });
  check(tax.status === 201, 'a guilty-pleasure tax is created', tax);
  await addTx('expense', 25, delivery);
  await a('GET', '/autosave');
  await addTx('expense', 18, delivery);
  await a('GET', '/autosave');
  await addTx('expense', 12, delivery);
  view = (await a('GET', '/autosave')).data;
  const taxed = view.runs.filter((r) => r.ruleId === tax.data.id);
  const total = taxed.filter((r) => r.status === 'applied').reduce((s, r) => s + r.amount, 0);
  check(total === 3 && taxed.some((r) => r.status === 'skipped'), 'the monthly cap holds', taxed);

  // Pause
  await a('PATCH', `/autosave/rules/${tax.data.id}`, { active: false });
  const before = view.runs.length;
  await addTx('expense', 9, delivery);
  view = (await a('GET', '/autosave')).data;
  check(view.runs.length === before, 'a paused rule does nothing', view.runs);

  // Safety buffer: spend almost everything, then ask for more than is left
  const groceries = cats.find((c) => c.name === 'Groceries').id;
  await addTx('expense', 900, groceries);
  const big = await make(a, { type: 'payday_fixed', config: { amount: 500, minIncome: 100 } });
  view = (await a('GET', '/autosave')).data;
  const blocked = view.runs.filter((r) => r.ruleId === big.data.id);
  check(blocked.length === 1 && blocked[0].status === 'skipped', 'money below the safety buffer is never set aside', blocked);

  for (const type of ['roundup', 'sweep']) {
    const r = await make(a, { type, config: type === 'roundup' ? { to: 1, every: 'week' } : { keep: 0 } });
    check(r.status === 201, `a ${type} rule is created`, r);
  }
  const preview = await a('POST', '/autosave/preview', { type: 'roundup', config: { to: 5, every: 'day' } });
  check(preview.status === 200 && typeof preview.data.amount === 'number', 'preview answers', preview);

  check((await a('DELETE', `/autosave/rules/${payday.data.id}`)).status === 200, 'a rule can be deleted');
} catch (err) {
  check(false, 'the script ran to the end', String(err));
} finally {
  for (const as of accounts) await as('DELETE', '/auth/me', { password: 'qa-password-123' });
}

console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll good');
process.exit(problems.length ? 1 : 0);

// Calendar check, no browser: the month and week endpoints against data made through the normal API.
// Makes two throwaway accounts and deletes them at the end.
// Usage: [BASE_URL=https://billtrack-ten.vercel.app] node scripts/smoke-calendar.mjs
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

const accounts = [];
async function account(tag) {
  const username = `qa_${tag}_${Date.now().toString(36)}`;
  const password = 'qa-password-123';
  const { status, data } = await call('POST', '/auth/signup', { body: { username, password, adult: true } });
  if (status !== 201 && status !== 200) throw new Error(`sign-up failed: ${status} ${JSON.stringify(data)}`);
  const client = as(data.token);
  accounts.push({ client, password });
  return client;
}

const now = new Date();
const key = (d) => d.toISOString().slice(0, 10);
const plus = (n) => key(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + n, 12)));
const today = plus(0);
const soon = plus(3);
const monthOf = (k) => k.slice(0, 7);

try {
  check((await call('GET', '/calendar/month?month=' + monthOf(today))).status === 401, 'month needs a login');
  check((await call('GET', '/calendar/upcoming')).status === 401, 'upcoming needs a login');

  const a = await account('cal_a');
  const b = await account('cal_b');

  for (const bad of ['', '2026-13', 'soon', '1999-01', '2090-01']) {
    const r = await a('GET', `/calendar/month?month=${bad}`);
    check(r.status === 400, `month "${bad}" is refused`, r);
  }

  const blank = await b('GET', `/calendar/month?month=${monthOf(today)}`);
  check(blank.status === 200 && blank.data.days.length >= 28 && blank.data.days.every((d) => d.date.startsWith(monthOf(today))) && blank.data.days.every((d) => !d.items.length && d.balance === undefined), 'a brand-new account gets an empty month', blank.status);

  const cats = (await a('GET', '/finance/categories')).data;
  const food = cats.find((c) => c.name === 'Groceries');
  const pay = cats.find((c) => c.type === 'income');
  await a('POST', '/finance/transactions', { type: 'income', amount: 1000, categoryId: pay.id, date: today });
  await a('POST', '/finance/transactions', { type: 'expense', amount: 40.1, categoryId: food.id, date: today, merchant: 'Corner shop' });
  await a('POST', '/finance/transactions', { type: 'expense', amount: 25, categoryId: food.id, date: soon, isPending: true, note: 'Planned dinner' });
  const rule = await a('POST', '/recurring', { type: 'expense', name: 'Phone plan', amount: 12, categoryId: food.id, frequency: 'monthly', nextDate: soon });
  check(rule.status === 201 || rule.status === 200, 'a repeating bill is saved', rule);

  const day = async (client, date) => (await client('GET', `/calendar/month?month=${monthOf(date)}`)).data.days.find((d) => d.date === date);
  const now_ = await day(a, today);
  check(now_.net === 959.9 && now_.spend === 40.1, "today's net is income minus spending", now_);
  check(now_.markers.includes('income') && now_.markers.includes('expense') && now_.heat > 0, 'today has its markers and heat', now_);
  check(typeof now_.balance === 'number', 'today has a balance', now_.balance);
  const ahead = await day(a, soon);
  check(ahead.markers.includes('bill') && ahead.spend === 37 && ahead.items.length === 2, 'the planned spend and the bill show up ahead', ahead);
  check(typeof ahead.balance === 'number' && ahead.balance < now_.balance, 'the forecast balance drops after them', ahead.balance);

  // An auto-save rule tied to repeating income shows up on the day the money lands.
  const goal = await a('POST', '/finance/goals', { name: 'Trip', targetAmount: 500 });
  await a('POST', '/recurring', { type: 'income', name: 'Side job', amount: 200, categoryId: pay.id, frequency: 'monthly', nextDate: soon });
  const auto = await a('POST', '/autosave/rules', { type: 'payday_fixed', goalId: goal.data?.id, config: { amount: 20 } });
  if (auto.status === 201 || auto.status === 200) {
    const saving = await day(a, soon);
    check(saving.markers.includes('autosave') && saving.items.some((i) => i.title === 'Auto-save → Trip' && i.amount === 20), 'a coming auto-save is listed', saving.items);
  } else check(false, 'an auto-save rule is saved', auto);

  const week = await a('GET', '/calendar/upcoming');
  check(week.status === 200 && week.data.days.length === 7 && week.data.days[0].date === today, 'upcoming is today plus six days', week.status);
  check(week.data.days.some((d) => d.items.some((i) => i.title === 'Phone plan')), 'the bill is in the week ahead');

  const other = JSON.stringify((await b('GET', '/calendar/upcoming')).data);
  check(!other.includes('Phone plan') && !other.includes('Corner shop'), "another account sees none of it");

  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 12));
  const past = await a('GET', `/calendar/month?month=${monthOf(key(last))}`);
  check(past.status === 200 && past.data.days.every((d) => d.balance === undefined), 'a past month has no forecast', past.status);

  const started = Date.now();
  await a('GET', `/calendar/month?month=${monthOf(today)}`);
  check(Date.now() - started < 5000, `a month answers quickly (${Date.now() - started} ms)`);
} catch (err) {
  check(false, 'the script ran to the end', String(err));
} finally {
  for (const { client, password } of accounts) {
    const r = await client('DELETE', '/auth/me', { password });
    check(r.status === 200 || r.status === 204, 'throwaway account deleted', r);
  }
}

console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll calendar checks passed');
process.exit(problems.length ? 1 : 0);

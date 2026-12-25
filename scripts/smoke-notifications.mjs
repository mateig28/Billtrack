// API check for the inbox and push settings: who may see what, preferences, the poll and the test notification.
// Makes two throwaway accounts through the normal sign-up and deletes them at the end, so it is safe on any environment.
// Usage: [BASE_URL=https://billtrack-ten.vercel.app] node scripts/smoke-notifications.mjs
const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const problems = [];
const check = (ok, what, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || detail === undefined ? '' : ` → ${JSON.stringify(detail).slice(0, 200)}`}`);
  if (!ok) problems.push(what);
};

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

const password = 'qa-password-123';
async function account(tag) {
  const username = `qa_${tag}_${Date.now().toString(36)}`;
  const { status, data } = await call('POST', '/auth/signup', { body: { username, password, adult: true } });
  if (status !== 201 && status !== 200) throw new Error(`sign-up failed: ${status} ${JSON.stringify(data)}`);
  const as = (method, path, body) => call(method, path, { token: data.token, body });
  return as;
}

const accounts = [];
try {
  const closed = ['/notifications', '/notifications/poll', '/notifications/settings'];
  const open = (await Promise.all(closed.map(async (p) => ((await call('GET', p)).status === 401 ? null : p)))).filter(Boolean);
  check(open.length === 0, 'the inbox refuses visitors', open);
  check((await call('POST', '/notifications/test')).status === 401, 'so does the test button');

  const a = await account('na');
  accounts.push(a);
  const b = await account('nb');
  accounts.push(b);

  const empty = await a('GET', '/notifications');
  check(empty.status === 200 && empty.data.items.length === 0 && empty.data.unread === 0, 'a new inbox is empty', empty);
  const poll = await a('GET', '/notifications/poll?tz=Europe/Bucharest');
  check(poll.status === 200 && poll.data.unread === 0, 'the poll answers', poll);
  check((await a('GET', '/notifications/poll?tz=Not/AZone')).status === 200, 'an odd time zone is ignored, not an error');

  // --- Settings -------------------------------------------------------------
  const first = (await a('GET', '/notifications/settings')).data;
  check(first.timezone === 'Europe/Bucharest' && first.devices === 0, 'the time zone is remembered', first);
  check(first.prefs.quiet.from === '22:00' && first.prefs.quiet.to === '08:00' && Object.values(first.prefs.groups).every(Boolean), 'defaults: everything on, quiet 22:00–08:00', first.prefs);
  const saved = await a('PUT', '/notifications/settings', { groups: { budgets: false }, quiet: { from: '23:30' } });
  check(saved.status === 200 && saved.data.prefs.groups.budgets === false && saved.data.prefs.groups.friends === true && saved.data.prefs.quiet.from === '23:30' && saved.data.prefs.quiet.to === '08:00', 'a change saves and leaves the rest alone', saved.data);
  check((await a('PUT', '/notifications/settings', { quiet: { from: '25:00' } })).status === 400, 'a bad time is refused');
  check((await a('PUT', '/notifications/settings', { timezone: 'Nowhere' })).status === 400, 'a bad time zone is refused');
  check((await b('GET', '/notifications/settings')).data.prefs.groups.budgets === true, 'settings are per person');

  // --- Subscriptions ----------------------------------------------------------
  const keys = { p256dh: `B${'a'.repeat(86)}`, auth: 'a'.repeat(22) };
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://169.254.169.254/latest', 'https://example.com/push']) {
    check((await a('POST', '/notifications/subscribe', { endpoint, keys })).status === 400, `refuses to post to ${endpoint}`);
  }
  const endpoint = `https://fcm.googleapis.com/fcm/send/qa-${Date.now().toString(36)}`;
  check((await a('POST', '/notifications/subscribe', { endpoint, keys })).status === 201, 'a device subscribes');
  check((await a('POST', '/notifications/subscribe', { endpoint, keys })).status === 201, 'twice is fine');
  check((await a('GET', '/notifications/settings')).data.devices === 1, 'and counts once');
  await b('POST', '/notifications/unsubscribe', { endpoint });
  check((await a('GET', '/notifications/settings')).data.devices === 1, 'another account can’t remove it');
  await a('POST', '/notifications/unsubscribe', { endpoint });
  check((await a('GET', '/notifications/settings')).data.devices === 0, 'unsubscribe removes it');

  // --- The inbox --------------------------------------------------------------
  const test = await a('POST', '/notifications/test');
  check(test.status === 201 && test.data.push === 'skipped', 'a test with no device lands in the inbox only', test);
  await a('POST', '/notifications/test');
  const list = (await a('GET', '/notifications')).data;
  check(list.items.length === 2 && list.unread === 2 && list.items[0].link === '/notifications', 'both show up unread', list);
  const [one] = list.items;
  check((await b('POST', `/notifications/${one.id}/read`)).status === 404, 'someone else can’t touch it');
  check((await b('GET', '/notifications')).data.items.length === 0, 'or see it');
  const read = await a('POST', `/notifications/${one.id}/read`);
  check(read.status === 200 && read.data.unread === 1, 'mark one read', read);
  check((await a('POST', `/notifications/${one.id}/read`)).status === 200, 'reading it again is fine');
  await a('POST', '/notifications/read-all');
  check((await a('GET', '/notifications/poll')).data.unread === 0, 'mark all read');

  // --- A real trigger ---------------------------------------------------------
  const c = await account('nc');
  accounts.push(c);
  const groceries = (await c('GET', '/finance/categories')).data.find((x) => x.name === 'Groceries');
  const now = new Date();
  await c('POST', '/finance/budgets', { categoryId: groceries.id, amount: 50, month: now.getUTCMonth() + 1, year: now.getUTCFullYear() });
  await c('POST', '/finance/transactions', { type: 'expense', amount: 45, categoryId: groceries.id, date: now.toISOString().slice(0, 10), paymentMethod: 'card' });
  await c('GET', '/notifications/poll?tz=UTC');
  const got = (await c('GET', '/notifications')).data.items.filter((n) => n.type === 'budget');
  check(got.length === 1 && got[0].title.includes('90%') && got[0].link === '/budgets', 'a budget at 90% says so, once', got);
} catch (err) {
  check(false, 'the run finished', String(err));
} finally {
  for (const who of accounts) check((await who('DELETE', '/auth/me', { password })).status < 300, 'throwaway account deleted');
}

console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll good.');
process.exit(problems.length ? 1 : 0);

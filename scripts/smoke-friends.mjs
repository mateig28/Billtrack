// Friends, splits and debts between two throwaway accounts, API only. Deletes both at the end.
// Usage: [BASE_URL=https://billtrack-ten.vercel.app] node scripts/smoke-friends.mjs
const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const problems = [];
const check = (ok, what, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || detail === undefined ? '' : ` → ${JSON.stringify(detail).slice(0, 300)}`}`);
  if (!ok) problems.push(what);
};

async function call(method, path, token, body) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const accounts = [];
async function account(tag) {
  const username = `qa_${tag}_${Date.now().toString(36)}`;
  const { status, data } = await call('POST', '/auth/signup', null, { username, password: 'qa-password-123', adult: true });
  if (status !== 201 && status !== 200) throw new Error(`sign-up failed: ${status} ${JSON.stringify(data)}`);
  const token = data.token;
  const api = (method, path, body) => call(method, path, token, body);
  api.id = data.user.id;
  api.username = username;
  accounts.push(api);
  return api;
}

const today = new Date().toISOString().slice(0, 10);
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const near = (a, b) => Math.abs(a - b) < 0.005;

/** Vee, the test friend. */
async function testFriend(c) {
  const vee = (await c('POST', '/social/buddy')).data;
  check(vee.status === 'accepted', 'Vee accepts at once', vee);
  const lent = await c('POST', '/social/debts', { direction: 'owes_me', other: vee.userId, amount: 12, reason: 'Coffee' });
  await c('POST', `/social/debts/${lent.data.id}/nudge`, { message: 'Coffee money?' });
  await sleep(11_000);
  const actions = (await c('GET', '/social/feed?filter=action')).data.actions;
  const pay = actions.find((x) => x.kind === 'payment');
  check(!!pay && pay.amount === 12 && pay.person.isBot, 'Vee pays after a nudge', actions);
  check((await c('POST', `/social/payments/${pay?.id}/confirm`)).status === 200, 'and it can be confirmed');
  const back = await c('POST', '/social/debts', { direction: 'i_owe', other: vee.userId, amount: 5, reason: 'Snacks' });
  const sent = await c('POST', '/social/payments', { with: vee.userId, direction: 'i_paid', amount: 5, debtId: back.data.id });
  await sleep(8_000);
  await c('GET', '/social/badge');
  check(near((await c('GET', `/social/debts/${back.data.id}`)).data.left, 0), 'Vee confirms my payment', sent.data);
}

/** Split an existing transaction and undo it. */
async function splitExisting(a) {
  const food = (await a('GET', '/finance/categories')).data.find((x) => x.name === 'Eating Out').id;
  const dad = (await a('POST', '/social/guests', { name: 'Dad' })).data;
  const own = await a('POST', '/finance/transactions', { type: 'expense', amount: 40, categoryId: food, date: today, paymentMethod: 'card' });
  const fromTx = await a('POST', '/social/expenses', { payer: a.id, amount: 40, sourceTxId: own.data.id, description: 'Dinner', categoryId: food, date: today, method: 'equal', parties: [a.id, dad.party] });
  const mine = async () => (await a('GET', '/finance/transactions?limit=200')).data.data.find((t) => t.id === own.data.id);
  check(near((await mine()).amount, 20), 'the original now holds only my share');
  await a('DELETE', `/social/expenses/${fromTx.data.id}`);
  check(near((await mine()).amount, 40), 'deleting the split restores it');
}

try {
  const [a, b, c, d, e] = await Promise.all(['fa', 'fb', 'fc', 'fd', 'fe'].map(account));
  // These two don't touch the others' money, so they run alongside.
  const alongside = Promise.all([testFriend(d), splitExisting(e)]);
  const run = Date.now().toString(36).slice(-6);

  check((await call('GET', '/social/friends')).status === 401, 'friends need a login');
  check((await a('PUT', '/social/handle', { handle: 'admin' })).status === 400, 'reserved handles are refused');
  for (const [who, h] of [[a, `qa.a.${run}`], [b, `qa.b.${run}`]]) check((await who('PUT', '/social/handle', { handle: h })).data.handle === h, `handle ${h} saved`);
  check((await b('PUT', '/social/handle', { handle: `qa.a.${run}` })).status === 409, 'a taken handle is a 409');
  check((await b('GET', `/social/handle-check?handle=qa.a.${run}`)).data.available === false, 'availability check sees it');
  const meA = (await a('GET', '/social/me')).data;
  const meB = (await b('GET', '/social/me')).data;
  check(/^VR-.{4}-.{2}$/.test(meA.code), 'friend code issued', meA);
  const invite = await call('GET', `/social/invite/${meA.code}`);
  check(invite.status === 200 && !JSON.stringify(invite.data).includes(a.username), 'invite page works signed out and hides the username', invite.data);

  // Friendship
  check((await b('POST', '/social/requests', { handle: `qa.a.${run.slice(0, 3)}` })).status === 404, 'partial handles find nobody');
  check((await b('POST', '/social/requests', { handle: a.username })).status === 404, 'login usernames are not searchable');
  const req = await b('POST', '/social/requests', { code: meA.code.toLowerCase() });
  check(req.data?.status === 'pending', 'request by code is pending', req.data);
  const incoming = (await a('GET', '/social/friends')).data.incoming;
  check(incoming.length === 1, 'the other side sees it', incoming);
  check((await c('POST', `/social/requests/${incoming[0]?.id}/accept`)).status === 404, 'a stranger cannot accept it');
  check((await a('POST', `/social/requests/${incoming[0].id}/accept`)).status === 200, 'accepted');
  check((await a('GET', '/social/friends')).data.friends.length === 1, 'now friends');

  const cats = (await a('GET', '/finance/categories')).data;
  const food = cats.find((x) => x.name === 'Eating Out').id;
  const expense = (over) => ({ payer: a.id, amount: 30, description: 'Pizza night', categoryId: food, date: today, method: 'equal', parties: [a.id, b.id], ...over });

  check((await a('POST', '/social/expenses', expense({ parties: [a.id, c.id] }))).status === 400, 'cannot split with a non-friend');
  const guest = (await a('POST', '/social/guests', { name: 'Dad' })).data;
  check(guest.party?.startsWith('g:'), 'guest created', guest);

  // All five methods
  const cases = {
    equal: [{}, 15],
    exact: [{ values: { [a.id]: 10, [b.id]: 20 } }, 20],
    percent: [{ values: { [a.id]: 25, [b.id]: 75 } }, 22.5],
    shares: [{ values: { [a.id]: 2, [b.id]: 1 } }, 10],
    items: [{ items: [{ name: 'Margherita', amount: 12, parties: [a.id] }, { name: 'Diavola', amount: 15, parties: [b.id] }] }, 16.67],
  };
  const made = {};
  let owed = 0;
  for (const work of Object.entries(cases).map(async ([method, [over, share]]) => {
    const r = await a('POST', '/social/expenses', expense({ method, description: `Split ${method}`, ...over }));
    made[method] = r.data?.id;
    const d = r.data?.id ? (await b('GET', `/social/expenses/${r.data.id}`)).data : null;
    const theirs = d?.shares.find((s) => s.party === b.id)?.amount;
    check(near(theirs ?? -1, share), `${method} split gives B ${share}`, { r: r.data, theirs });
    owed += theirs ?? 0;
  }))
    await work;
  check((await c('GET', `/social/expenses/${made.equal}`)).status === 404, 'outsiders cannot open a split');
  check((await b('PUT', `/social/expenses/${made.equal}`, expense({ amount: 1 }))).status === 403, 'only the creator edits');
  const balA = (await a('GET', '/social/friends')).data;
  const balB = (await b('GET', '/social/friends')).data;
  check(near(balA.owedToYou, owed) && near(balB.youOwe, owed), 'both sides agree on the balance', { a: balA.owedToYou, b: balB.youOwe, owed });

  check((await b('POST', `/social/expenses/${made.equal}/respond`, { accept: false, note: 'I had a salad' })).status === 200, 'B disputes');
  check((await a('GET', '/social/feed')).data.actions.some((x) => x.kind === 'dispute'), 'A sees the dispute');
  check((await a('PUT', `/social/expenses/${made.equal}`, expense({ amount: 20 }))).status === 200, 'A edits it');
  check((await b('POST', `/social/expenses/${made.equal}/respond`, { accept: true })).status === 200, 'B accepts');
  owed -= 5;
  check((await a('DELETE', `/social/expenses/${made.shares}`)).status === 200, 'A deletes one');
  owed -= 10;
  check(near((await a('GET', '/social/friends')).data.owedToYou, owed), 'balances recompute', owed);

  const tx = (await b('GET', '/finance/transactions?limit=100')).data.data;
  check(near(tx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0), owed), "B's spending is exactly B's shares", { owed });
  check(!JSON.stringify((await b('GET', `/social/people/${a.id}`)).data).includes('paymentLinks'), 'profile has no raw account data');

  // IOU with due date and instalments, partial payment, nudge, settle
  const iou = await a('POST', '/social/debts', { direction: 'owes_me', other: b.id, amount: 150, reason: 'Tickets', dueDate: inDays(-3), installments: 3, moneyMoved: true });
  check(!!iou.data?.id, 'IOU in three parts', iou.data);
  let detail = (await b('GET', `/social/debts/${iou.data.id}`)).data;
  check(detail.installments?.length === 3 && detail.status === 'overdue' && detail.direction === 'i_owe', 'B sees it overdue with a plan', detail);
  check((await c('GET', `/social/debts/${iou.data.id}`)).status === 404, 'outsiders cannot open a debt');
  check((await a('POST', `/social/debts/${iou.data.id}/dispute`, { note: null })).status === 403, 'whoever wrote it cannot settle a dispute about it');
  check((await a('PATCH', '/auth/me', { currency: 'USD' })).status === 409, 'currency stays while a friend’s balance is open');
  check((await b('POST', `/social/debts/${iou.data.id}/forgive`)).status === 403, 'the debtor cannot forgive it');
  check((await b('POST', `/social/debts/${iou.data.id}/nudge`, { message: 'hi' })).status === 404, 'the debtor cannot nudge');
  check((await a('POST', `/social/debts/${iou.data.id}/nudge`, { message: 'Gentle reminder!' })).status === 200, 'A nudges');
  check((await a('POST', `/social/debts/${iou.data.id}/nudge`, { message: 'Again!' })).status === 429, 'once a day');

  const part = await b('POST', '/social/payments', { with: a.id, direction: 'i_paid', amount: 50, debtId: iou.data.id, method: 'bank' });
  check(part.data?.status === 'pending', 'partial payment waits for A', part.data);
  check((await b('POST', `/social/payments/${part.data.id}/confirm`)).status === 404, 'B cannot confirm their own payment');
  check((await a('POST', `/social/payments/${part.data.id}/confirm`)).status === 200, 'A confirms');
  detail = (await a('GET', `/social/debts/${iou.data.id}`)).data;
  check(near(detail.left, 100) && detail.timeline.length >= 3, 'remaining and history updated', detail);

  const all = (await a('GET', '/social/friends')).data.owedToYou;
  const full = await a('POST', '/social/payments', { with: b.id, direction: 'they_paid', amount: all });
  check(full.data?.status === 'confirmed', 'creditor records a full settle-up', full.data);
  check(near((await a('GET', '/social/friends')).data.owedToYou, 0), 'all square');

  // Payment links only for friends
  check((await a('PUT', '/social/payment-links', { revolut: 'qaalex', iban: 'GB82 WEST 1234 5698 7654 32' })).status === 200, 'payment links saved');
  check((await b('GET', `/social/people/${a.id}`)).data.links.iban === 'GB82WEST12345698765432', 'a friend sees the IBAN');
  check((await c('GET', `/social/people/${a.id}`)).status === 404, 'a stranger sees nothing');

  // Group, simplify, bills
  check((await c('POST', '/social/requests', { handle: `qa.a.${run}` })).status === 200, 'C asks A');
  const fromC = (await a('GET', '/social/friends')).data.incoming[0];
  await a('POST', `/social/requests/${fromC.id}/accept`);
  const group = (await a('POST', '/social/groups', { name: 'Flat QA', emoji: '🏠', type: 'flat', members: [b.id, c.id, guest.party] })).data;
  check(!!group.id, 'group with a guest', group);
  const inGroup = (over) => expense({ groupId: group.id, parties: [a.id, b.id, c.id], ...over });
  await a('POST', '/social/expenses', inGroup({ amount: 30, payer: a.id, parties: [a.id, b.id] }));
  await c('POST', '/social/expenses', inGroup({ amount: 30, payer: c.id, parties: [c.id, a.id], description: 'Cleaning' }));
  let view = (await b('GET', `/social/groups/${group.id}`)).data;
  check(view.transfers?.length === 1 && view.transfers[0].from.party === b.id && view.transfers[0].to.party === c.id && view.transfers[0].amount === 15, 'simplified to B pays C', view.transfers);
  check((await b('DELETE', `/social/groups/${group.id}/members/${b.id}`)).status === 409, 'cannot leave with a balance');
  const simple = await b('POST', '/social/payments', { with: c.id, direction: 'i_paid', amount: 15, groupId: group.id });
  check(simple.data?.status === 'pending', 'paying the simplified amount works', simple.data);
  await c('POST', `/social/payments/${simple.data.id}/confirm`);
  view = (await a('GET', `/social/groups/${group.id}`)).data;
  check(view.transfers.length === 0 && view.members.every((m) => m.net === 0), 'group is square', view.transfers);
  check((await b('DELETE', `/social/groups/${group.id}/members/${b.id}`)).status === 200, 'B leaves');

  const rent = await a('POST', `/social/groups/${group.id}/bills`, { name: 'Rent', amount: 900, categoryId: food, dayOfMonth: new Date().getUTCDate(), payer: a.id, parties: [a.id, c.id] });
  check(!!rent.data?.id, 'repeating bill added', rent.data);
  await a('GET', `/social/groups/${group.id}`);
  view = (await a('GET', `/social/groups/${group.id}`)).data;
  check(view.expenses.filter((e) => e.description === 'Rent').length === 1, 'this month is added exactly once', view.expenses.map((e) => e.description));

  await alongside;
  for (const path of ['/social/home', '/social/feed', '/social/groups', '/social/debts', '/social/contacts', '/social/badge']) check((await c('GET', path)).status === 200, `${path} answers`);
  check((await a('POST', `/social/friends/${b.id}/block`)).status === 200, 'block');
  check((await b('POST', '/social/requests', { handle: `qa.a.${run}` })).data.status === 'pending', 'a blocked request looks sent');
  check((await a('GET', '/social/friends')).data.incoming.length === 0, 'and never arrives');
} catch (err) {
  check(false, 'run finished', String(err?.stack ?? err));
} finally {
  await Promise.all(
    accounts.map(async (api) => {
      const r = await api('DELETE', '/auth/me').catch((e) => ({ status: String(e) }));
      if (r.status !== 204) check(false, `delete ${api.username}`, r);
    }),
  );
}

console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll good.');
process.exit(problems.length ? 1 : 0);

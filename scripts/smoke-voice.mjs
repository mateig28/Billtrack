// "Speak it" at API level: who may call it, bad input, reading a line of text, and saving every kind of item.
// Makes two throwaway accounts and deletes them at the end, so it is safe on any environment.
// Usage: [BASE_URL=...] [LIVE=1] node scripts/smoke-voice.mjs
// LIVE=1 also reads the four example utterances (four AI calls; without AI the simple parser must manage).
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

const password = 'qa-password-123';
async function account(tag) {
  const username = `qa_voice_${tag}_${Date.now().toString(36)}`;
  const { status, data } = await call('POST', '/auth/signup', { body: { username, password, adult: true } });
  if (status !== 201 && status !== 200) throw new Error(`sign-up failed: ${status} ${JSON.stringify(data)}`);
  const me = (method, path, body) => call(method, path, { token: data.token, body });
  me.remove = () => me('DELETE', '/auth/me');
  return me;
}

const today = new Date().toISOString().slice(0, 10);
const accounts = [];
try {
  for (const [method, path] of [['GET', '/voice/status'], ['POST', '/voice/parse'], ['POST', '/voice/sample'], ['POST', '/voice/save']]) {
    check((await call(method, path)).status === 401, `${path} refuses visitors`);
  }
  const a = await account('a');
  accounts.push(a);
  const b = await account('b');
  accounts.push(b);

  check(typeof (await a('GET', '/voice/status')).data?.ai === 'boolean', 'status says whether AI is on');
  check((await a('POST', '/voice/sample', {})).status === 403, 'the sample is for demo visitors only');
  for (const [what, body] of [['nothing', {}], ['empty text', { text: '  ' }], ['long text', { text: 'x'.repeat(600) }], ['audio without a type', { audio: 'AAAA' }], ['a video', { audio: 'AAAA', mediaType: 'video/mp4' }], ['not base64', { audio: '<<<', mediaType: 'audio/webm' }]]) {
    const r = await b('POST', '/voice/parse', body);
    check(r.status === 400, `parse refuses ${what}`, r);
  }

  const read = async (text) => {
    const r = await a('POST', '/voice/parse', { text, today });
    check(r.status === 200 && r.data.items.length > 0, `reads “${text}” (${r.data?.engine})`, r.data);
    return r.data?.items ?? [];
  };
  const two = await read('Coffee 3.50 and bus ticket 2');
  check(two.map((i) => `${i.kind}:${i.amount}`).join() === 'expense:3.5,expense:2', 'two expenses come out', two);
  if (process.env.LIVE) {
    const [split] = await read('12 euro pizza with Mara and Leo, I paid');
    check(split?.kind === 'split' && split.amount === 12 && split.payer === 'me' && split.people.map((p) => p.said).join() === 'Mara,Leo', 'a split with Mara and Leo, paid by me', split);
    const [pay] = await read('Got 450 from my shift');
    check(pay?.kind === 'income' && pay.amount === 450 && !!pay.categoryId, 'income from a shift', pay);
    const [owed] = await read('Leo owes me 20 for the concert, by Friday');
    check(owed?.kind === 'iou' && owed.amount === 20 && owed.direction === 'owes_me' && owed.dueDate > today && new Date(`${owed.dueDate}T12:00:00Z`).getUTCDay() === 5, 'an IOU due on Friday', owed);
  }

  // --- Saving ---------------------------------------------------------------
  const cats = (await a('GET', '/finance/categories')).data;
  const food = cats.find((c) => c.name === 'Eating Out').id;
  const job = cats.find((c) => c.name === 'Part-time Job').id;
  const item = (over) => ({ kind: 'expense', amount: 3.5, description: 'Coffee', date: today, categoryId: food, paymentMethod: 'card', ...over });
  const save = (who, items) => who('POST', '/voice/save', { items, today });

  const all = await save(a, [
    item({}),
    item({ kind: 'income', amount: 450, description: 'Shift', categoryId: job }),
    item({ kind: 'split', amount: 12, description: 'Pizza', people: [{ guestName: 'Mara' }, { guestName: 'Leo' }], payer: 'me', includeMe: true }),
    item({ kind: 'iou', amount: 20, description: 'Concert', person: { guestName: 'leo' }, direction: 'owes_me', dueDate: today }),
  ]);
  check(all.status === 201 && all.data.saved.length === 4, 'saves an expense, income, a split and an IOU', all.data);
  const rows = (await a('GET', '/finance/transactions?limit=50')).data.data;
  const spent = rows.filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount, 0);
  check(Math.abs(spent - 7.5) < 0.001, 'spending holds only my own share (3.50 + 4)', rows.map((r) => `${r.type}:${r.amount}`));
  check(rows.some((r) => r.type === 'transfer_out' && r.amount === 8), 'the friends’ 8 left as a transfer', rows.length);
  check(rows.some((r) => r.merchant === 'Coffee' && r.source === 'manual'), 'the record is marked manual');

  const mixed = await save(a, [item({ amount: -1 }), item({ categoryId: job }), item({ description: 'Tea', amount: 2 })]);
  check(mixed.status === 201 && mixed.data.saved.join() === '2' && mixed.data.errors.length === 2, 'bad items are reported one by one', mixed.data);
  const me = (await a('GET', '/auth/me')).data;
  const myId = me.id ?? me.user?.id;
  const foreign = await save(b, [
    item({ kind: 'iou', person: { party: myId }, direction: 'owes_me' }),
    item({ kind: 'split', people: [{ party: myId }], payer: 'me', includeMe: true }),
  ]);
  check(foreign.status === 400 && foreign.data.saved.length === 0, 'someone who isn’t a friend can’t be pulled in', foreign.data);
  check((await save(a, [])).status === 400, 'an empty save is refused');
} catch (err) {
  check(false, 'the script ran to the end', String(err));
} finally {
  for (const who of accounts) {
    const r = await who.remove();
    check(r.status === 204, 'throwaway account deleted', r);
  }
}

console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll good.');
process.exit(problems.length ? 1 : 0);

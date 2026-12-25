// API check for challenges, streaks and badges, including a two-person challenge and what each side may see.
// Makes three throwaway accounts through the normal sign-up and deletes them at the end.
// Usage: [BASE_URL=https://billtrack-ten.vercel.app] node scripts/smoke-challenges.mjs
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

async function account(tag) {
  const username = `qa_${tag}_${Date.now().toString(36)}`;
  const { status, data } = await call('POST', '/auth/signup', { body: { username, password: 'qa-password-123', adult: true } });
  if (status !== 201) throw new Error(`sign-up failed: ${status} ${JSON.stringify(data)}`);
  return Object.assign(as(data.token), { username });
}

const today = new Date().toISOString().slice(0, 10);
const accounts = [];
try {
  check((await call('GET', '/challenges')).status === 401, 'challenges refuse visitors');

  for (const tag of ['cha', 'chb', 'chc']) accounts.push(await account(tag));
  const [a, b, c] = accounts;

  // --- A blank account ------------------------------------------------------
  const empty = await a('GET', '/challenges');
  check(empty.status === 200 && empty.data.active.length === 0 && empty.data.streak.days === 0 && empty.data.suggestions.length > 0, 'a blank account gets an empty list and suggestions', empty.data);
  check(empty.data.badges.every((x) => !x.unlockedAt), 'no badges for doing nothing');
  check((await a('GET', '/challenges/summary')).data.challenge === null, 'the Home card has nothing to show');

  // --- Solo -----------------------------------------------------------------
  const cats = (await a('GET', '/finance/categories')).data;
  const cat = (name) => cats.find((x) => x.name === name).id;
  const solo = await a('POST', '/challenges', { key: 'log_week' });
  check(solo.status === 201 && solo.data.challenge.status === 'active' && solo.data.challenge.participants.length === 0, 'a solo challenge starts', solo);
  check((await a('POST', '/challenges', { key: 'log_week' })).status === 400, 'the same one can’t run twice');
  check((await a('POST', '/challenges', { key: 'nope' })).status === 400, 'an unknown challenge is refused');
  check((await a('POST', '/challenges', { key: 'custom', cap: 10 })).status === 400, 'a custom one needs a category');
  check((await a('POST', '/challenges', { key: 'custom', categoryId: cat('Shopping'), cap: -5 })).status === 400, 'a negative cap is refused');
  const custom = await a('POST', '/challenges', { key: 'custom', categoryId: cat('Shopping'), cap: 10, days: 5 });
  check(custom.status === 201 && custom.data.challenge.totalDays === 5, 'a custom challenge takes its own length', custom);

  // Win: save the target.
  await a('POST', '/challenges', { key: 'save_30', target: 10 });
  await a('POST', '/finance/savings-deposits', { amount: 10, paymentMethod: 'card', date: today });
  const won = (await a('GET', '/challenges')).data;
  check(won.finished.some((x) => x.key === 'save_30' && x.status === 'won' && x.progress === 100), 'reaching the target wins', won.finished);
  const badge = won.badges.find((x) => x.key === 'first_challenge');
  check(!!badge?.unlockedAt, 'the first win unlocks a badge');
  const [again] = await Promise.all([a('GET', '/challenges'), a('GET', '/challenges/badges')]);
  check(again.data.badges.find((x) => x.key === 'first_challenge').unlockedAt === badge.unlockedAt, 'a badge unlocks exactly once');
  const inbox = await a('GET', '/notifications');
  if (inbox.status === 200) {
    const titles = JSON.stringify(inbox.data).match(/Badge unlocked: Challenger/g) ?? [];
    check(titles.length === 1, 'and is announced once', titles.length);
  }

  // Fail: break the cap.
  await a('POST', '/finance/transactions', { type: 'expense', amount: 11, categoryId: cat('Shopping'), date: today });
  const lost = (await a('GET', '/challenges')).data;
  check(lost.finished.some((x) => x.key === 'custom' && x.status === 'lost'), 'going over the cap ends it', lost.finished);
  check(lost.streak.days === 1 && lost.streak.loggedToday, 'the logging streak counts today', lost.streak);

  const leaveId = solo.data.challenge.id;
  check((await c('POST', `/challenges/${leaveId}/leave`)).status === 404, 'a stranger can’t stop your challenge');
  check((await a('POST', `/challenges/${leaveId}/leave`)).status === 200, 'you can stop your own');

  // --- With a friend --------------------------------------------------------
  const bId = (await b('GET', '/auth/me')).data.id;
  check((await a('POST', '/challenges', { key: 'delivery_detox', friendIds: [bId] })).status === 400, 'you can’t challenge someone who isn’t a friend');
  const handle = `q${Date.now().toString(36)}b`;
  await b('PUT', '/social/handle', { handle });
  await a('PUT', '/social/handle', { handle: `q${Date.now().toString(36)}a` });
  await a('POST', '/social/requests', { handle });
  const request = (await b('GET', '/social/friends')).data?.incoming?.[0];
  check(!!request, 'friend request arrives');
  await b('POST', `/social/requests/${request.id}/accept`);
  check((await a('GET', '/challenges/friends')).data.friends.some((f) => f.id === bId), 'the friend can be picked');

  const duo = await a('POST', '/challenges', { key: 'delivery_detox', days: 7, friendIds: [bId] });
  check(duo.status === 201 && duo.data.challenge.participants.length === 2, 'a friend challenge starts', duo);
  const id = duo.data.challenge.id;
  const invite = (await b('GET', '/challenges')).data.invites.find((x) => x.id === id);
  check(!!invite && !!invite.invitedBy, 'the friend sees the invite');
  check((await c('POST', `/challenges/${id}/respond`, { accept: true })).status === 404, 'a stranger can’t join');
  check((await b('POST', `/challenges/${id}/respond`, { accept: true })).status === 200, 'the friend accepts');
  check((await b('POST', `/challenges/${id}/respond`, { accept: true })).status === 409, 'and only once');

  const bCats = (await b('GET', '/finance/categories')).data;
  await b('POST', '/finance/transactions', { type: 'expense', amount: 12.34, categoryId: bCats.find((x) => x.name === 'Food Delivery').id, date: today, note: 'secret sushi' });
  const bView = (await b('GET', '/challenges')).data.finished.find((x) => x.id === id);
  check(bView?.status === 'lost' && bView.measure.value === 12.34, 'the friend sees their own slip', bView);
  const aView = (await a('GET', '/challenges')).data.active.find((x) => x.id === id);
  const other = aView?.participants.find((p) => !p.isMe);
  check(other?.status === 'lost', 'you see their status', aView?.participants);
  check(
    Object.keys(other ?? {}).sort().join() === 'id,isBot,isMe,name,progress,reactions,status',
    'a participant is only a name, progress, status and reactions',
    other,
  );
  const leaked = JSON.stringify([aView, (await a('GET', '/challenges/summary')).data, (await a('GET', '/notifications')).data]);
  check(!leaked.includes('12.34') && !leaked.includes('secret sushi') && !leaked.includes(b.username), 'no amounts, notes or usernames cross over');

  check((await a('POST', `/challenges/${id}/react`, { participantId: other.id, emoji: '🔥' })).status === 200, 'a reaction is sent');
  const cheered = (await b('GET', '/challenges')).data.finished.find((x) => x.id === id).participants.find((p) => p.isMe);
  check(cheered.reactions.find((r) => r.emoji === '🔥').count === 1, 'and arrives', cheered);
  check((await a('POST', `/challenges/${id}/react`, { participantId: other.id, emoji: '💩' })).status === 400, 'only the three emoji are allowed');
  check((await c('POST', `/challenges/${id}/react`, { participantId: other.id, emoji: '👏' })).status === 404, 'a stranger can’t react');
  check(!(await c('GET', '/challenges')).data.active.length, 'a stranger sees none of it');
} catch (err) {
  check(false, 'the run finished', String(err));
} finally {
  for (const who of accounts) check((await who('DELETE', '/auth/me')).status === 204, 'throwaway account deleted');
}

console.log(problems.length ? `\n${problems.length} problem(s).` : '\nAll good.');
process.exit(problems.length ? 1 : 0);

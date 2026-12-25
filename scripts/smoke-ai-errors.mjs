// Every AI feature while the AI is down: each must answer with a friendly message or its non-AI fallback, never a crash.
// Local only. Start the API with the failure switched on, then point this at it (429, 503 and bad = invalid JSON):
//   AI_SIMULATE_ERROR=429 PORT=3011 npm --prefix server run dev
//   BASE_URL=http://localhost:3011 node scripts/smoke-ai-errors.mjs
import { readFileSync } from 'node:fs';

const base = (process.env.BASE_URL ?? 'http://localhost:3011').replace(/\/$/, '');
if (!/\/\/localhost[:/]/.test(`${base}/`)) throw new Error('Local only.');
const problems = [];
const check = (ok, what, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ` → ${JSON.stringify(detail).slice(0, 300)}`}`);
  if (!ok) problems.push(what);
};

let token;
async function call(method, path, body) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(70_000),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const friendly = (r) => /^AI_/.test(r.data?.code ?? '') && r.data.error?.length > 10 && !/error:|stack|gemini/i.test(r.data.error);

token = (await call('POST', '/auth/signup', { username: `qa_ai_${Date.now().toString(36)}`, password: 'qa-password-123', adult: true })).data.token;
try {
  const cats = (await call('GET', '/finance/categories')).data;
  const id = (name) => cats.find((c) => c.name === name).id;
  const date = new Date().toISOString().slice(0, 10);
  await call('POST', '/finance/transactions', { type: 'income', amount: 900, categoryId: id('Other Income'), date });
  await call('POST', '/finance/transactions', { type: 'expense', amount: 42, categoryId: id('Eating Out'), merchant: 'QA Diner', date });
  const image = `data:image/jpeg;base64,${readFileSync(new URL('../client/public/demo/sample-receipt.jpg', import.meta.url)).toString('base64')}`;

  const [chat, roast, snap, detect, categorize] = await Promise.all([
    call('POST', '/chat', { message: 'How am I doing this month?', age: 30 }),
    call('POST', '/roast', { mode: 'gentle', month: date.slice(0, 7), take: 0 }),
    call('POST', '/snap', { image }),
    call('POST', '/import/detect', { headers: ['Alpha', 'Beta', 'Gamma'], rows: [['2026-12-01', 'Corner shop', '-4.20']] }),
    call('POST', '/import/categorize', { items: [{ merchantKey: 'qa unknown shop', type: 'expense', samples: ['QA UNKNOWN SHOP'] }] }),
  ]);
  const vee = (await call('POST', '/social/buddy')).data;
  const debt = (await call('POST', '/social/debts', { direction: 'owes_me', other: vee.userId, amount: 12, reason: 'Coffee' })).data;
  const [nudge, voice, pdf] = await Promise.all([
    call('POST', `/social/debts/${debt.id}/nudge-draft`, { tone: 'funny' }),
    call('POST', '/voice/parse', { text: 'Coffee 3.50 and bus ticket 2', today: date }),
    fetch(`${base}/api/reports/monthly.pdf?month=${Number(date.slice(5, 7))}&year=${date.slice(0, 4)}`, { headers: { Authorization: `Bearer ${token}` } }),
  ]);
  check(nudge.status === 200 && JSON.stringify(nudge.data).includes('Coffee'), 'nudge: a hand-written line instead', nudge);
  check(voice.status === 200 && voice.data.items.length === 2, 'speak it: the simple reader finds both items', voice);
  check(pdf.status === 200 && (await pdf.text()).startsWith('%PDF-'), 'monthly report: made with the template note', pdf.status);
  check(friendly(chat), 'chat: friendly message', chat);
  check(roast.status === 200 && JSON.stringify(roast.data).length > 80, 'roast: written from the template instead', roast);
  check(friendly(snap), 'snap: friendly message (the page then offers the form)', snap);
  check(detect.status === 200 && !!detect.data.aiError, 'import columns: falls back to picking them by hand', detect);
  check(categorize.status === 200 && !!categorize.data.aiError && categorize.data.suggestions.length === 1, 'import sorting: falls back to simple rules', categorize);
} finally {
  await call('DELETE', '/auth/me');
}
console.log(problems.length ? `${problems.length} problem(s)` : 'OK: every AI feature survives a failure');
process.exit(problems.length ? 1 : 0);

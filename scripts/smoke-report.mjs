// Monthly PDF report: who may fetch it, bad months, a real PDF for an account with data, and an empty one.
// Makes two throwaway accounts through the normal sign-up and deletes them at the end, so it is safe on any environment.
// Usage: [BASE_URL=https://billtrack-ten.vercel.app] node scripts/smoke-report.mjs
import { writeFileSync } from 'node:fs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const problems = [];
const check = (ok, what, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || detail === undefined ? '' : ` → ${JSON.stringify(detail).slice(0, 200)}`}`);
  if (!ok) problems.push(what);
};

async function call(method, path, { token, body } = {}) {
  const started = Date.now();
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const buffer = Buffer.from(await res.arrayBuffer());
  let data = null;
  if (res.headers.get('content-type')?.includes('json')) data = JSON.parse(buffer.toString());
  return { status: res.status, data, buffer, headers: res.headers, ms: Date.now() - started };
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
const report = `/reports/monthly.pdf?month=${month}&year=${year}`;
const pages = (buffer) => buffer.toString('latin1').match(/\/Type \/Page\b/g)?.length;
const isPdf = (r) => r.status === 200 && r.headers.get('content-type') === 'application/pdf' && r.buffer.subarray(0, 5).toString() === '%PDF-';

const accounts = [];
try {
  check((await call('GET', report)).status === 401, 'visitors can’t fetch a report');
  const a = await account('rep_a');
  accounts.push(a);
  const b = await account('rep_b');
  accounts.push(b);

  check((await a('GET', '/reports/monthly.pdf')).status === 400, 'month and year are required');
  check((await a('GET', `/reports/monthly.pdf?month=13&year=${year}`)).status === 400, 'month 13 is refused');
  check((await a('GET', `/reports/monthly.pdf?month=1&year=${year + 1}`)).status === 400, 'a future month is refused');

  const categories = (await a('GET', '/finance/categories')).data;
  const list = Array.isArray(categories) ? categories : (categories?.categories ?? []);
  const of = (type) => list.find((c) => c.type === type)?.id;
  for (const [type, amount] of [['income', 900], ['expense', 123.45]]) {
    const r = await a('POST', '/finance/transactions', { type, amount, date: today, categoryId: of(type), paymentMethod: 'card' });
    check(r.status < 300, `adds an ${type}`, r.data);
  }

  const first = await a('GET', report);
  check(isPdf(first), 'a PDF comes back', first.data ?? first.status);
  check(pages(first.buffer) === 5, 'it has five pages', pages(first.buffer));
  check(first.headers.get('content-disposition')?.includes(`vireo-${year}-`), 'with a sensible file name');
  check(first.ms < 8_000, `made in ${first.ms} ms`);
  if (process.env.SAVE_PDF && isPdf(first)) writeFileSync(process.env.SAVE_PDF, first.buffer);

  const again = await a('GET', report);
  // Each server instance keeps its own copy, and production runs several: only locally is it always the same file.
  const local = /\/\/localhost[:/]/.test(`${base}/`);
  check(isPdf(again) && (local ? again.buffer.equals(first.buffer) : pages(again.buffer) === 5), `asking again gives the same report (${again.ms} ms)`);
  await a('POST', '/finance/transactions', { type: 'expense', amount: 7, date: today, categoryId: of('expense'), paymentMethod: 'cash' });
  const changed = await a('GET', report);
  check(isPdf(changed) && !changed.buffer.equals(first.buffer), 'new data makes a new file');

  const blank = await b('GET', report);
  check(isPdf(blank) && pages(blank.buffer) === 5, 'an account with nothing logged still gets a report', blank.data ?? blank.status);
  check(!blank.buffer.equals(changed.buffer), 'and not someone else’s');
} catch (err) {
  check(false, 'the script ran to the end', String(err));
} finally {
  for (const user of accounts) check((await user('DELETE', '/auth/me')).status === 204, 'throwaway account deleted');
}

console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll good.');
process.exit(problems.length ? 1 : 0);

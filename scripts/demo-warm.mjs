// Fills the demo's saved AI answers, so "Try the demo" visitors get them instantly and without using quota:
// the five suggested Future You questions, both roast tones for this month and last, the sample bank
// statement's categories and the sample receipt's categories.
// Usage: npm run demo:warm                      (production)
//        BASE_URL=http://localhost:5173 npm run demo:warm
// Safe to run again: answers already saved are not written a second time. Exits 1 if anything is missing.
import { chromium } from 'playwright';
import { demoLogin } from './demo-login.mjs';

const base = (process.env.BASE_URL ?? 'https://billtrack-ten.vercel.app').replace(/\/$/, '');
const QUESTIONS = [
  'Was the sneaker splurge worth it?',
  "What's my biggest money leak?",
  'How do I get the laptop by summer?',
  'What do you wish I knew at 17?',
  'Can I afford a €120 concert ticket?',
];

const browser = await chromium.launch();
const page = await browser.newPage();
const token = await demoLogin(page, base);
const headers = { Authorization: `Bearer ${token}` };
const results = [];
const note = (name, state) => {
  results.push({ name, ok: state === 'cache' || state === 'ai', state });
  console.log(`${state.padEnd(8)} ${name}`);
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function ask(name, path, data) {
  const res = await page.request.post(`${base}${path}`, { headers, data, timeout: 70_000 });
  note(name, res.ok() ? (res.headers()['x-demo-source'] ?? 'live') : `http-${res.status()}`);
  return res;
}

for (const question of QUESTIONS) {
  await ask(`chat: ${question}`, '/api/chat', { message: question, age: 25 });
  await page.request.delete(`${base}/api/chat`, { headers });
}

const now = new Date();
for (const offset of [0, -1]) {
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString().slice(0, 7);
  for (const mode of ['gentle', 'brutal']) {
    await ask(`roast ${mode} ${month}`, '/api/roast', { mode, month, take: 0 });
    await pause(1_000);
  }
}

// Import and Snap go through the real screens, so what is saved matches what a visitor sends.
const answer = (path) => page.waitForResponse((r) => r.url().endsWith(path) && r.request().method() === 'POST', { timeout: 90_000 });

try {
  await page.goto(`${base}/import`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /sample statement/i }).click();
  const [res] = await Promise.all([answer('/api/import/categorize'), page.getByRole('button', { name: /looks right/i }).click({ timeout: 45_000 })]);
  const { suggestions } = await res.json();
  const guessed = suggestions.filter((s) => s.via === 'keywords').length;
  note(`sample statement (${suggestions.length} shops)`, guessed ? `${guessed} guessed` : 'cache');
} catch (err) {
  note(`sample statement: ${err.message.split('\n')[0]}`, 'failed');
}

try {
  await page.goto(`${base}/snap`, { waitUntil: 'networkidle' });
  const [res] = await Promise.all([answer('/api/snap'), page.getByTestId('snap-sample').click()]);
  const { receipt } = await res.json();
  const all = [receipt.suggestion, ...receipt.items.map((i) => i.suggestion)];
  const guessed = all.filter((s) => s.via === 'keywords').length;
  note(`sample receipt (${receipt.items.length} items)`, guessed ? `${guessed} guessed` : 'cache');
} catch (err) {
  note(`sample receipt: ${err.message.split('\n')[0]}`, 'failed');
}

await browser.close();
const missing = results.filter((r) => !r.ok);
console.log(missing.length ? `\n${missing.length} of ${results.length} not saved yet. Run it again in a few minutes.` : `\nAll ${results.length} demo answers are saved.`);
process.exit(missing.length ? 1 : 0);

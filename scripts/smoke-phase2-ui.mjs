// Walks the demo through every Phase 2 screen at phone, tablet and desktop widths in both themes.
// Fails on console errors, crashed pages or sideways scrolling. Screenshots go to docs/screenshots/.
// Usage: [BASE_URL=https://billtrack-ten.vercel.app] node scripts/smoke-phase2-ui.mjs [label]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const label = process.argv[2] ?? 'p2';
const out = 'docs/screenshots';
mkdirSync(out, { recursive: true });

const PAGES = [
  ['home', '/'],
  ['friends', '/friends'],
  ['groups', '/friends?tab=groups'],
  ['debts', '/friends?tab=debts'],
  ['feed', '/friends?tab=feed'],
  ['calendar', '/future?tab=calendar'],
  ['activity', '/activity'],
  ['challenges', '/goals?tab=challenges'],
  ['autosave', '/goals?tab=autosave'],
  ['wishlist', '/future?tab=wishlist'],
  ['inbox', '/notifications'],
  ['reports', '/reports'],
  ['settings', '/settings'],
  ['split', '/friends?split=new'],
];
const RUNS = [
  { width: 375, height: 812, theme: 'dark', pages: PAGES.slice(0, 7) },
  { width: 375, height: 812, theme: 'dark', pages: PAGES.slice(7) },
  { width: 1280, height: 900, theme: 'light', pages: PAGES.slice(0, 7) },
  { width: 1280, height: 900, theme: 'light', pages: PAGES.slice(7) },
  { width: 768, height: 1000, theme: 'dark', pages: PAGES.slice(0, 6) },
];

const problems = [];
const browser = await chromium.launch();
const started = Date.now();
const demo = await (await fetch(`${base}/api/demo/start`, { method: 'POST' })).json();
console.log(`demo started in ${Date.now() - started} ms`);

// Side by side: every run only reads the same demo.
await Promise.all(RUNS.map(async (run) => {
  const context = await browser.newContext({ viewport: { width: run.width, height: run.height }, colorScheme: run.theme });
  await context.addInitScript(
    ([token, theme]) => {
      localStorage.setItem('vireo_token', token);
      localStorage.setItem('vireo-theme', theme);
    },
    [demo.token, run.theme],
  );
  const page = await context.newPage();
  let where = '';
  page.on('console', (m) => m.type() === 'error' && problems.push(`${where}: ${m.text().slice(0, 200)}`));
  page.on('pageerror', (e) => problems.push(`${where}: ${e.message.slice(0, 200)}`));
  page.on('response', (r) => r.status() >= 500 && problems.push(`${where}: ${r.status()} ${r.url()}`));
  for (const [name, path] of run.pages) {
    where = `${name}@${run.width}-${run.theme}`;
    await page.goto(`${base}${path}`, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    await page
      .waitForFunction(() => ![...document.querySelectorAll('.animate-pulse')].some((el) => el.offsetParent && el.getBoundingClientRect().top < window.innerHeight), null, { timeout: 30_000 })
      .catch(() => problems.push(`${where}: still loading after 30 s`));
    await page.waitForTimeout(1500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) problems.push(`${where}: scrolls sideways by ${overflow}px`);
    if (await page.getByText('Something went wrong').count()) problems.push(`${where}: shows an error state`);
    await page.screenshot({ path: `${out}/${label}-${name}-${run.width}-${run.theme}.png`, fullPage: name === 'home' });
    console.log('seen', where);
  }
  await context.close();
}));
await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s):\n${[...new Set(problems)].join('\n')}` : '\nall clear');
process.exit(problems.length ? 1 : 0);

// Accessibility scan (axe, WCAG 2.2 A + AA) of every screen and the main sheets, in both themes, on phone and desktop.
// Fails on any serious or critical violation. Eight pages are open at a time, and a stuck page is cut off after 30 seconds.
// Usage: [BASE_URL=…] [ONLY=home,friends] [SHOTS=folder] [WORKERS=8] node scripts/smoke-a11y.mjs
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const only = process.env.ONLY?.split(',');
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const PUBLIC = [
  ['welcome', '/welcome'],
  ['login', '/login'],
  ['signup', '/signup'],
  ['not-found', '/nothing-here'],
];
const openAdd = async (page) => {
  await page.getByRole('button', { name: 'Add', exact: true }).first().click();
  await page.getByRole('dialog').waitFor();
};
const APP = [
  ['home', '/'],
  ['activity', '/activity'],
  ['calendar', '/activity?tab=calendar'],
  ['recurring', '/activity?tab=recurring'],
  ['subscriptions', '/activity?tab=subscriptions'],
  ['friends', '/friends'],
  ['groups', '/friends?tab=groups'],
  ['debts', '/friends?tab=debts'],
  ['feed', '/friends?tab=feed'],
  ['future-you', '/future'],
  ['what-if', '/future?tab=what-if'],
  ['forecast', '/future?tab=forecast'],
  ['wishlist', '/future?tab=wishlist'],
  ['goals', '/goals'],
  ['challenges', '/goals?tab=challenges'],
  ['autosave', '/goals?tab=autosave'],
  ['budgets', '/budgets'],
  ['reports', '/reports'],
  ['settings', '/settings'],
  ['inbox', '/notifications'],
  ['import', '/import'],
  ['snap', '/snap'],
  ['sheet-add', '/', openAdd],
  ['sheet-manual', '/', async (page) => { await openAdd(page); await page.getByRole('button', { name: /^Add manually/ }).click(); }],
  ['sheet-speak', '/', async (page) => { await openAdd(page); await page.getByRole('button', { name: /^Speak it/ }).click(); }],
  ['sheet-split', '/friends?split=new'],
];

const wanted = (list) => (only ? list.filter(([name]) => only.includes(name)) : list);
const COMBOS = ['dark', 'light'].flatMap((theme) => [375, 1280].map((width) => ({ theme, width })));

const { token } = await (await fetch(`${base}/api/demo/start`, { method: 'POST' })).json();
const browser = await chromium.launch();
const found = new Map();
const broken = [];

/** Scrolls through once so sections that load on sight are there, then waits for skeletons to go. */
async function settle(page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForFunction(() => ![...document.querySelectorAll('.animate-pulse, [aria-busy="true"]')].some((el) => el.checkVisibility()), null, { timeout: 15_000 });
  // Entrance animations and count-ups change colours and text while they run.
  await page.waitForTimeout(400);
}

async function visit({ theme, width, signedIn, name, path, act }) {
  const at = `${width}-${theme}`;
  const context = await browser.newContext({ viewport: { width, height: width < 700 ? 812 : 900 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' });
  context.setDefaultTimeout(15_000);
  await context.addInitScript(
    ([t, th]) => {
      localStorage.setItem('vireo-theme', th);
      if (t) localStorage.setItem('vireo_token', t);
    },
    [signedIn ? token : null, theme],
  );
  const page = await context.newPage();
  const work = async () => {
    await page.goto(`${base}${path}`, { waitUntil: 'load' });
    await page.locator('h1:visible, h2:visible').first().waitFor();
    await act?.(page);
    await settle(page);
    if (shots) await page.screenshot({ path: `${shots}/${name}-${at}.png`, fullPage: !name.startsWith('sheet') });
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    for (const v of violations) {
      const key = `${v.impact} · ${v.id}: ${v.help}`;
      const nodes = found.get(key) ?? new Map();
      for (const n of v.nodes) nodes.set(n.html.slice(0, 160), (nodes.get(n.html.slice(0, 160)) ?? new Set()).add(`${name}@${at}`));
      found.set(key, nodes);
    }
  };
  let timer;
  try {
    await Promise.race([work(), new Promise((_, no) => (timer = setTimeout(() => no(new Error('stuck for 30 s')), 30_000)))]);
  } catch (err) {
    broken.push(`${name}@${at}: ${err.message.split('\n')[0]}`);
  } finally {
    clearTimeout(timer);
    await context.close();
  }
}

const queue = COMBOS.flatMap((combo) => [
  ...wanted(PUBLIC).map(([name, path]) => ({ ...combo, signedIn: false, name, path })),
  ...wanted(APP).map(([name, path, act]) => ({ ...combo, signedIn: true, name, path, act })),
]);
const screens = queue.length;
await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 8) }, async () => { for (let next; (next = queue.shift()); ) await visit(next); }));
await browser.close();

let blocking = 0;
for (const [key, nodes] of [...found].sort()) {
  if (/^(serious|critical)/.test(key)) blocking += nodes.size;
  console.log(`\n${key}`);
  for (const [html, where] of [...nodes].slice(0, 8)) console.log(`  ${[...where].slice(0, 4).join(', ')}\n    ${html}`);
  if (nodes.size > 8) console.log(`  … and ${nodes.size - 8} more elements`);
}
for (const line of broken) console.log(`could not scan ${line}`);
console.log(`\n${screens - broken.length} of ${screens} screens scanned, ${blocking} serious or critical element(s)`);
process.exit(blocking || broken.length ? 1 : 0);
